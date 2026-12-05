import {
  BadGatewayException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  LLM_PROVIDER,
  LlmError,
  type ChatMessage,
  type LlmProvider,
  type LlmUsage,
} from '../llm/llm-provider.interface.js';
import { DEV_USER_ID } from '../users/users.constants.js';
import { ConversationStore } from './conversation.store.js';

/** How many past messages to send. Even number = whole user/assistant pairs. */
const MAX_HISTORY_MESSAGES = 20;

/** What the API returns for one chat turn. */
export interface ChatReply {
  session_id: string;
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
    config: ConfigService,
  ) {
    this.systemPrompt = config.get<string>(
      'SYSTEM_PROMPT',
      'You are a helpful assistant. Answer clearly and briefly.',
    );
  }

  async chat(message: string, sessionId?: string): Promise<ChatReply> {
    const userId = DEV_USER_ID; // Step 4: the real user making the request

    // 1. Find the conversation (it must belong to this user), or start one
    let conversationId: string;
    if (sessionId) {
      await this.assertOwned(sessionId, userId);
      conversationId = sessionId;
    } else {
      conversationId = (await this.store.create(userId)).id;
    }

    // 2. Load recent history from the database (the LLM itself remembers nothing)
    const history = await this.store.recentMessages(conversationId, MAX_HISTORY_MESSAGES);

    // 3. Build the prompt: rules + recent history + new message
    const messages: ChatMessage[] = [
      { role: 'system', content: this.systemPrompt },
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

    // 6. Return our public shape
    return {
      session_id: conversationId,
      reply: result.text,
      model: result.model,
      usage: result.usage,
      latency_ms: result.latencyMs,
    };
  }

  async history(sessionId: string): Promise<ChatMessage[]> {
    await this.assertOwned(sessionId, DEV_USER_ID);
    return this.store.allMessages(sessionId);
  }

  async clear(sessionId: string): Promise<{ cleared: true }> {
    const deleted = await this.store.delete(sessionId, DEV_USER_ID);
    if (!deleted) throw new NotFoundException('Conversation not found');
    return { cleared: true };
  }

  /** 404 if the conversation doesn't exist OR belongs to someone else. */
  private async assertOwned(conversationId: string, userId: string): Promise<void> {
    if (!(await this.store.exists(conversationId, userId))) {
      throw new NotFoundException('Conversation not found');
    }
  }
}