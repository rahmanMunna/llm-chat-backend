import {
  BadGatewayException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import {
  LLM_PROVIDER,
  LlmError,
  type ChatMessage,
  type LlmProvider,
  type LlmUsage,
} from '../llm/llm-provider.interface.js';
import { SessionStore } from './session.store.js';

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
    private readonly sessions: SessionStore,
    config: ConfigService,
  ) {
    this.systemPrompt = config.get<string>(
      'SYSTEM_PROMPT',
      'You are a helpful assistant. Answer clearly and briefly.',
    );
  }
  async chat(message: string, sessionId?: string): Promise<ChatReply> {
    // 1. Find or start the conversation
    const id = sessionId ?? randomUUID();

    // 2. Load history (the LLM itself remembers nothing)
    const history = this.sessions.get(id);

    // 3. Build the prompt: rules + recent history + new message
    const userMessage: ChatMessage = { role: 'user', content: message };
    const messages: ChatMessage[] = [
      { role: 'system', content: this.systemPrompt },
      ...history.slice(-MAX_HISTORY_MESSAGES),
      userMessage,
    ];

    // 4. Call the LLM through the contract
    let result;
    try {
      result = await this.llm.chat(messages);
    } catch (e) {
      if (e instanceof LlmError) {
        this.logger.error(`LLM failed for session ${id}: ${e.message}`);
        throw new BadGatewayException(
          'The AI service is unavailable right now. Please try again.',
        );
      }
      throw e;
    }

    // 5. Save BOTH turns together, only after success
    this.sessions.append(id, userMessage, {
      role: 'assistant',
      content: result.text,
    });

    // 6. Return our public shape
    return {
      session_id: id,
      reply: result.text,
      model: result.model,
      usage: result.usage,
      latency_ms: result.latencyMs,
    };
  }

  history(sessionId: string): ChatMessage[] {
    return this.sessions.get(sessionId);
  }

  clear(sessionId: string): { cleared: true } {
    this.sessions.clear(sessionId);
    return { cleared: true };
  }
}
