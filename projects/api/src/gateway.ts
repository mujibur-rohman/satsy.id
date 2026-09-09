import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { GatewayAppModule } from './gateway.module.js';

/**
 * The channel gateway process. Telegram polls outbound; the WAHA adapter
 * owns a small internal HTTP webhook listener. The REST account controllers
 * are never mounted here, so the Nest runtime remains an application context.
 */
async function bootstrap(): Promise<void> {
  // No `bufferLogs`: an application context never flushes them on its own, so
  // buffering here means the boot log — including the warning about a missing
  // bot token — is simply never printed.
  const app = await NestFactory.createApplicationContext(GatewayAppModule);

  app.enableShutdownHooks();

  new Logger('Gateway').log('Channel gateway started');
}

await bootstrap();
