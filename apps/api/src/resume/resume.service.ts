import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { extractText, getDocumentProxy } from 'unpdf';
import type { Chunk } from '../analysis/graph/types.js';
import { LlmService } from '../llm/llm.service.js';
import { chunkResume } from './chunk.js';

const MIN_TEXT_CHARS = 200;
const TOP_K = 4;

// TypeORM has no vector column type, so this table is accessed with parameterised SQL.
const toVector = (v: number[]) => JSON.stringify(v);

@Injectable()
export class ResumeService {
  constructor(
    private readonly db: DataSource,
    private readonly llm: LlmService,
  ) {}

  async textFromPdf(file: Buffer): Promise<string> {
    try {
      const pdf = await getDocumentProxy(new Uint8Array(file));
      const { text } = await extractText(pdf, { mergePages: false });
      return text.join('\n');
    } catch {
      throw new UnprocessableEntityException('Could not read this PDF. Is it damaged or password protected?');
    }
  }

  /** Replaces the stored resume. Embeddings are computed first so a failure keeps the old one. */
  async ingest(text: string): Promise<{ chunks: number }> {
    if (text.trim().length < MIN_TEXT_CHARS) {
      throw new UnprocessableEntityException(
        'Almost no text found. A scanned PDF needs OCR, which this app does not do; paste the text instead.',
      );
    }
    const chunks = chunkResume(text);
    const vectors = await this.llm.embedDocuments(chunks.map((c) => `${c.section}: ${c.text}`));
    await this.db.transaction(async (tx) => {
      await tx.query('DELETE FROM resume_chunks');
      for (const [i, c] of chunks.entries()) {
        await tx.query('INSERT INTO resume_chunks (section, text, embedding) VALUES ($1, $2, $3::vector)', [
          c.section,
          c.text,
          toVector(vectors[i]),
        ]);
      }
    });
    return { chunks: chunks.length };
  }

  list(): Promise<Chunk[]> {
    return this.db.query('SELECT id, section, text FROM resume_chunks ORDER BY id');
  }

  async count(): Promise<number> {
    const [row] = await this.db.query('SELECT count(*)::int AS n FROM resume_chunks');
    return row.n;
  }

  async search(query: string): Promise<Chunk[]> {
    const vector = await this.llm.embedQuery(query);
    return this.db.query(
      'SELECT id, section, text FROM resume_chunks ORDER BY embedding <=> $1::vector LIMIT $2',
      [toVector(vector), TOP_K],
    );
  }
}
