import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  LlmError,
  type ChatMessage,
  type ChatOptions,
  type LlmProvider,
  type LlmResult,
} from './llm-provider.interface.js';

/** What an OpenAI-compatible API sends back. Only the fields we use. */
interface OpenAiChatResponse {
  model?: string;
  choices?: {
    message?: { content?: string | null; reasoning?: string | null };
    finish_reason?: string;
  }[];
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
}

@Injectable()
export class OpenAiCompatibleProvider implements LlmProvider {
  private readonly logger = new Logger(OpenAiCompatibleProvider.name);

  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly models: string[];
  private readonly timeoutMs: number;

  constructor(config: ConfigService) {
    this.baseUrl = config
      .get<string>('LLM_BASE_URL', 'https://openrouter.ai/api/v1')
      .replace(/\/+$/, '');

    this.apiKey = config.get<string>('LLM_API_KEY', '');

    this.models = config
      .get<string>('LLM_MODELS', '')
      .split(',')
      .map((m) => m.trim())
      .filter(Boolean);

    this.timeoutMs = Number(config.get('LLM_TIMEOUT_MS', 60000));
  }

  // ---------- Part 4: headers ----------
  private headers(): Record<string, string> {
    const h: Record<string, string> = {
      Authorization: `Bearer ${this.apiKey}`,
      'Content-Type': 'application/json',
    };
    if (this.baseUrl.includes('openrouter.ai')) {
      h['HTTP-Referer'] = 'http://localhost:3000';
      h['X-Title'] = 'LLM Chat Learning';
    }
    return h;
  }

  // ---------- Part 5: chat() + input checks ----------
  async chat(
    messages: ChatMessage[],
    options: ChatOptions = {},
  ): Promise<LlmResult> {
    if (!this.apiKey) {
      throw new LlmError('LLM_API_KEY is empty. Put your key in .env');
    }
    if (this.models.length === 0) {
      throw new LlmError(
        'LLM_MODELS is empty. Put at least one model id in .env',
      );
    }

    const errors: string[] = [];

    // ---------- Part 6: try each model, fetch with timeout ----------
    for (const model of this.models) {
      const started = performance.now();
      let res: Response;

      try {
        res = await fetch(`${this.baseUrl}/chat/completions`, {
          method: 'POST',
          headers: this.headers(),
          body: JSON.stringify({
            model,
            messages,
            temperature: options.temperature ?? 0.7,
            max_tokens: options.maxTokens ?? 2048,
          }),
          signal: AbortSignal.timeout(this.timeoutMs),
        });
      } catch (e) {
        // fetch only throws when NO response arrived (timeout, DNS, no internet)
        const err = e as Error;
        const reason =
          err.name === 'TimeoutError'
            ? 'timeout'
            : `network error: ${err.message}`;
        this.logger.warn(`${model} failed (${reason}), trying next model`);
        errors.push(`${model}: ${reason}`);
        continue;
      }

      // ---------- Part 7: decide by status code ----------
      if (res.status === 401 || res.status === 403) {
        // Wrong key: every model would fail, so stop immediately
        const body = (await res.text()).slice(0, 200);
        throw new LlmError(
          `Auth failed (${res.status}). Check LLM_API_KEY. ${body}`,
        );
      }
      if (res.status === 429 || res.status >= 500) {
        // Rate limited or provider down: try the next model
        this.logger.warn(
          `${model} failed (HTTP ${res.status}), trying next model`,
        );
        errors.push(`${model}: HTTP ${res.status}`);
        continue;
      }
      if (!res.ok) {
        // 400/404: usually a bad or removed model id
        const body = (await res.text()).slice(0, 200);
        this.logger.warn(`${model} failed (HTTP ${res.status}): ${body}`);
        errors.push(`${model}: HTTP ${res.status} ${body}`);
        continue;
      }

      // ---------- Part 8: translate their format into our LlmResult ----------
      const data = (await res.json()) as OpenAiChatResponse;
      const choice = data.choices?.[0];
      const text = choice?.message?.content ?? '';

      if (!text.trim()) {
        const why =
          `finish_reason=${choice?.finish_reason ?? '?'}, ` +
          `model=${data.model ?? model}, ` +
          `completion_tokens=${data.usage?.completion_tokens ?? '?'}, ` +
          `had_reasoning=${Boolean(choice?.message?.reasoning)}`;
        this.logger.warn(
          `${model} returned an empty answer (${why}), trying next model`,
        );
        errors.push(`${model}: empty answer (${why})`);
        continue;
      }

      return {
        text,
        model: data.model ?? model,
        usage: {
          prompt_tokens: data.usage?.prompt_tokens,
          completion_tokens: data.usage?.completion_tokens,
          total_tokens: data.usage?.total_tokens,
        },
        latencyMs: Math.round(performance.now() - started),
      };
    }

    // Loop finished without returning: every model failed
    throw new LlmError('All models failed: ' + errors.join(' | '));
  }
}
