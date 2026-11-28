import { useEffect, useState } from 'react';
import { api, type Chunk } from '../api';

export function ResumePage() {
  const [chunks, setChunks] = useState<Chunk[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = () => api<Chunk[]>('/resume').then(setChunks, (e: Error) => setError(e.message));
  useEffect(() => void load(), []);

  async function upload(path: string, body: unknown) {
    setBusy(true);
    setError('');
    try {
      await api(path, 'POST', body);
      setText('');
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <p>Your resume is processed and stored on this computer only. Uploading again replaces it.</p>
      <label>
        Upload PDF
        <input
          type="file"
          accept="application/pdf"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const form = new FormData();
            form.append('file', file);
            void upload('/resume/pdf', form);
            e.target.value = '';
          }}
        />
      </label>
      <label>
        Or paste the text
        <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <button disabled={busy || !text.trim()} onClick={() => upload('/resume/text', { text })}>
        {busy ? 'Processing…' : 'Save text'}
      </button>
      {error && <p className="error">{error}</p>}
      <h2>Stored snippets ({chunks.length})</h2>
      {chunks.map((c) => (
        <article key={c.id}>
          <strong>
            #{c.id} {c.section}
          </strong>
          <pre>{c.text}</pre>
        </article>
      ))}
    </section>
  );
}
