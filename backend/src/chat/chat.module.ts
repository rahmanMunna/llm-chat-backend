import { Module } from '@nestjs/common';
import { LlmModule } from '../llm/llm.module.js';
import { ChatController } from './chat.controller.js';
import { ChatService } from './chat.service.js';
import { SessionStore } from './session.store.js';

@Module({
  imports: [LlmModule],
  controllers: [ChatController],
  providers: [ChatService, SessionStore],
})
export class ChatModule {}
