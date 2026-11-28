import { useState } from 'react';
import { api } from '../api';

/** Fallback when the model could not produce valid output after retries. */
export function ManualForm({ sourceText }: { sourceText: string }) {
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [lines, setLines] = useState('');
  const [error, setError] = useState('');

  const requirements = lines
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.replace(/^\?/, '').trim().length >= 2)
    .map((l) => ({ text: l.replace(/^\?/, '').trim(), mustHave: !l.startsWith('?') }));

  async function submit() {
    setError('');
    try {
      const { id } = await api<{ id: string }>('/analyses', 'POST', {
        text: sourceText,
        manual: { company, role, requirements },
      });
      window.location.hash = `#/analysis/${id}`;
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      <p className="warning">The model could not read this text reliably. Enter the details yourself.</p>
      <label>
        Company
        <input value={company} onChange={(e) => setCompany(e.target.value)} />
      </label>
      <label>
        Role
        <input value={role} onChange={(e) => setRole(e.target.value)} />
      </label>
      <label>
        Requirements, one per line (start with ? if optional)
        <textarea rows={6} value={lines} onChange={(e) => setLines(e.target.value)} />
      </label>
      <button disabled={!company.trim() || !role.trim() || !requirements.length} onClick={submit}>
        Analyse
      </button>
      {error && <p className="error">{error}</p>}
    </>
  );
}
