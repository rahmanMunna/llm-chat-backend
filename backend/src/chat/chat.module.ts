import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LlmModule } from '../llm/llm.module.js';
import { UsersModule } from '../users/users.module.js';
import { ChatController } from './chat.controller.js';
import { ChatService } from './chat.service.js';
import { ConversationStore } from './conversation.store.js';
import { ConversationsController } from './conversations.controller.js';
import { ConversationsService } from './conversations.service.js';
import { Conversation } from './entities/conversation.entity.js';
import { Message } from './entities/message.entity.js';
import { MemoryModule } from '../memory/memory.module.js';

@Module({
  imports: [
    LlmModule,
    UsersModule,
    MemoryModule,
    TypeOrmModule.forFeature([Conversation, Message]),
  ],
  controllers: [ChatController, ConversationsController],
  providers: [ChatService, ConversationsService, ConversationStore],
})
export class ChatModule {}  