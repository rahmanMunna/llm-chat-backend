import { BadGatewayException, Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  LLM_PROVIDER,
  LlmError,
  type ChatMessage,
  type LlmProvider,
  type LlmUsage,
} from '../llm/llm-provider.interface.js';
import { ConversationStore } from './conversation.store.js';
import { ConversationsService } from './conversations.service.js';
import { MemoryService } from '../memory/memory.service.js';

/** How many past messages to send. Even number = whole user/assistant pairs. */
const MAX_HISTORY_MESSAGES = 20;

/** Sidebar titles: the first message, cut to this many characters. */
const TITLE_MAX_LENGTH = 60;

/** What the API returns for one chat turn. */
export interface ChatReply {
  conversation_id: string;
  reply: string;
  model: string;
  usage: LlmUsage;
  latency_ms: number;
}

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);
  private readonly systemPrompt: string;

  constructor(
    @Inject(LLM_PROVIDER) private readonly llm: LlmProvider,
    private readonly store: ConversationStore,
    private readonly conversations: ConversationsService,
    private readonly memory: MemoryService,
    config: ConfigService,
  ) {
    this.systemPrompt = config.get<string>(
      'SYSTEM_PROMPT',
      'You are a helpful assistant. Answer clearly and briefly.',
    );
  }

  async chat(userId: string, message: string, conversationId?: string): Promise<ChatReply> {
    // 1. Use the given conversation (must be this user's), or start a new one
    if (conversationId) {
      await this.conversations.assertOwned(conversationId, userId);
    } else {
      conversationId = (await this.store.create(userId, makeTitle(message))).id;
    }

    // 2. Load recent history of THIS chat, and what we know about the user from ALL chats
    const [history, facts] = await Promise.all([
      this.store.recentMessages(conversationId, MAX_HISTORY_MESSAGES),
      this.memory.factsFor(userId),
    ]);

    // 3. Build the prompt: rules (+ remembered facts) + recent history + new message
    const messages: ChatMessage[] = [
      { role: 'system', content: this.memory.buildSystemPrompt(this.systemPrompt, facts) },
      ...history,
      { role: 'user', content: message },
    ];

    // 4. Call the LLM through the contract
    let result;
    try {
      result = await this.llm.chat(messages);
    } catch (e) {
      if (e instanceof LlmError) {
        this.logger.error(`LLM failed for conversation ${conversationId}: ${e.message}`);
        throw new BadGatewayException('The AI service is unavailable right now. Please try again.');
      }
      throw e;
    }

    // 5. Save question + answer together, in one transaction, only after success
    await this.store.saveTurn(conversationId, message, result);
    
    // 5b. Learn new facts about the user in the background (the reply doesn't wait)
    this.memory.learnInBackground(userId, conversationId, message);

    // 6. Return our public shape
    return {
      conversation_id: conversationId,
      reply: result.text,
      model: result.model,
      usage: result.usage,
      latency_ms: result.latencyMs,
    };
  }
}

/** "Explain dependency injection in NestJS with..." from the first message. */
function makeTitle(message: string): string {
  const oneLine = message.replace(/\s+/g, ' ').trim();
  return oneLine.length <= TITLE_MAX_LENGTH
    ? oneLine
    : `${oneLine.slice(0, TITLE_MAX_LENGTH - 1).trimEnd()}…`;
}