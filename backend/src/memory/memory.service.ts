import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { LLM_PROVIDER, type LlmProvider } from '../llm/llm-provider.interface.js';
import { Memory } from './memory.entity.js';

/** Public shape of one remembered fact. */
export interface MemoryItem {
  id: string;
  content: string;
  created_at: string;
}

const MAX_MEMORIES_PER_USER = 50; // keeps the system prompt (and token cost) bounded
const MAX_NEW_FACTS_PER_MESSAGE = 5;
const MAX_FACT_LENGTH = 200;

/** Instructions for the SECOND, hidden LLM call that finds facts worth remembering. */
const EXTRACTION_PROMPT = `You maintain long-term memory for a personal assistant.
Read the user's message and extract lasting facts the user states about THEMSELVES.

Save: name, job or role, where they live or work, ongoing projects, skills they are learning,
tools and tech they use, stable preferences ("prefers short answers").
Do NOT save:
- questions, small talk, or things only true right now ("I'm tired today")
- facts about other people or general knowledge
- secrets or sensitive data: passwords, API keys, card or ID numbers, health, religion, politics
- anything already in KNOWN FACTS (even if worded differently)

Write each fact short, in third person, without the word "User": "Name is Munna", "Works as a backend developer".
Reply with JSON only, no other text: {"facts": ["..."]}
If there is nothing new: {"facts": []}`;

@Injectable()
export class MemoryService {
  private readonly logger = new Logger(MemoryService.name);

  constructor(
    @InjectRepository(Memory) private readonly memories: Repository<Memory>,
    @Inject(LLM_PROVIDER) private readonly llm: LlmProvider,
  ) {}

  // ---------- READ: used by ChatService before every LLM call ----------

  /** Facts as plain strings, oldest first. */
  async factsFor(userId: string): Promise<string[]> {
    const rows = await this.memories.find({
      where: { userId },
      order: { createdAt: 'ASC' },
      take: MAX_MEMORIES_PER_USER,
      select: { content: true },
    });
    return rows.map((m) => m.content);
  }

  /** Add the facts to the system prompt. No facts → the prompt is unchanged. */
  buildSystemPrompt(basePrompt: string, facts: string[]): string {
    if (facts.length === 0) return basePrompt;
    return [
      basePrompt,
      '',
      'What you remember about this user from earlier conversations',
      '(use it when relevant; do not list it unless asked):',
      ...facts.map((f) => `- ${f}`),
    ].join('\n');
  }

  // ---------- WRITE: runs after the reply has been sent ----------

  /**
   * Fire-and-forget: start learning, but never make the user wait for it
   * and never let it crash the request.
   */
  learnInBackground(userId: string, conversationId: string, message: string): void {
    if (!mightContainFacts(message)) return; // save an LLM call (and free-tier quota)
    this.learn(userId, conversationId, message).catch((e: Error) =>
      this.logger.warn(`Memory extraction skipped: ${e.message}`),
    );
  }

  /** Ask the LLM for new facts in the user's message, then save them. */
  async learn(userId: string, conversationId: string, message: string): Promise<string[]> {
    const known = await this.factsFor(userId);
    if (known.length >= MAX_MEMORIES_PER_USER) return [];

    const result = await this.llm.chat(
      [
        { role: 'system', content: EXTRACTION_PROMPT },
        {
          role: 'user',
          content:
            `KNOWN FACTS:\n${known.length ? known.map((f) => `- ${f}`).join('\n') : '(none)'}\n\n` +
            `USER MESSAGE:\n"""\n${message}\n"""`,
        },
      ],
      { temperature: 0, maxTokens: 1024 },
    );

    const knownLower = new Set(known.map((f) => f.toLowerCase()));
    const fresh = parseFacts(result.text)
      .filter((f) => !knownLower.has(f.toLowerCase()))
      .slice(0, MAX_NEW_FACTS_PER_MESSAGE);

    if (fresh.length > 0) {
      await this.memories.insert(
        fresh.map((content) => ({ userId, content, sourceConversationId: conversationId })),
      );
      this.logger.log(`Learned ${fresh.length} fact(s) for user ${userId}: ${fresh.join(' | ')}`);
    }
    return fresh;
  }

  // ---------- MANAGE: the user can see and delete what we remember ----------

  async list(userId: string): Promise<MemoryItem[]> {
    const rows = await this.memories.find({
      where: { userId },
      order: { createdAt: 'ASC' },
      select: { id: true, content: true, createdAt: true },
    });
    return rows.map((m) => ({ id: m.id, content: m.content, created_at: m.createdAt.toISOString() }));
  }

  async remove(id: string, userId: string): Promise<{ deleted: true }> {
    const result = await this.memories.delete({ id, userId });
    if (!result.affected) throw new NotFoundException('Memory not found');
    return { deleted: true };
  }
}

/**
 * Cheap filter before spending an LLM call: facts about the user almost always
 * use first-person words. "What is a 502?" is skipped; "I'm Munna" is not.
 * (English + Bengali: আমি = I, আমার = my, আমাকে = me)
 */
export function mightContainFacts(message: string): boolean {
  return /\b(i|i'm|im|i've|i'd|i'll|my|me|mine|myself)\b|আমি|আমার|আমাকে/i.test(message);
}

/**
 * Models don't always obey "JSON only": they may wrap it in ```json fences or add a
 * sentence before it. So: find the first {...} block, parse it, and keep only
 * non-empty strings of a sane length. Anything unexpected → no facts (never a crash).
 */
export function parseFacts(text: string): string[] {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return [];
  try {
    const data = JSON.parse(match[0]) as { facts?: unknown };
    if (!Array.isArray(data.facts)) return [];
    return data.facts
      .filter((f): f is string => typeof f === 'string')
      .map((f) => f.trim().replace(/\s+/g, ' '))
      .filter((f) => f.length > 0 && f.length <= MAX_FACT_LENGTH);
  } catch {
    return [];
  }
}