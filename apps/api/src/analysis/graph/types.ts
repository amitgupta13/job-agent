import { z } from 'zod';

export const requirementSchema = z.object({
  text: z.string().trim().min(2).max(300).describe('One skill, experience or qualification'),
  mustHave: z.boolean().describe('false only if described as optional, preferred or a plus'),
});

export const extractionSchema = z
  .object({
    isJobRelated: z.boolean().describe('true only for a job post or a recruiter message about a role'),
    company: z.string().trim().max(200).describe('Hiring company, or "Unknown" if not stated'),
    role: z.string().trim().max(200).describe('Job title, or "Unknown" if not stated'),
    requirements: z.array(requirementSchema).max(20),
  })
  .refine((x) => !x.isJobRelated || x.requirements.length > 0, {
    message: 'A job-related text needs at least one requirement',
  });

export const judgementSchema = z.object({
  reason: z.string().describe('One short sentence'),
  verdict: z.enum(['met', 'partial', 'missing']),
  chunkId: z.number().int().nullable().describe('ID of the resume snippet that proves it, or null'),
  quote: z.string().describe('Exact words copied from that snippet, or an empty string'),
});

export type Requirement = z.infer<typeof requirementSchema>;
export type Extraction = z.infer<typeof extractionSchema>;
export type Judgement = z.infer<typeof judgementSchema>;

export interface Chunk {
  id: number;
  section: string;
  text: string;
}

export interface Match {
  requirement: Requirement;
  verdict: Judgement['verdict'];
  reason: string;
  evidence: { chunkId: number; section: string; quote: string } | null;
  /** True when the model claimed support that code could not verify. */
  rejectedClaim: boolean;
}

export interface ReviewDecision {
  action: 'approve' | 'reject';
  reply?: string;
  followUpDays?: number;
}

/** What the UI shows; filled in step by step as the graph runs. */
export interface AnalysisResult {
  company?: string;
  role?: string;
  matches?: Match[];
  score?: number;
  reply?: string;
}
