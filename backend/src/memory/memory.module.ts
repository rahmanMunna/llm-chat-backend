import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LlmModule } from '../llm/llm.module.js';
import { UsersModule } from '../users/users.module.js';
import { MemoryController } from './memory.controller.js';
import { Memory } from './memory.entity.js';
import { MemoryService } from './memory.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Memory]), LlmModule, UsersModule],
  controllers: [MemoryController],
  providers: [MemoryService],
  exports: [MemoryService], // ChatService uses it
})
export class MemoryModule {}