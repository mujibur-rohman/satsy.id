import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './configure-app.js';
import { setupSwagger } from './config/swagger.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
    rawBody: true,
  });
  const config = configureApp(app);

  app.enableShutdownHooks();

  const docsPath = config.swaggerEnabled ? setupSwagger(app) : null;

  await app.listen(config.port);

  const logger = new Logger('Bootstrap');
  logger.log(
    `API ready at http://localhost:${config.port}/${config.apiPrefix} (${config.nodeEnv})`,
  );
  if (docsPath) {
    logger.log(`Swagger UI at http://localhost:${config.port}/${docsPath}`);
  }
}

await bootstrap();
