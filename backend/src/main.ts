import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module.js';
import { ValidationPipe } from '@nestjs/common';
import { ChatService } from './chat/chat.service.js';
import { LLM_PROVIDER, LlmProvider } from './llm/llm-provider.interface.js';
import { SessionStore } from './chat/session.store.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Check config BEFORE starting the server
  const config = app.get(ConfigService);
  const key = config.get<string>('LLM_API_KEY', '');
  console.log('LLM_BASE_URL :', config.get('LLM_BASE_URL'));
  console.log('LLM_MODELS   :', config.get('LLM_MODELS'));
  console.log(
    'LLM_API_KEY  :',
    key ? key.slice(0, 10) + '...(hidden)' : 'MISSING!',
  );

  // ---- TEMPORARY TEST v5: a full chat turn through ChatService ----
  const chatService = new ChatService(
    app.get<LlmProvider>(LLM_PROVIDER), // from DI
    new SessionStore(), // by hand (Step 9: DI)
    config, // from DI
  );

  try {
    const t1 = await chatService.chat('My name is Oni. I am learning NestJS.');
    console.log('\nTURN 1:', t1);

    const t2 = await chatService.chat(
      'What is my name and what am I learning?',
      t1.session_id,
    );
    console.log('\nTURN 2 reply:', t2.reply);
    console.log('Same session?', t1.session_id === t2.session_id);

    console.log(
      '\nStored history:',
      chatService.history(t1.session_id).length,
      'messages',
    );
  } catch (e) {
    console.error('Chat failed:', (e as Error).message);
  }
  // ---- END TEMPORARY TEST ----

  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  console.log(`Server running on http://localhost:${port}`);
}

await bootstrap();
