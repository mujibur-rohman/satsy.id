import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI, { toFile } from 'openai';
import { API_ERRORS } from '../../common/copy/api-errors.copy.js';
import type { AgentConfig } from '../../config/configuration.js';
import { Transcriber, type TranscriptionRequest } from './transcriber.js';

@Injectable()
export class OpenAiTranscriber extends Transcriber {
  private readonly logger = new Logger(OpenAiTranscriber.name);
  private readonly client: OpenAI | null;
  private readonly model: string;

  constructor(config: ConfigService) {
    super();

    const agent = config.getOrThrow<AgentConfig>('agent');
    this.model = agent.transcribeModel;
    this.client = agent.apiKey ? new OpenAI({ apiKey: agent.apiKey }) : null;

    if (!this.client) {
      this.logger.warn(
        'OPENAI_API_KEY is not set — voice notes cannot be read',
      );
    }
  }

  get isConfigured(): boolean {
    return this.client !== null;
  }

  async transcribe(request: TranscriptionRequest): Promise<string> {
    if (!this.client) {
      throw new ServiceUnavailableException(API_ERRORS.agentNotConfigured);
    }

    const response = await this.client.audio.transcriptions.create({
      model: this.model,
      file: await toFile(request.audio, request.fileName, {
        type: request.mimeType,
      }),
      language: request.language,
    });

    return response.text.trim();
  }
}
