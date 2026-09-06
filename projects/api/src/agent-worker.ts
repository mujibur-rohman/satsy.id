import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AgentWorkerAppModule } from './agent-worker.module.js';

const app = await NestFactory.createApplicationContext(AgentWorkerAppModule);
app.enableShutdownHooks();
new Logger('AgentWorker').log('Conversation worker started');
