import type { User } from '../../../database/entities/index.js';
import type { MemoriesService } from '../../memories/memories.service.js';
import { SaveMemoryTool, SearchMemoryTool } from './memory-tools.js';

const user = {
  id: 'user-1',
  locale: 'id-ID',
} as User;

describe('SaveMemoryTool notes', () => {
  it('returns the stored value for a fact so the reply can be verified', async () => {
    const memory = {
      id: 'memory-bank',
      summary: null,
      content: 'Rekening BRI: 0923242342',
      kind: 'fact',
    };
    const memories = {
      save: vi.fn().mockResolvedValue({ memory, merged: false }),
    } as unknown as MemoriesService;

    const result = JSON.parse(
      await new SaveMemoryTool(memories).run(
        {
          title: null,
          content: memory.content,
          kind: 'fact',
          importance: 3,
          tags: [],
        },
        { user, now: new Date() },
      ),
    );

    expect(result).toMatchObject({
      ok: true,
      content: memory.content,
      kind: 'fact',
    });
  });

  it.each([
    ['Ide konten budgeting anak kos', 'Ide konten budgeting anak kos'],
    ['Ide Konten: bahas budgeting anak kos', 'Ide konten tentang budgeting anak kos'],
  ])('rejects a title that repeats the note body', async (title, content) => {
    const memories = { createNote: vi.fn() } as unknown as MemoriesService;

    const result = JSON.parse(
      await new SaveMemoryTool(memories).run(
        { title, content, kind: 'note', importance: 3, tags: [] },
        { user, now: new Date() },
      ),
    );

    expect(result).toMatchObject({
      ok: false,
      code: 'note_title_content_duplicate',
    });
    expect(memories.createNote).not.toHaveBeenCalled();
  });

  it('stores a short title separately from the complete searchable body', async () => {
    const memory = {
      id: 'memory-1',
      summary: 'Ide budgeting anak kos',
      content: 'Budgeting anak kos dengan metode 50/30/20 dan batas makan Rp50.000 per hari.',
      kind: 'note',
    };
    const memories = {
      createNote: vi.fn().mockResolvedValue(memory),
    } as unknown as MemoriesService;

    const result = JSON.parse(
      await new SaveMemoryTool(memories).run(
        {
          title: memory.summary,
          content: memory.content,
          kind: 'note',
          importance: 3,
          tags: ['budgeting'],
        },
        { user, now: new Date() },
      ),
    );

    expect(memories.createNote).toHaveBeenCalledWith(user, {
      title: memory.summary,
      content: memory.content,
      importance: 3,
      tags: ['budgeting'],
    });
    expect(result).toMatchObject({
      ok: true,
      title: memory.summary,
      content: memory.content,
    });
  });
});

describe('SearchMemoryTool relevance', () => {
  it('tells the AI to find corrections by the prior subject and old value', () => {
    const tool = new SearchMemoryTool({} as MemoriesService).definition;
    const properties = tool.parameters.properties as Record<
      string,
      { description?: string }
    >;

    expect(tool.description).toContain('old value from the prior user request');
    expect(properties.query.description).toContain('prior subject and old value');
    expect(properties.kind.description).toContain(
      'fact for a correction to a durable fact',
    );
  });

  it('passes the AI-selected note filter to retrieval', async () => {
    const memories = {
      retrieve: vi.fn().mockResolvedValue([
        {
          id: 'note-1',
          kind: 'note',
          summary: 'Ide bikin app laundry',
          content: 'Ide untuk membuat aplikasi laundry.',
        },
      ]),
    } as unknown as MemoriesService;

    const result = JSON.parse(
      await new SearchMemoryTool(memories).run(
        { query: 'ide konten', kind: 'note' },
        { user, now: new Date() },
      ),
    );

    expect(memories.retrieve).toHaveBeenCalledWith(
      user.id,
      'ide konten',
      5,
      'note',
    );
    expect(result.memories).toEqual([
      expect.objectContaining({ kind: 'note', title: 'Ide bikin app laundry' }),
    ]);
  });

  it('keeps general memory searches unfiltered', async () => {
    const memories = {
      retrieve: vi.fn().mockResolvedValue([]),
    } as unknown as MemoriesService;

    await new SearchMemoryTool(memories).run(
      { query: 'Atlas', kind: null },
      { user, now: new Date() },
    );

    expect(memories.retrieve).toHaveBeenCalledWith(
      user.id,
      'Atlas',
      5,
      undefined,
    );
  });
});
