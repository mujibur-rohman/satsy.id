import type { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import { OpenAiFileReader } from './openai-file-reader.js';

function reader(output: Record<string, unknown>) {
  const instance = new OpenAiFileReader({
    getOrThrow: () => ({ apiKey: 'test-key', visionModel: 'vision-test' }),
  } as unknown as ConfigService);
  const create = vi.fn().mockResolvedValue({
    output_text: JSON.stringify(output),
  });
  (
    instance as unknown as {
      client: { responses: { create: typeof create } };
    }
  ).client = { responses: { create } };

  return { instance, create };
}

describe('OpenAI file reader metadata', () => {
  it('returns searchable OCR separately from display metadata', async () => {
    const { instance, create } = reader({
      extracted_text: 'BreadTalk\nTotal 43.500',
      description: 'Struk BreadTalk dengan total Rp43.500.',
      detected_type: 'receipt',
    });

    await expect(
      instance.read({
        bytes: Buffer.from('image'),
        mimeType: 'image/jpeg',
        fileName: 'receipt.jpg',
      }),
    ).resolves.toEqual({
      extractedText: 'BreadTalk\nTotal 43.500',
      description: 'Struk BreadTalk dengan total Rp43.500.',
      detectedType: 'receipt',
    });
    expect(create.mock.calls[0][0].text.format).toMatchObject({
      type: 'json_schema',
      strict: true,
    });
  });

  it('uses the visual description as searchable text when a photo has no writing', async () => {
    const { instance } = reader({
      extracted_text: '',
      description: 'Seekor kucing tidur di atas sofa.',
      detected_type: 'photo',
    });

    await expect(
      instance.read({
        bytes: Buffer.from('image'),
        mimeType: 'image/png',
        fileName: 'photo.png',
      }),
    ).resolves.toEqual({
      extractedText: 'Seekor kucing tidur di atas sofa.',
      description: 'Seekor kucing tidur di atas sofa.',
      detectedType: 'photo',
    });
  });
});
