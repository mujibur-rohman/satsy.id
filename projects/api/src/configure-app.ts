import {
  ClassSerializerInterceptor,
  ValidationPipe,
  VersioningType,
  type INestApplication,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor.js';
import type { AdminConfig, AppConfig } from './config/configuration.js';

export function configureApp(app: INestApplication): AppConfig {
  const configService = app.get(ConfigService);
  const config = configService.getOrThrow<AppConfig>('app');
  const admin = configService.getOrThrow<AdminConfig>('admin');

  app.use(helmet());
  // The session arrives as a cookie, so it has to be parsed before any guard
  // looks for it.
  app.use(cookieParser());
  // The admin app is a separate origin and sends its key in a header rather
  // than a cookie, so it is listed here but needs no credentials.
  const origins = [...config.corsOrigins, ...admin.corsOrigins];

  app.enableCors({
    origin: origins.length > 0 ? origins : !config.isProduction,
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Admin-Key'],
  });

  app.setGlobalPrefix(config.apiPrefix);
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  app.useGlobalInterceptors(
    new LoggingInterceptor(),
    new ClassSerializerInterceptor(app.get(Reflector)),
  );
  app.useGlobalFilters(new AllExceptionsFilter());

  return config;
}
