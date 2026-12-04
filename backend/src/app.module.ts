import { ServeStaticModule } from '@nestjs/serve-static';
import { ChatModule } from './chat/chat.module.js';
import { ConfigModule } from '@nestjs/config';
import { Module } from '@nestjs/common';
import { join } from 'node:path';
import { DatabaseModule } from './database/database.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),

    // Serve ../frontend/index.html at http://localhost:3000/
    ServeStaticModule.forRoot({
      rootPath: join(process.cwd(), '..', 'frontend'),
      exclude: ['/api/{*path}'],
    }),

    DatabaseModule,

    ChatModule],
  controllers: [],
  providers: [],
})
export class AppModule {}
