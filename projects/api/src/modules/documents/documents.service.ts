import { BadRequestException, Injectable } from '@nestjs/common';
import { API_ERRORS } from '../../common/copy/api-errors.copy.js';
import type { Attachment, DocumentJob, PdfOperation, User } from '../../database/entities/index.js';
import { storageLimitBytes } from '../users/plan.js';
import { AttachmentsRepository } from '../attachments/attachments.repository.js';
import { AttachmentsService } from '../attachments/attachments.service.js';
import { ObjectStorage } from '../attachments/object-storage.js';
import { DocumentJobsRepository } from './document-jobs.repository.js';
import { executePdfOperation } from './pdf-engine.js';

export interface DocumentJobView {
  id: string;
  operation: PdfOperation;
  status: DocumentJob['status'];
  parameters: Record<string, unknown>;
  inputs: FileView[];
  outputs: FileView[];
  errorCode: string | null;
  note: string | null;
  inputBytes: number;
  outputBytes: number;
  createdAt: string;
  updatedAt: string;
}
interface FileView { id: string; filename: string; mimeType: string; sizeBytes: number; downloadable: boolean }

@Injectable()
export class DocumentsService {
  constructor(
    private readonly jobs: DocumentJobsRepository,
    private readonly files: AttachmentsRepository,
    private readonly attachments: AttachmentsService,
    private readonly storage: ObjectStorage,
  ) {}

  async list(userId: string, limit?: number): Promise<DocumentJobView[]> {
    return Promise.all((await this.jobs.recent(userId, limit)).map((job) => this.view(userId, job)));
  }

  async get(userId: string, id: string): Promise<DocumentJobView> {
    return this.view(userId, await this.jobs.findOneOrFail(userId, { id }));
  }

  async create(
    user: User,
    input: { operation: PdfOperation; inputIds: string[]; parameters?: Record<string, unknown>; outputName?: string },
  ): Promise<DocumentJobView> {
    const sources = await Promise.all(input.inputIds.map((id) => this.attachments.storedFile(user.id, id)));
    this.validateInputs(input.operation, sources);
    const inputBytes = sources.reduce((sum, file) => sum + Number(file.sizeBytes), 0);
    if (inputBytes > 30 * 1024 * 1024) throw new BadRequestException('Total input maksimal 30 MiB.');

    const available = storageLimitBytes(user) - await this.files.storageUsedBytes(user.id);
    if (available < this.estimatedOutput(input.operation, inputBytes, input.parameters ?? {})) {
      throw new BadRequestException(API_ERRORS.storageFull);
    }

    const job = await this.jobs.create(user.id, {
      operation: input.operation,
      status: 'running',
      inputIds: input.inputIds,
      parameters: input.parameters ?? {},
      outputIds: [],
      errorCode: null,
      note: null,
      inputBytes: String(inputBytes),
      outputBytes: '0',
    });

    try {
      const engine = await executePdfOperation(
        input.operation,
        await Promise.all(sources.map(async (file) => ({
          filename: file.filename,
          mimeType: file.mimeType,
          bytes: await this.storage.get(file.storageKey!),
        }))),
        input.parameters ?? {},
        input.outputName,
      );
      const generatedBytes = engine.outputs.reduce((sum, output) => sum + output.bytes.byteLength, 0);
      const freeNow = storageLimitBytes(user) - await this.files.storageUsedBytes(user.id);
      if (generatedBytes > freeNow) throw new BadRequestException(API_ERRORS.storageFull);
      const outputs: Attachment[] = [];
      for (const output of engine.outputs) {
        outputs.push(await this.attachments.storeGenerated(user, output));
      }
      const outputBytes = outputs.reduce((sum, file) => sum + Number(file.sizeBytes), 0);
      await this.jobs.update(user.id, { id: job.id }, {
        status: 'succeeded', outputIds: outputs.map((file) => file.id),
        outputBytes: String(outputBytes), note: engine.note,
      });
    } catch (error) {
      const code = typeof (error as { code?: unknown }).code === 'string'
        ? String((error as { code: string }).code)
        : error instanceof BadRequestException && error.message === API_ERRORS.storageFull
          ? 'storage_full' : 'processing_failed';
      const note = code === 'storage_full'
        ? 'Penyimpanan tidak cukup. Bersihkan file yang tidak diperlukan dulu, lalu coba lagi.'
        : error instanceof Error ? error.message : 'Dokumen gagal diproses.';
      await this.jobs.update(user.id, { id: job.id }, { status: 'failed', errorCode: code, note });
    }

    return this.get(user.id, job.id);
  }

  private async view(userId: string, job: DocumentJob): Promise<DocumentJobView> {
    const file = async (id: string): Promise<FileView | null> => {
      const found = await this.files.findOne(userId, { id });
      return found ? { id: found.id, filename: found.filename, mimeType: found.mimeType, sizeBytes: Number(found.sizeBytes), downloadable: !!found.storageKey } : null;
    };
    const inputs = (await Promise.all(job.inputIds.map(file))).filter((value): value is FileView => value !== null);
    const outputs = (await Promise.all(job.outputIds.map(file))).filter((value): value is FileView => value !== null);
    return { id: job.id, operation: job.operation, status: job.status, parameters: job.parameters, inputs, outputs,
      errorCode: job.errorCode, note: job.note, inputBytes: Number(job.inputBytes), outputBytes: Number(job.outputBytes),
      createdAt: job.createdAt.toISOString(), updatedAt: job.updatedAt.toISOString() };
  }

  private validateInputs(operation: PdfOperation, sources: Attachment[]): void {
    if (sources.length > 10) throw new BadRequestException('Maksimal 10 file per pekerjaan.');
    const images = operation === 'PDF07';
    if (sources.some((file) => images ? !['image/jpeg', 'image/png', 'image/webp'].includes(file.mimeType) : file.mimeType !== 'application/pdf')) {
      throw new BadRequestException(images ? 'Gunakan gambar JPEG, PNG, atau WebP.' : 'Operasi ini hanya menerima PDF.');
    }
    if (operation === 'PDF01' && sources.length < 2) throw new BadRequestException('Gabung PDF membutuhkan minimal dua file.');
    if (!['PDF01', 'PDF07'].includes(operation) && sources.length !== 1) throw new BadRequestException('Operasi ini membutuhkan tepat satu file input.');
  }

  private estimatedOutput(operation: PdfOperation, inputBytes: number, parameters: Record<string, unknown>): number {
    if (operation === 'PDF08' && typeof parameters.targetBytes === 'number') return Math.min(inputBytes, Math.max(parameters.targetBytes, 1));
    if (operation === 'PDF09') return Math.min(inputBytes * 3, 50 * 1024 * 1024);
    if (operation === 'PDF07' || operation === 'PDF10') return Math.min(inputBytes * 2, 50 * 1024 * 1024);
    return Math.min(inputBytes, 50 * 1024 * 1024);
  }
}
