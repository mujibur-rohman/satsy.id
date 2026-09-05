import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { API_ERRORS } from '../../common/copy/api-errors.copy.js';
import type { AgentConfig } from '../../config/configuration.js';
import { EMBEDDING_DIMENSIONS } from '../../database/entities/index.js';
import { Embedder } from './embedder.js';

/**
 * 02-arsitektur-teknis.md asks for a multilingual model with strong
 * Indonesian. The dimension count is pinned to the column width rather than
 * left to the model's default: changing it is a migration, not a config edit.
 */
@Injectable()
export class OpenAiEmbedder extends Embedder {
  private readonly logger = new Logger(OpenAiEmbedder.name);
  private readonly client: OpenAI | null;
  private readonly model: string;

  constructor(config: ConfigService) {
    super();

    const agent = config.getOrThrow<AgentConfig>('agent');
    this.model = agent.embeddingModel;
    this.client = agent.apiKey ? new OpenAI({ apiKey: agent.apiKey }) : null;

    if (!this.client) {
      this.logger.warn(
        'OPENAI_API_KEY is not set — nothing can be remembered or searched',
      );
    }
  }

  get isConfigured(): boolean {
    return this.client !== null;
  }

  async embed(text: string): Promise<number[]> {
    if (!this.client) {
      throw new ServiceUnavailableException(API_ERRORS.agentNotConfigured);
    }

    const response = await this.client.embeddings.create({
      model: this.model,
      input: text,
      dimensions: EMBEDDING_DIMENSIONS,
    });

    return response.data[0].embedding;
  }
}
