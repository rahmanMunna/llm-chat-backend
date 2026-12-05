import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { apiReference } from '@scalar/nestjs-api-reference';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const logger = new Logger('Bootstrap');

  app.setGlobalPrefix('api');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Fail loudly at startup if the key is missing, not on the first user request
  const config = app.get(ConfigService);
  if (!config.get<string>('LLM_API_KEY')) {
    logger.warn('LLM_API_KEY is missing in .env, so chat requests will fail with 502');
  }

  // ---- API docs (OpenAPI spec + Scalar UI). Off in production. ----
  const docsEnabled = config.get<string>('NODE_ENV') !== 'production';
  if (docsEnabled) {
    // 1. Describe the API: Nest scans controllers + DTO decorators to build the spec
    const openApiConfig = new DocumentBuilder()
      .setTitle('LLM Chat API')
      .setDescription(
        'Chat with an LLM through our NestJS backend. ' +
          'Start a chat without conversation_id, then send the returned conversation_id with each next message.',
      )
      .setVersion('1.0')
      // Lets Scalar send the X-User-Id header: enter any UUID once under "Authentication"
      .addApiKey(
        {
          type: 'apiKey',
          in: 'header',
          name: 'X-User-Id',
          description: 'Your anonymous user id (any UUID). The web page creates one automatically.',
        },
        'user-id',
      )
      .build();
    const document = SwaggerModule.createDocument(app, openApiConfig);

    // 2. Serve the raw spec as JSON (Postman, Insomnia and code generators can import it)
    SwaggerModule.setup('api/swagger', app, document, {
      ui: false, // we use Scalar instead of the default Swagger UI
      jsonDocumentUrl: 'api/openapi.json',
    });

    // 3. Serve the Scalar UI, which reads that JSON
    app.use(
      '/api/docs',
      apiReference({
        url: '/api/openapi.json',
        pageTitle: 'LLM Chat API',
        persistAuth: true, // remember the X-User-Id you enter, across page reloads
      }),
    );
  }

  const port = config.get<number>('PORT', 3000);
  await app.listen(port);
  logger.log(`Server running on http://localhost:${port}/api`);
  if (docsEnabled) {
    logger.log(`API docs (Scalar):  http://localhost:${port}/api/docs`);
  }
}

await bootstrap();
