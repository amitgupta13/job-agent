import { useState } from 'react';
import { api, ApiError } from '../api';

export function NewPage() {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  async function start(force = false) {
    setBusy(true);
    setError(null);
    try {
      const { id } = await api<{ id: string }>('/analyses', 'POST', { text, force });
      window.location.hash = `#/analysis/${id}`;
    } catch (e) {
      setError(e as ApiError);
      setBusy(false);
    }
  }

  return (
    <section>
      <label>
        Paste a job post or recruiter message
        <textarea rows={14} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <button disabled={busy || text.trim().length < 30} onClick={() => start()}>
        Analyse fit
      </button>
      {error && (
        <p className="error">
          {error.message}
          {error.existingId && (
            <>
              {' '}
              <a href={`#/analysis/${error.existingId}`}>Open it</a>{' '}
              <button onClick={() => start(true)}>Analyse again anyway</button>
            </>
          )}
        </p>
      )}
    </section>
  );
}
