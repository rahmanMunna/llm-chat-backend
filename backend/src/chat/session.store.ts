import { Injectable } from '@nestjs/common';
import type { ChatMessage } from '../llm/llm-provider.interface.js';

/**
 * Stores conversation history: sessionId -> messages.
 * In-memory for learning. In production: Redis or PostgreSQL, same methods.
 */

@Injectable()
export class SessionStore {
  private readonly sessions = new Map<string, ChatMessage[]>();

  /** Get a conversation's history. Unknown id -> empty history. */
  get(sessionId: string): ChatMessage[] {
    return [...(this.sessions.get(sessionId) ?? [])];
  }

  /** Add one or more messages to the end of a conversation. */
  append(sessionId: string, ...messages: ChatMessage[]): void {
    const current = this.sessions.get(sessionId) ?? [];
    this.sessions.set(sessionId, [...current, ...messages]);
  }

  /** Delete a conversation ("New chat" button). */
  clear(sessionId: string): void {
    this.sessions.delete(sessionId);
  }

  /** How many conversations are in memory (useful for debugging). */
  count(): number {
    return this.sessions.size;
  }
}
