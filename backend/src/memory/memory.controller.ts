import { Controller, Delete, Get, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiProperty,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { DeletedResultDto, ErrorResponseDto } from '../chat/dto/chat-response.dto.js';
import { CurrentUserId } from '../users/current-user-id.decorator.js';
import { UserIdGuard } from '../users/user-id.guard.js';
import { MemoryService, type MemoryItem } from './memory.service.js';

class MemoryItemDto implements MemoryItem {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Name is Munna' })
  content: string;

  @ApiProperty({ example: '2026-12-05T12:02:15.004Z' })
  created_at: string;
}

@ApiTags('Memory')
@ApiSecurity('user-id')
@ApiUnauthorizedResponse({ type: ErrorResponseDto, description: 'Missing or invalid X-User-Id header' })
@UseGuards(UserIdGuard)
@Controller('memories')
export class MemoryController {
  constructor(private readonly memory: MemoryService) {}

  @Get()
  @ApiOperation({
    summary: 'What the assistant remembers about me',
    description: 'Facts learned from all my chats. They are added to the system prompt of every chat.',
  })
  @ApiOkResponse({ type: MemoryItemDto, isArray: true })
  list(@CurrentUserId() userId: string) {
    return this.memory.list(userId);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Forget one fact' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: DeletedResultDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto, description: 'Memory not found' })
  remove(@CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.memory.remove(id, userId);
  }
}