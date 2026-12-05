/**
 * Response shapes, written as classes ONLY so they can appear in the API docs.
 *
 * Swagger reads classes + @ApiProperty at runtime; TypeScript interfaces
 * (ChatReply, ChatMessage, LlmUsage) are erased, so the docs can't see them.
 * `implements` makes the compiler check that each doc class still matches
 * the real type — if you change ChatReply and forget this file, the build fails.
 */
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type {
  ChatMessage,
  ChatRole,
  LlmUsage,
} from '../../llm/llm-provider.interface.js';
import type { ChatReply } from '../chat.service.js';
import { ConversationSummary } from '../conversations.service.js';


export class UsageDto implements LlmUsage {
  @ApiPropertyOptional({ description: 'Tokens sent to the model', example: 40 })
  prompt_tokens?: number;

  @ApiPropertyOptional({
    description: 'Tokens the model generated (includes hidden reasoning)',
    example: 25,
  })
  completion_tokens?: number;

  @ApiPropertyOptional({ example: 65 })
  total_tokens?: number;
}

export class ChatReplyDto implements ChatReply {
  @ApiProperty({
    description: 'Keep this and send it with the next message',
    format: 'uuid',
    example: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
  })
  conversation_id: string;

  @ApiProperty({
    description: 'The assistant reply',
    example: 'Nice to meet you, Oni! NestJS is a great choice.',
  })
  reply: string;

  @ApiProperty({
    description: 'Which model actually answered',
    example: 'nvidia/nemotron-3-ultra-550b-a55b:free',
  })
  model: string;

  @ApiProperty({ type: UsageDto })
  usage: UsageDto;

  @ApiProperty({ description: 'Time the LLM call took', example: 2100 })
  latency_ms: number;
}

export class ChatMessageDto implements ChatMessage {
  @ApiProperty({ enum: ['system', 'user', 'assistant'], example: 'user' })
  role: ChatRole;

  @ApiProperty({ example: 'My name is Oni. I am learning NestJS.' })
  content: string;
}

export class DeletedResultDto {
  @ApiProperty({ example: true })
  deleted: true;
}

/** The error body Nest sends for 400 / 401 / 404 / 502. */
export class ErrorResponseDto {
  @ApiProperty({ example: 400 })
  statusCode: number;

  @ApiProperty({
    description: 'One message, or a list of validation messages',
    oneOf: [
      { type: 'string' },
      { type: 'array', items: { type: 'string' } },
    ],
    example: ['message should not be empty'],
  })
  message: string | string[];

  @ApiProperty({ example: 'Bad Request' })
  error: string;
}

/** One row in the sidebar. */
export class ConversationSummaryDto implements ConversationSummary {
  @ApiProperty({ format: 'uuid', example: '7c9e6679-7425-40de-944b-e07fc1f90ae7' })
  id: string;

  @ApiProperty({ example: 'Explain dependency injection in NestJS' })
  title: string;

  @ApiProperty({ example: '2026-12-05T10:15:30.000Z' })
  created_at: string;

  @ApiProperty({ description: 'Time of the latest message', example: '2026-12-05T10:20:02.000Z' })
  updated_at: string;
}