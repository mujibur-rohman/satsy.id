import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { API_ERRORS } from '../../common/copy/api-errors.copy.js';
import type { AgentConfig } from '../../config/configuration.js';
import { FileReader, type FileReadRequest } from './file-reader.js';

/**
 * The instruction is deliberately narrow: copy it out, do not interpret it.
 *
 * A "helpful" summary here would decide what the file was about before the
 * agent gets to, and the agent is the half that knows the user, the time and
 * the tie-break rules. Inventing is called out explicitly because a model
 * asked to read a blurry total will otherwise supply a plausible one, and a
 * wrong amount on a bill is worse than no amount (F02 §11).
 */
const INSTRUCTION = [
  'Baca berkas ini dan tulis isinya dalam bahasa Indonesia.',
  '',
  'Aturan:',
  '- Salin semua teks yang terbaca apa adanya, termasuk angka, tanggal, dan nominal.',
  '- Jangan menebak yang tidak terbaca. Tulis "(tidak terbaca)" untuk bagian itu.',
  '- Jangan menyimpulkan, mengklasifikasi, atau menyarankan tindakan.',
  '- Kalau isinya panjang, tetap salin seluruhnya secara berurutan.',
  '- Kalau tidak ada teks sama sekali, tulis satu kalimat deskripsi singkat isinya.',
].join('\n');

@Injectable()
export class OpenAiFileReader extends FileReader {
  private readonly logger = new Logger(OpenAiFileReader.name);
  private readonly client: OpenAI | null;
  private readonly model: string;

  constructor(config: ConfigService) {
    super();

    const agent = config.getOrThrow<AgentConfig>('agent');
    this.model = agent.visionModel;
    this.client = agent.apiKey ? new OpenAI({ apiKey: agent.apiKey }) : null;

    if (!this.client) {
      this.logger.warn('OPENAI_API_KEY is not set — files cannot be read');
    }
  }

  get isConfigured(): boolean {
    return this.client !== null;
  }

  async read(request: FileReadRequest): Promise<string> {
    if (!this.client) {
      throw new ServiceUnavailableException(API_ERRORS.agentNotConfigured);
    }

    // Inline base64 rather than an uploaded file or a URL: the object in S3 is
    // private, and both alternatives are a second thing to get right — and to
    // clean up — on every read.
    const data = `data:${request.mimeType};base64,${request.bytes.toString('base64')}`;
    const response = await this.client.responses.create({
      model: this.model,
      input: [
        {
          role: 'user',
          content: [
            { type: 'input_text', text: INSTRUCTION },
            request.mimeType === 'application/pdf'
              ? {
                  type: 'input_file',
                  filename: request.fileName,
                  file_data: data,
                }
              : { type: 'input_image', image_url: data, detail: 'auto' },
          ],
        },
      ],
    } as never);

    return ((response as { output_text?: string }).output_text ?? '').trim();
  }
}
