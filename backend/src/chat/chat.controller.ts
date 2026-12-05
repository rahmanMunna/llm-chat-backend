import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import {
  ApiBadGatewayResponse,
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUserId } from '../users/current-user-id.decorator.js';
import { UserIdGuard } from '../users/user-id.guard.js';
import { ChatService, type ChatReply } from './chat.service.js';
import { ChatRequestDto } from './dto/chat-request.dto.js';
import { ChatReplyDto, ErrorResponseDto } from './dto/chat-response.dto.js';

@ApiTags('Chat')
@ApiSecurity('user-id')
@ApiUnauthorizedResponse({ type: ErrorResponseDto, description: 'Missing or invalid X-User-Id header' })
@UseGuards(UserIdGuard)
@Controller('chat')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Post()
  @HttpCode(200)
  @ApiOperation({
    summary: 'Send a message',
    description:
      'First message: send only `message`. A new conversation is created and its ' +
      '`conversation_id` is returned. Send that id with every next message to continue it.',
  })
  @ApiOkResponse({ type: ChatReplyDto, description: 'The assistant replied' })
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    description: 'Empty/too long message, bad conversation_id, or an unknown field',
  })
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'conversation_id does not exist (or belongs to another user)',
  })
  @ApiBadGatewayResponse({
    type: ErrorResponseDto,
    description: 'The LLM provider failed (bad key, rate limit, all models down)',
  })
  chat(@CurrentUserId() userId: string, @Body() dto: ChatRequestDto): Promise<ChatReply> {
    return this.chatService.chat(userId, dto.message, dto.conversation_id);
  }
}