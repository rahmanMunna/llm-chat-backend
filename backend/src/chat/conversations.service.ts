import { Injectable, NotFoundException } from '@nestjs/common';
import type { ChatMessage } from '../llm/llm-provider.interface.js';
import { ConversationStore } from './conversation.store.js';

/** One row in the sidebar (the public API shape). */
export interface ConversationSummary {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

const SIDEBAR_LIMIT = 50;

/**
 * Everything about managing a user's conversations: list, read, rename, delete.
 * (ChatService is only about sending a message and getting a reply.)
 */
@Injectable()
export class ConversationsService {
  constructor(private readonly store: ConversationStore) {}

  async list(userId: string): Promise<ConversationSummary[]> {
    const rows = await this.store.listForUser(userId, SIDEBAR_LIMIT);
    return rows.map((c) => ({
      id: c.id,
      title: c.title,
      created_at: c.createdAt.toISOString(),
      updated_at: c.updatedAt.toISOString(),
    }));
  }

  async messages(conversationId: string, userId: string): Promise<ChatMessage[]> {
    await this.assertOwned(conversationId, userId);
    return this.store.allMessages(conversationId);
  }

  async rename(conversationId: string, userId: string, title: string): Promise<{ id: string; title: string }> {
    if (!(await this.store.rename(conversationId, userId, title))) {
      throw new NotFoundException('Conversation not found');
    }
    return { id: conversationId, title };
  }

  async remove(conversationId: string, userId: string): Promise<{ deleted: true }> {
    if (!(await this.store.delete(conversationId, userId))) {
      throw new NotFoundException('Conversation not found');
    }
    return { deleted: true };
  }

  /** 404 if the conversation doesn't exist OR belongs to someone else. */
  async assertOwned(conversationId: string, userId: string): Promise<void> {
    if (!(await this.store.exists(conversationId, userId))) {
      throw new NotFoundException('Conversation not found');
    }
  }
}