/** Kept small so one snippet is specific evidence and fits the embedding model's context. */
export const MAX_CHUNK_CHARS = 600;

const HEADINGS =
  /^(professional summary|summary|profile|objective|core skills|technical skills|skills|professional experience|work experience|experience|employment history|key projects|projects|education|certifications?|achievements|awards)\s*:?$/i;

const BULLET = /^[•▪◦‣*-]\s+/;

export interface ResumeSection {
  section: string;
  text: string;
}

/** Split on section headings, then pack whole lines (never mid-line where avoidable) into chunks. */
export function chunkResume(raw: string): ResumeSection[] {
  const chunks: ResumeSection[] = [];
  let section = 'Header';
  let buffer: string[] = [];
  let size = 0;

  const flush = () => {
    const text = buffer.join('\n').trim();
    if (text.length >= 20) chunks.push({ section, text });
    buffer = [];
    size = 0;
  };

  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.replace(/\s+/g, ' ').trim();
    if (!line) continue;
    if (HEADINGS.test(line)) {
      flush();
      section = line.replace(/\s*:$/, '');
      continue;
    }
    // Start a new chunk before a bullet once the current one is reasonably full.
    if (BULLET.test(line) && size > MAX_CHUNK_CHARS * 0.6) flush();
    for (let i = 0; i < line.length; i += MAX_CHUNK_CHARS) {
      const part = line.slice(i, i + MAX_CHUNK_CHARS);
      if (size + part.length > MAX_CHUNK_CHARS) flush();
      buffer.push(part);
      size += part.length + 1;
    }
  }
  flush();
  return chunks;
}
