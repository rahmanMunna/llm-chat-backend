import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Conversation } from '../chat/entities/conversation.entity.js';
import { Message } from '../chat/entities/message.entity.js';
import { Memory } from '../memory/memory.entity.js';
import { User } from '../users/user.entity.js';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        url: config.getOrThrow<string>('DATABASE_URL'),
        entities: [User, Conversation, Message, Memory],
        // DEV ONLY: create/alter tables from the entities on startup.
        // In production we use migrations instead (a later step).
        synchronize: config.get('NODE_ENV') !== 'production',
        logging: ['error', 'warn', 'schema'],
      }),
    }),
  ],
})
export class DatabaseModule {}