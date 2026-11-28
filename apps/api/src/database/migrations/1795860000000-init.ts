import type { MigrationInterface, QueryRunner } from 'typeorm';

export class Init1795860000000 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query('CREATE EXTENSION IF NOT EXISTS vector');

    // 768 = nomic-embed-text dimensions. No ANN index: a resume is a few dozen rows,
    // so an exact scan is both faster and exact. Add HNSW only if this grows large.
    await q.query(`
      CREATE TABLE resume_chunks (
        id serial PRIMARY KEY,
        section text NOT NULL,
        text text NOT NULL,
        embedding vector(768) NOT NULL
      )`);

    await q.query(`
      CREATE TABLE applications (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        company text NOT NULL,
        role text NOT NULL,
        status text NOT NULL DEFAULT 'drafted',
        follow_up_at date,
        reply text NOT NULL,
        source_text text NOT NULL,
        source_hash text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )`);

    await q.query(`
      CREATE TABLE analyses (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        status text NOT NULL,
        step text,
        source_text text NOT NULL,
        source_hash text NOT NULL,
        result jsonb NOT NULL DEFAULT '{}',
        error text,
        application_id uuid REFERENCES applications(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query('CREATE INDEX analyses_source_hash_idx ON analyses (source_hash)');
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query('DROP TABLE analyses');
    await q.query('DROP TABLE applications');
    await q.query('DROP TABLE resume_chunks');
  }
}
