import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export const SWAGGER_PATH = 'docs';

/**
 * The document is built through a factory so the generation cost is only paid
 * the first time `/docs` is opened, not on every boot.
 */
export function setupSwagger(app: INestApplication): string {
  const config = new DocumentBuilder()
    .setTitle('satsy.id API')
    .setDescription('REST API for the satsy.id personal AI assistant')
    .setVersion('1.0')
    .addCookieAuth('satsy_session', { type: 'apiKey', in: 'cookie' }, 'session')
    .addTag('auth', 'Google sign-in and the browser session')
    .addTag('health', 'Liveness and readiness probes')
    .build();

  // Deliberately outside the global prefix: every route under the prefix is
  // already consumed by NotFoundController, which is registered before the
  // Swagger middleware.
  SwaggerModule.setup(
    SWAGGER_PATH,
    app,
    () => SwaggerModule.createDocument(app, config),
    {
      jsonDocumentUrl: `${SWAGGER_PATH}/json`,
      swaggerOptions: {
        persistAuthorization: true,
        tagsSorter: 'alpha',
        operationsSorter: 'alpha',
      },
    },
  );

  return SWAGGER_PATH;
}
