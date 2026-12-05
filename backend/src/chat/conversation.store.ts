import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import type { ChatMessage, LlmResult } from '../llm/llm-provider.interface.js';
import { Conversation } from './entities/conversation.entity.js';
import { Message } from './entities/message.entity.js';

/**
 * Conversation storage in PostgreSQL.
 * Replaces the in-memory SessionStore: same job, but survives restarts.
 * Every method checks the owner (userId), so one user can't read another's chat.
 */
@Injectable()
export class ConversationStore {
  constructor(
    @InjectRepository(Conversation)
    private readonly conversations: Repository<Conversation>,
    @InjectRepository(Message)
    private readonly messages: Repository<Message>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

    /** Start a new conversation for a user. */
  create(userId: string, title: string): Promise<Conversation> {
    return this.conversations.save(this.conversations.create({ userId, title }));
  }

  /** A user's conversations, most recently used first (the sidebar). */
  listForUser(userId: string, limit: number): Promise<Conversation[]> {
    return this.conversations.find({
      where: { userId },
      order: { updatedAt: 'DESC' },
      take: limit,
      select: { id: true, title: true, createdAt: true, updatedAt: true },
    });
  }

  /** Change the title. Returns false if not found / not this user's. */
  async rename(conversationId: string, userId: string, title: string): Promise<boolean> {
    const result = await this.conversations.update({ id: conversationId, userId }, { title });
    return (result.affected ?? 0) > 0;
  }

  /** Does this conversation exist AND belong to this user? */
  exists(conversationId: string, userId: string): Promise<boolean> {
    return this.conversations.existsBy({ id: conversationId, userId });
  }

  /**
   * The last `limit` messages, oldest first, in the exact shape the LLM needs.
   * We take the NEWEST rows (DESC + LIMIT), then reverse them into reading order.
   */
  async recentMessages(conversationId: string, limit: number): Promise<ChatMessage[]> {
    const rows = await this.messages.find({
      where: { conversationId },
      order: { createdAt: 'DESC' },
      take: limit,
      select: { role: true, content: true },
    });
    return rows.reverse().map((m) => ({ role: m.role, content: m.content }));
  }

  /** Every message of a conversation, oldest first (for the history endpoint). */
  async allMessages(conversationId: string): Promise<ChatMessage[]> {
    const rows = await this.messages.find({
      where: { conversationId },
      order: { createdAt: 'ASC' },
      select: { role: true, content: true },
    });
    return rows.map((m) => ({ role: m.role, content: m.content }));
  }

  /**
   * Save the question AND the answer in ONE transaction:
   * both rows are written, or (on any error) neither is.
   * Also bumps updated_at so this chat moves to the top of the sidebar.
   */
  async saveTurn(conversationId: string, question: string, answer: LlmResult): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await manager.insert(Message, {
        conversationId,
        role: 'user',
        content: question,
      });
      await manager.insert(Message, {
        conversationId,
        role: 'assistant',
        content: answer.text,
        model: answer.model,
        promptTokens: answer.usage.prompt_tokens ?? null,
        completionTokens: answer.usage.completion_tokens ?? null,
        latencyMs: answer.latencyMs,
      });
      await manager.update(Conversation, { id: conversationId }, { updatedAt: new Date() });
    });
  }

  /** Delete a conversation (its messages go too: ON DELETE CASCADE). */
  async delete(conversationId: string, userId: string): Promise<boolean> {
    const result = await this.conversations.delete({ id: conversationId, userId });
    return (result.affected ?? 0) > 0;
  }
}