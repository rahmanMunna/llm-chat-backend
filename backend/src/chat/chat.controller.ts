import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  ApiBadGatewayResponse,
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { ChatService, type ChatReply } from './chat.service.js';
import { ChatRequestDto } from './dto/chat-request.dto.js';
import {
  ChatMessageDto,
  ChatReplyDto,
  ClearResultDto,
  ErrorResponseDto,
} from './dto/chat-response.dto.js';

@ApiTags('Chat')
@Controller('chat')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  /** Send a message. First message: omit session_id, and one is created. */
  @Post()
  @HttpCode(200)
    @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'session_id does not exist (or belongs to another user)',
  })
  @ApiOperation({
    summary: 'Send a message',
    description:
      'First message: send only `message`. The reply contains a `session_id`. ' +
      'Send that `session_id` with every next message so the assistant remembers the conversation.',
  })
  @ApiOkResponse({ type: ChatReplyDto, description: 'The assistant replied' })
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    description: 'Empty/too long message, bad session_id, or an unknown field',
  })
  @ApiBadGatewayResponse({
    type: ErrorResponseDto,
    description: 'The LLM provider failed (bad key, rate limit, all models down)',
  })
  chat(@Body() dto: ChatRequestDto): Promise<ChatReply> {
    return this.chatService.chat(dto.message, dto.session_id);
  }

  /** Read a conversation's history. */
  @Get(':sessionId/messages')
  @ApiNotFoundResponse({ type: ErrorResponseDto, description: 'Conversation not found' })
  @ApiOperation({
    summary: 'Get conversation history',
    description: 'User and assistant messages, oldest first. Unknown id returns [].',
  })
  @ApiParam({ name: 'sessionId', format: 'uuid' })
  @ApiOkResponse({ type: ChatMessageDto, isArray: true })
  @ApiBadRequestResponse({ type: ErrorResponseDto, description: 'sessionId is not a UUID' })
  messages(@Param('sessionId', ParseUUIDPipe) sessionId: string) {
    return this.chatService.history(sessionId);
  }

  /** "New chat" button: forget a conversation. */
  @Delete(':sessionId')
  @ApiNotFoundResponse({ type: ErrorResponseDto, description: 'Conversation not found' })
  @ApiOperation({ summary: 'Delete a conversation' })
  @ApiParam({ name: 'sessionId', format: 'uuid' })
  @ApiOkResponse({ type: ClearResultDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto, description: 'sessionId is not a UUID' })
  clear(@Param('sessionId', ParseUUIDPipe) sessionId: string) {
    return this.chatService.clear(sessionId);
  }
}
