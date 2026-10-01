import { Injectable } from '@nestjs/common';
import { PDF_OPERATIONS, type PdfOperation } from '../../../database/entities/index.js';
import { DocumentsService } from '../../documents/documents.service.js';
import type { ToolDefinition } from '../responses-client.js';
import type { AgentTool, ToolContext } from './agent-tool.js';

@Injectable()
export class CreateDocumentJobTool implements AgentTool {
  constructor(private readonly documents: DocumentsService) {}

  readonly definition: ToolDefinition = {
    type: 'function',
    name: 'create_document_job',
    description: 'Run one supported PDF operation (PDF01 through PDF12) on file ids returned by search_files. The source files are never overwritten. Successful outputs are filed under Dokumen or Foto and count against storage.',
    strict: true,
    parameters: {
      type: 'object', additionalProperties: false,
      required: ['operation', 'input_ids', 'output_name', 'pages', 'ranges', 'order', 'angle', 'target_bytes', 'format', 'mode'],
      properties: {
        operation: { type: 'string', enum: [...PDF_OPERATIONS] },
        input_ids: { type: 'array', minItems: 1, maxItems: 10, items: { type: 'string' } },
        output_name: { type: ['string', 'null'] },
        pages: { type: ['string', 'null'], description: '1-based pages, e.g. 1,3-5 or all.' },
        ranges: { type: ['array', 'null'], items: { type: 'string' }, description: 'PDF02 ranges, e.g. ["1-3","4-8"].' },
        order: { type: ['string', 'null'], description: 'PDF04 complete 1-based page order.' },
        angle: { type: ['number', 'null'], enum: [90, 180, 270, null] },
        target_bytes: { type: ['number', 'null'] },
        format: { type: ['string', 'null'], enum: ['png', 'jpeg', 'csv', 'xlsx', null] },
        mode: { type: ['string', 'null'], enum: ['text', 'searchable_pdf', null] },
      },
    },
  };

  async run(args: Record<string, unknown>, context: ToolContext): Promise<string> {
    if (!PDF_OPERATIONS.includes(args.operation as PdfOperation) || !Array.isArray(args.input_ids)) {
      return JSON.stringify({ ok: false, reason: 'Operasi atau file input tidak valid.' });
    }
    const parameters = Object.fromEntries([
      ['pages', args.pages], ['ranges', args.ranges], ['order', args.order], ['angle', args.angle],
      ['targetBytes', args.target_bytes], ['format', args.format], ['mode', args.mode],
    ].filter(([, value]) => value !== null && value !== undefined));
    try {
      const job = await this.documents.create(context.user, {
        operation: args.operation as PdfOperation,
        inputIds: args.input_ids.filter((id): id is string => typeof id === 'string'),
        parameters,
        ...(typeof args.output_name === 'string' && args.output_name.trim() ? { outputName: args.output_name.trim() } : {}),
      });
      if (job.status === 'succeeded') job.outputs.forEach((output) => context.attachFile?.(output.id));
      return JSON.stringify({ ok: job.status === 'succeeded', job_id: job.id, operation: job.operation,
        status: job.status, title: job.outputs.map((output) => output.filename).join(', ') || undefined,
        kind: 'document', outputs: job.outputs, note: job.note, code: job.errorCode,
        reason: job.status === 'succeeded' ? undefined : job.note });
    } catch (error) {
      return JSON.stringify({ ok: false, reason: error instanceof Error ? error.message : 'Pekerjaan PDF gagal dibuat.' });
    }
  }
}
