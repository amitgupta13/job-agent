import type { Chunk, Judgement, Match, Requirement } from './types.js';

const VERDICT_VALUE = { met: 1, partial: 0.5, missing: 0 } as const;

/** Fit score 0-100. Deliberately plain code: the same matches always give the same score. */
export function scoreMatches(matches: Match[]): number {
  let earned = 0;
  let possible = 0;
  for (const m of matches) {
    const weight = m.requirement.mustHave ? 2 : 1;
    earned += weight * VERDICT_VALUE[m.verdict];
    possible += weight;
  }
  return possible === 0 ? 0 : Math.round((earned / possible) * 100);
}

const normalise = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#]+/gu, ' ')
    .trim();

/**
 * Accept "met" or "partial" only if the cited snippet was actually retrieved and
 * contains the quoted words. This proves the evidence exists, not that it is sufficient.
 */
export function verifyEvidence(requirement: Requirement, judgement: Judgement, retrieved: Chunk[]): Match {
  const base = { requirement, reason: judgement.reason };
  if (judgement.verdict === 'missing') {
    return { ...base, verdict: 'missing', evidence: null, rejectedClaim: false };
  }
  const chunk = retrieved.find((c) => c.id === judgement.chunkId);
  const quote = normalise(judgement.quote);
  if (!chunk || quote.length < 2 || !` ${normalise(chunk.text)} `.includes(` ${quote} `)) {
    return { ...base, verdict: 'missing', evidence: null, rejectedClaim: true };
  }
  return {
    ...base,
    verdict: judgement.verdict,
    evidence: { chunkId: chunk.id, section: chunk.section, quote: judgement.quote.trim() },
    rejectedClaim: false,
  };
}
