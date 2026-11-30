import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { API_ERRORS } from '../../common/copy/api-errors.copy.js';
import type { AgentConfig } from '../../config/configuration.js';
import {
  FileReader,
  type FileReadRequest,
  type FileReadResult,
} from './file-reader.js';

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
  'Baca berkas ini dan kembalikan hasil terstruktur dalam bahasa Indonesia.',
  '',
  'Aturan:',
  '- Salin semua teks yang terbaca apa adanya, termasuk angka, tanggal, dan nominal.',
  '- Pada struk, perhatikan nominal yang benar-benar dibayar pada label Total/Grand Total; salin label dan angkanya bersama bila terbaca. Jangan memakai harga item, subtotal, atau diskon sebagai total.',
  '- Jangan menebak yang tidak terbaca. Tulis "(tidak terbaca)" untuk bagian itu.',
  '- Jangan menyimpulkan, mengklasifikasi, atau menyarankan tindakan.',
  '- Kalau isinya panjang, tetap salin seluruhnya secara berurutan.',
  '- Kalau tidak ada teks sama sekali, tulis satu kalimat deskripsi singkat isinya.',
  '- description harus satu kalimat faktual maksimal 240 karakter untuk daftar file.',
  '- suggested_filename adalah nama singkat sesuai isi berkas, 2-6 kata huruf kecil dipisah tanda hubung, tanpa ekstensi. Jangan masukkan nomor identitas, alamat, atau data pribadi sensitif.',
  '- detected_type hanya menggolongkan isi, bukan menentukan tindakan pengguna.',
  '- Gunakan receipt untuk semua bukti pembayaran yang sudah terjadi: struk belanja, struk transfer ATM, bukti transfer bank, QRIS, atau e-wallet, termasuk bila berupa screenshot. Gunakan invoice hanya untuk tagihan yang belum dibayar.',
].join('\n');

const DETECTED_TYPES = [
  'receipt',
  'invoice',
  'identity_document',
  'contract',
  'report',
  'form',
  'table',
  'screenshot',
  'photo',
  'document',
  'other',
] as const;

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

  async read(request: FileReadRequest): Promise<FileReadResult> {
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
              : { type: 'input_image', image_url: data, detail: 'high' },
          ],
        },
      ],
      text: {
        format: {
          type: 'json_schema',
          name: 'file_read',
          strict: true,
          schema: {
            type: 'object',
            additionalProperties: false,
            required: ['extracted_text', 'description', 'detected_type', 'suggested_filename'],
            properties: {
              extracted_text: { type: 'string' },
              description: { type: ['string', 'null'] },
              detected_type: { type: 'string', enum: DETECTED_TYPES },
              suggested_filename: { type: ['string', 'null'] },
            },
          },
        },
      },
    } as never);

    const output = (
      (response as { output_text?: string }).output_text ?? ''
    ).trim();

    if (!output) {
      return { extractedText: '', description: null, detectedType: 'other' };
    }

    const parsed = JSON.parse(output) as {
      extracted_text: unknown;
      description: unknown;
      detected_type: unknown;
      suggested_filename: unknown;
    };
    const detectedType = DETECTED_TYPES.includes(
      parsed.detected_type as (typeof DETECTED_TYPES)[number],
    )
      ? (parsed.detected_type as FileReadResult['detectedType'])
      : 'other';

    const description =
      typeof parsed.description === 'string' && parsed.description.trim()
        ? parsed.description.trim().slice(0, 500)
        : null;
    const extractedText =
      typeof parsed.extracted_text === 'string'
        ? parsed.extracted_text.trim()
        : '';
    const suggestedFilename =
      typeof parsed.suggested_filename === 'string' && parsed.suggested_filename.trim()
        ? parsed.suggested_filename.trim()
        : null;

    return {
      // A photo with no writing is still readable: its visual description is
      // the searchable content and keeps ingestion from treating it as empty.
      extractedText: extractedText || description || '',
      description,
      suggestedFilename,
      detectedType,
    };
  }
}
