import { Annotation, type BaseCheckpointSaver, END, interrupt, START, StateGraph } from '@langchain/langgraph';
import { scoreMatches, verifyEvidence } from './scoring.js';
import type { Chunk, Extraction, Judgement, Match, Requirement, ReviewDecision } from './types.js';

export const MAX_EXTRACT_ATTEMPTS = 3;

/** Everything with side effects is injected, so the graph can be tested without a model or database. */
export interface GraphDeps {
  /** Returns null when the model output fails validation. Connection errors throw. */
  extract(text: string): Promise<Extraction | null>;
  search(requirement: Requirement): Promise<Chunk[]>;
  judge(requirement: Requirement, chunks: Chunk[]): Promise<Judgement | null>;
  draft(input: { company: string; role: string; matches: Match[] }): Promise<string>;
  save(analysisId: string, decision: ReviewDecision, reply: string): Promise<void>;
}

const State = Annotation.Root({
  analysisId: Annotation<string>,
  sourceText: Annotation<string>,
  attempts: Annotation<number>,
  extraction: Annotation<Extraction | null>,
  retrieved: Annotation<Chunk[][]>,
  matches: Annotation<Match[]>,
  score: Annotation<number>,
  reply: Annotation<string>,
  decision: Annotation<ReviewDecision>,
});

export type GraphState = typeof State.State;

export function buildGraph(deps: GraphDeps, checkpointer: BaseCheckpointSaver) {
  return new StateGraph(State)
    .addNode('extract', async (s) => {
      // Manual entry supplies the extraction up front.
      if (s.extraction) return {};
      return { extraction: await deps.extract(s.sourceText), attempts: (s.attempts ?? 0) + 1 };
    })
    .addNode('retrieve', async (s) => {
      const retrieved: Chunk[][] = [];
      for (const r of s.extraction!.requirements) retrieved.push(await deps.search(r));
      return { retrieved };
    })
    .addNode('judge', async (s) => {
      const matches: Match[] = [];
      // One small call per requirement: small local models are more reliable this way.
      for (const [i, requirement] of s.extraction!.requirements.entries()) {
        const chunks = s.retrieved[i];
        const judgement = await deps.judge(requirement, chunks);
        matches.push(
          verifyEvidence(
            requirement,
            judgement ?? { verdict: 'missing', reason: 'Model gave no valid answer', chunkId: null, quote: '' },
            chunks,
          ),
        );
      }
      return { matches };
    })
    .addNode('rank', (s) => ({ score: scoreMatches(s.matches) }))
    .addNode('draft', async (s) => ({
      reply: await deps.draft({ company: s.extraction!.company, role: s.extraction!.role, matches: s.matches }),
    }))
    // No side effects here: LangGraph re-runs this node from the top on resume.
    .addNode('review', (s) => ({
      decision: interrupt<{ reply: string }, ReviewDecision>({ reply: s.reply }),
    }))
    .addNode('save', async (s) => {
      await deps.save(s.analysisId, s.decision, s.decision.reply?.trim() || s.reply);
      return {};
    })
    .addEdge(START, 'extract')
    .addConditionalEdges(
      'extract',
      (s) => {
        if (s.extraction) return s.extraction.isJobRelated ? 'retrieve' : END;
        return s.attempts < MAX_EXTRACT_ATTEMPTS ? 'extract' : END;
      },
      ['retrieve', 'extract', END],
    )
    .addEdge('retrieve', 'judge')
    .addEdge('judge', 'rank')
    .addEdge('rank', 'draft')
    .addEdge('draft', 'review')
    .addEdge('review', 'save')
    .addEdge('save', END)
    .compile({ checkpointer });
}
