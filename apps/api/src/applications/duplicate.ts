import { createHash } from 'node:crypto';

const normalise = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#]+/gu, ' ')
    .trim();

/** The same post pasted with different spacing, case or punctuation gets the same hash. */
export function sourceHash(text: string): string {
  return createHash('sha256').update(normalise(text)).digest('hex');
}

const LEGAL_SUFFIX = /\b(private|pvt|limited|ltd|inc|llc|llp|corp|corporation)\b/g;

/** Key for "same company and role"; null when either is unknown, to avoid false warnings. */
export function roleKey(company: string, role: string): string | null {
  const c = normalise(company).replace(LEGAL_SUFFIX, '').replace(/\s+/g, ' ').trim();
  const r = normalise(role);
  if (!c || !r || c === 'unknown' || r === 'unknown') return null;
  return `${c}|${r}`;
}
