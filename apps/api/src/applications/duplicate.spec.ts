import { describe, expect, it } from 'vitest';
import { roleKey, sourceHash } from './duplicate.js';

describe('duplicate detection', () => {
  it('ignores case, spacing and punctuation in pasted text', () => {
    expect(sourceHash('Hiring: Node.js  Engineer!\n')).toBe(sourceHash('hiring node js engineer'));
    expect(sourceHash('C++ engineer')).not.toBe(sourceHash('C engineer'));
  });

  it('matches the same company written with a legal suffix', () => {
    expect(roleKey('Acme Pvt. Ltd.', 'Backend Engineer')).toBe(roleKey('ACME', 'backend engineer'));
  });

  it('never matches unknown values', () => {
    expect(roleKey('Unknown', 'Backend Engineer')).toBeNull();
  });
});
