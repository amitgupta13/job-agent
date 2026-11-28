import { describe, expect, it } from 'vitest';
import { scoreMatches, verifyEvidence } from './scoring.js';
import type { Judgement, Match } from './types.js';

const requirement = { text: 'Node.js', mustHave: true };
const chunks = [{ id: 7, section: 'Skills', text: 'Backend: Node.js, NestJS, C++' }];
const claim = (over: Partial<Judgement> = {}): Judgement => ({
  verdict: 'met',
  reason: 'listed',
  chunkId: 7,
  quote: 'node.js,  nestjs',
  ...over,
});

describe('verifyEvidence', () => {
  it('accepts a quote found in the cited snippet, ignoring case and spacing', () => {
    expect(verifyEvidence(requirement, claim(), chunks)).toMatchObject({ verdict: 'met', rejectedClaim: false });
  });

  it.each([
    ['unknown snippet id', claim({ chunkId: 99 })],
    ['invented quote', claim({ quote: 'Kubernetes' })],
    ['empty quote', claim({ quote: '' })],
    ['partial word', claim({ quote: 'Nest' })],
  ])('rejects a claim with an %s', (_, judgement) => {
    expect(verifyEvidence(requirement, judgement, chunks)).toMatchObject({
      verdict: 'missing',
      evidence: null,
      rejectedClaim: true,
    });
  });
});

describe('scoreMatches', () => {
  const match = (verdict: Match['verdict'], mustHave: boolean): Match => ({
    requirement: { text: 'x', mustHave },
    verdict,
    reason: '',
    evidence: null,
    rejectedClaim: false,
  });

  it('weights must-haves double and partial as half', () => {
    expect(scoreMatches([match('met', true), match('missing', false)])).toBe(67);
    expect(scoreMatches([match('partial', true)])).toBe(50);
    expect(scoreMatches([])).toBe(0);
  });
});
