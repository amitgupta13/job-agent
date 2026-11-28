import { Command, MemorySaver } from '@langchain/langgraph';
import { describe, expect, it, vi } from 'vitest';
import { buildGraph, type GraphDeps, MAX_EXTRACT_ATTEMPTS } from './graph.js';
import type { Extraction } from './types.js';

const extraction: Extraction = {
  isJobRelated: true,
  company: 'Acme',
  role: 'Backend Engineer',
  requirements: [{ text: 'Node.js', mustHave: true }],
};

const fakeDeps = (overrides: Partial<GraphDeps> = {}): GraphDeps => ({
  extract: vi.fn(async () => extraction),
  search: vi.fn(async () => [{ id: 1, section: 'Skills', text: 'Node.js and NestJS' }]),
  judge: vi.fn(async () => ({ verdict: 'met' as const, reason: 'listed', chunkId: 1, quote: 'Node.js' })),
  draft: vi.fn(async () => 'Hello'),
  save: vi.fn(async () => {}),
  ...overrides,
});

const input = { analysisId: 'a1', sourceText: 'job', extraction: null, attempts: 0 };
const thread = { configurable: { thread_id: 'a1' } };

describe('analysis graph', () => {
  it('pauses for review and saves only after approval', async () => {
    const deps = fakeDeps();
    const graph = buildGraph(deps, new MemorySaver());

    await graph.invoke(input, thread);
    expect((await graph.getState(thread)).next).toEqual(['review']);
    expect(deps.save).not.toHaveBeenCalled();

    await graph.invoke(new Command({ resume: { action: 'approve', reply: 'Edited' } }), thread);
    expect(deps.save).toHaveBeenCalledWith('a1', { action: 'approve', reply: 'Edited' }, 'Edited');
    // Resuming must not repeat earlier model calls.
    expect(deps.draft).toHaveBeenCalledTimes(1);
  });

  it('retries invalid extraction, then stops without drafting', async () => {
    const deps = fakeDeps({ extract: vi.fn(async () => null) });
    await buildGraph(deps, new MemorySaver()).invoke(input, thread);
    expect(deps.extract).toHaveBeenCalledTimes(MAX_EXTRACT_ATTEMPTS);
    expect(deps.draft).not.toHaveBeenCalled();
  });

  it('stops on text that is not about a job', async () => {
    const deps = fakeDeps({ extract: vi.fn(async () => ({ ...extraction, isJobRelated: false, requirements: [] })) });
    await buildGraph(deps, new MemorySaver()).invoke(input, thread);
    expect(deps.search).not.toHaveBeenCalled();
  });

  it('continues from the failed step after a model outage', async () => {
    const draft = vi.fn().mockRejectedValueOnce(new Error('fetch failed')).mockResolvedValue('Hello');
    const deps = fakeDeps({ draft });
    const graph = buildGraph(deps, new MemorySaver());

    await expect(graph.invoke(input, thread)).rejects.toThrow('fetch failed');
    await graph.invoke(null, thread);

    expect((await graph.getState(thread)).next).toEqual(['review']);
    expect(deps.extract).toHaveBeenCalledTimes(1);
    expect(deps.judge).toHaveBeenCalledTimes(1);
  });
});
