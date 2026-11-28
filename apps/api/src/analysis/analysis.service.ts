import { Command } from '@langchain/langgraph';
import { PostgresSaver } from '@langchain/langgraph-checkpoint-postgres';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import pg from 'pg';
import { DataSource } from 'typeorm';
import { roleKey, sourceHash } from '../applications/duplicate.js';
import { config } from '../config.js';
import { Analysis, type AnalysisStatus, Application } from '../database/entities.js';
import { LlmService } from '../llm/llm.service.js';
import { ResumeService } from '../resume/resume.service.js';
import { buildGraph, type GraphState } from './graph/graph.js';
import type { AnalysisResult, Extraction, ReviewDecision } from './graph/types.js';

const DEFAULT_FOLLOW_UP_DAYS = 7;

@Injectable()
export class AnalysisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AnalysisService.name);
  private readonly pool = new pg.Pool({
    host: config.DB_HOST,
    port: config.DB_PORT,
    user: config.DB_USER,
    password: config.DB_PASSWORD,
    database: config.DB_NAME,
  });
  private readonly checkpointer = new PostgresSaver(this.pool);
  private graph: ReturnType<typeof buildGraph>;

  constructor(
    private readonly db: DataSource,
    private readonly llm: LlmService,
    private readonly resume: ResumeService,
  ) {}

  async onModuleInit(): Promise<void> {
    // LangGraph owns its checkpoint tables; setup() is idempotent.
    await this.checkpointer.setup();
    this.graph = buildGraph(
      {
        extract: (text) => this.llm.extract(text),
        search: (r) => this.resume.search(r.text),
        judge: (r, chunks) => this.llm.judge(r, chunks),
        draft: (input) => this.llm.draft(input),
        save: (id, decision, reply) => this.save(id, decision, reply),
      },
      this.checkpointer,
    );
    // Runs cut off by a restart become retryable from their last checkpoint.
    for (const status of ['running', 'saving'] as const) {
      await this.repo.update({ status }, { status: 'failed', error: 'Interrupted by a restart. Press retry.' });
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }

  private get repo() {
    return this.db.getRepository(Analysis);
  }

  async start(text: string, options: { force?: boolean; manual?: Extraction }): Promise<{ id: string }> {
    if ((await this.resume.count()) === 0) throw new BadRequestException('Upload your resume first');
    const hash = sourceHash(text);
    if (!options.force && !options.manual) {
      const previous = await this.repo.findOne({
        where: [
          { sourceHash: hash, status: 'running' },
          { sourceHash: hash, status: 'awaiting_review' },
          { sourceHash: hash, status: 'approved' },
        ],
        order: { createdAt: 'DESC' },
      });
      if (previous) {
        throw new ConflictException({ message: 'You already analysed this text', existingId: previous.id });
      }
    }
    const { id } = await this.repo.save({ status: 'running', sourceText: text, sourceHash: hash, result: {} });
    // Not awaited: local inference takes a while, so the UI polls for progress.
    void this.run(id, { analysisId: id, sourceText: text, extraction: options.manual ?? null, attempts: 0 });
    return { id };
  }

  async get(id: string) {
    const analysis = await this.repo.findOneBy({ id });
    if (!analysis) throw new NotFoundException('Analysis not found');
    return { ...analysis, duplicate: await this.findSimilar(analysis) };
  }

  async review(id: string, decision: ReviewDecision): Promise<void> {
    await this.claim(id, 'awaiting_review', 'saving');
    await this.run(id, new Command({ resume: decision }));
    const after = await this.repo.findOneByOrFail({ id });
    if (after.status === 'failed') throw new BadRequestException(after.error);
  }

  async retry(id: string): Promise<void> {
    await this.claim(id, 'failed', 'running');
    const { sourceText } = await this.repo.findOneByOrFail({ id });
    const snapshot = await this.graph.getState(this.threadConfig(id));
    // null input resumes from the checkpoint; without one, start over.
    const started = Object.keys(snapshot.values ?? {}).length > 0;
    void this.run(id, started ? null : { analysisId: id, sourceText, extraction: null, attempts: 0 });
  }

  /** Atomic status change, so double clicks cannot run the same graph twice. */
  private async claim(id: string, from: AnalysisStatus, to: AnalysisStatus): Promise<void> {
    const { affected } = await this.repo.update({ id, status: from }, { status: to, error: null });
    if (!affected) throw new ConflictException(`Analysis is not in the "${from}" state`);
  }

  private threadConfig(id: string) {
    return { configurable: { thread_id: id } };
  }

  private async run(id: string, input: Partial<GraphState> | Command | null): Promise<void> {
    const threadConfig = this.threadConfig(id);
    try {
      const stream = await this.graph.stream(input as never, { ...threadConfig, streamMode: 'updates' });
      for await (const update of stream) {
        const step = Object.keys(update)[0];
        if (step.startsWith('__')) continue;
        const { values } = await this.graph.getState(threadConfig);
        await this.repo.update({ id }, { step, result: toResult(values as GraphState) });
      }
      const snapshot = await this.graph.getState(threadConfig);
      const values = snapshot.values as GraphState;
      await this.repo.update({ id }, { status: finalStatus(snapshot.next, values), result: toResult(values) });
    } catch (error) {
      const message = describe(error);
      this.logger.error(`Analysis ${id} failed: ${message}`);
      await this.repo.update({ id }, { status: 'failed', error: message });
    }
  }

  /** Idempotent: a retried save node must not create a second application. */
  private async save(id: string, decision: ReviewDecision, reply: string): Promise<void> {
    if (decision.action !== 'approve') return;
    await this.db.transaction(async (tx) => {
      const analysis = await tx.findOne(Analysis, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!analysis || analysis.applicationId) return;
      const [{ date }] = await tx.query('SELECT (current_date + $1::int)::text AS date', [
        decision.followUpDays ?? DEFAULT_FOLLOW_UP_DAYS,
      ]);
      const application = await tx.save(Application, {
        company: analysis.result.company ?? 'Unknown',
        role: analysis.result.role ?? 'Unknown',
        status: 'drafted',
        followUpAt: date,
        reply,
        sourceText: analysis.sourceText,
        sourceHash: analysis.sourceHash,
      });
      await tx.update(Analysis, { id }, { applicationId: application.id, result: { ...analysis.result, reply } });
    });
  }

  private async findSimilar(analysis: Analysis) {
    const { company = '', role = '' } = analysis.result;
    const key = roleKey(company, role);
    const applications = await this.db.getRepository(Application).find();
    const match = applications.find(
      (a) =>
        a.id !== analysis.applicationId &&
        (a.sourceHash === analysis.sourceHash || (key !== null && roleKey(a.company, a.role) === key)),
    );
    return match ? { company: match.company, role: match.role, status: match.status } : null;
  }
}

function toResult(s: GraphState): AnalysisResult {
  return {
    company: s.extraction?.company,
    role: s.extraction?.role,
    matches: s.matches,
    score: s.score,
    reply: s.decision?.reply?.trim() || s.reply,
  };
}

function finalStatus(next: string[], s: GraphState): AnalysisStatus {
  if (next.includes('review')) return 'awaiting_review';
  if (s.decision) return s.decision.action === 'approve' ? 'approved' : 'rejected';
  if (!s.extraction) return 'needs_manual';
  if (!s.extraction.isJobRelated) return 'not_job';
  return 'failed';
}

function describe(error: unknown): string {
  const e = error as Error & { cause?: { code?: string } };
  if (e.cause?.code === 'ECONNREFUSED' || /fetch failed/i.test(e.message)) {
    return `Cannot reach Ollama at ${config.OLLAMA_BASE_URL}. Start it, then press retry.`;
  }
  if (e.name === 'TimeoutError' || e.name === 'AbortError') return 'The model took too long. Press retry.';
  return e.message;
}
