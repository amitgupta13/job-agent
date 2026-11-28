import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import type { AnalysisResult } from '../analysis/graph/types.js';

export const ANALYSIS_STATUSES = [
  'running',
  'awaiting_review',
  'saving',
  'approved',
  'rejected',
  'not_job',
  'needs_manual',
  'failed',
] as const;
export type AnalysisStatus = (typeof ANALYSIS_STATUSES)[number];

export const APPLICATION_STATUSES = ['drafted', 'applied', 'interviewing', 'offer', 'closed'] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

@Entity('applications')
export class Application {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text' })
  company: string;

  @Column({ type: 'text' })
  role: string;

  @Column({ type: 'text', default: 'drafted' })
  status: ApplicationStatus;

  /** Calendar date (YYYY-MM-DD) to follow up on. */
  @Column({ name: 'follow_up_at', type: 'date', nullable: true })
  followUpAt: string | null;

  @Column({ type: 'text' })
  reply: string;

  @Column({ name: 'source_text', type: 'text' })
  sourceText: string;

  @Column({ name: 'source_hash', type: 'text' })
  sourceHash: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

@Entity('analyses')
export class Analysis {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text' })
  status: AnalysisStatus;

  @Column({ type: 'text', nullable: true })
  step: string | null;

  @Column({ name: 'source_text', type: 'text' })
  sourceText: string;

  @Column({ name: 'source_hash', type: 'text' })
  sourceHash: string;

  @Column({ type: 'jsonb', default: {} })
  result: AnalysisResult;

  @Column({ type: 'text', nullable: true })
  error: string | null;

  @Column({ name: 'application_id', type: 'uuid', nullable: true })
  applicationId: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
