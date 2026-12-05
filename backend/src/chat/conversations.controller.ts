import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUserId } from '../users/current-user-id.decorator.js';
import { UserIdGuard } from '../users/user-id.guard.js';
import { ConversationsService } from './conversations.service.js';
import {
  ChatMessageDto,
  ConversationSummaryDto,
  DeletedResultDto,
  ErrorResponseDto,
} from './dto/chat-response.dto.js';
import { RenameConversationDto } from './dto/rename-conversation.dto.js';

@ApiTags('Conversations')
@ApiSecurity('user-id')
@ApiUnauthorizedResponse({ type: ErrorResponseDto, description: 'Missing or invalid X-User-Id header' })
@UseGuards(UserIdGuard)
@Controller('conversations')
export class ConversationsController {
  constructor(private readonly conversations: ConversationsService) {}

  @Get()
  @ApiOperation({ summary: 'List my conversations', description: 'Most recently used first (max 50).' })
  @ApiOkResponse({ type: ConversationSummaryDto, isArray: true })
  list(@CurrentUserId() userId: string) {
    return this.conversations.list(userId);
  }

  @Get(':id/messages')
  @ApiOperation({ summary: 'Get the messages of a conversation', description: 'Oldest first.' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: ChatMessageDto, isArray: true })
  @ApiBadRequestResponse({ type: ErrorResponseDto, description: 'id is not a UUID' })
  @ApiNotFoundResponse({ type: ErrorResponseDto, description: 'Conversation not found' })
  messages(@CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.conversations.messages(id, userId);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Rename a conversation' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiBadRequestResponse({ type: ErrorResponseDto, description: 'Empty or too long title' })
  @ApiNotFoundResponse({ type: ErrorResponseDto, description: 'Conversation not found' })
  rename(
    @CurrentUserId() userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RenameConversationDto,
  ) {
    return this.conversations.rename(id, userId, dto.title);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a conversation and its messages' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: DeletedResultDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto, description: 'Conversation not found' })
  remove(@CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.conversations.remove(id, userId);
  }
}