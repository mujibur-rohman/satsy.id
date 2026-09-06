import type { AgentConfig } from '../../config/configuration.js';
import { routeFor } from './model-router.js';

const config = {
  simpleModel: 'gpt-4o-mini',
  complexModel: 'gpt-5.6-sol',
} as AgentConfig;

describe('model routing', () => {
  it('sends plain filing to the cheap model', () => {
    expect(routeFor('ingetin besok jam 9 bayar listrik', config)).toEqual({
      model: 'gpt-4o-mini',
    });
  });

  it('sends questions, long messages and attachments to the capable one', () => {
    expect(routeFor('tugas apa aja minggu ini?', config).model).toBe(
      'gpt-5.6-sol',
    );
    expect(routeFor('x'.repeat(200), config).model).toBe('gpt-5.6-sol');
    expect(routeFor('ini apa', config, { hasMedia: true }).model).toBe(
      'gpt-5.6-sol',
    );
  });

  /**
   * The regression: "jam 9" answering "jam berapa?" is the shortest message
   * there is, and also the one that has to reconstruct the request from
   * history and act on it. Routed cheaply, it answered "sudah saya buat"
   * without calling a single tool.
   */
  it('sends the answer to its own question to the capable model', () => {
    expect(routeFor('jam 9', config, { answersQuestion: true }).model).toBe(
      'gpt-5.6-sol',
    );
    expect(routeFor('jam 9', config).model).toBe('gpt-4o-mini');
  });
});
