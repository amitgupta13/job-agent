import { useCallback, useEffect, useState } from 'react';
import { type Analysis, api } from '../api';
import { ManualForm } from './ManualForm';

// Label shown while the step after the one just finished is running.
const PROGRESS: Record<string, string> = {
  extract: 'Searching your resume…',
  retrieve: 'Checking each requirement…',
  judge: 'Scoring…',
  rank: 'Drafting a reply…',
  draft: 'Preparing review…',
};

export function AnalysisPage({ id }: { id: string }) {
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [reply, setReply] = useState<string | null>(null);
  const [followUpDays, setFollowUpDays] = useState(7);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(
    () => api<Analysis>(`/analyses/${id}`).then(setAnalysis, (e: Error) => setError(e.message)),
    [id],
  );
  useEffect(() => void load(), [load]);

  const working = analysis?.status === 'running' || analysis?.status === 'saving';
  useEffect(() => {
    if (!working) return;
    const timer = setInterval(load, 1500);
    return () => clearInterval(timer);
  }, [working, load]);

  async function act(path: string, body?: unknown) {
    setBusy(true);
    setError('');
    try {
      await api(`/analyses/${id}/${path}`, 'POST', body);
    } catch (e) {
      setError((e as Error).message);
    }
    await load();
    setBusy(false);
  }

  if (!analysis) return <p className={error ? 'error' : undefined}>{error || 'Loading…'}</p>;
  const { status, result, duplicate } = analysis;
  const draft = reply ?? result.reply ?? '';

  return (
    <section>
      {result.role && (
        <h2>
          {result.role} at {result.company}
          {result.score !== undefined && <span className="score">{result.score}% fit</span>}
        </h2>
      )}
      {duplicate && (
        <p className="warning">
          Already in your tracker: {duplicate.role} at {duplicate.company} ({duplicate.status}).
        </p>
      )}
      {working && <p aria-live="polite">{PROGRESS[analysis.step ?? ''] ?? 'Reading the job text…'}</p>}
      {status === 'not_job' && <p>This does not look like a job post or recruiter message.</p>}
      {status === 'needs_manual' && <ManualForm sourceText={analysis.sourceText} />}
      {status === 'failed' && (
        <p className="error">
          {analysis.error} <button disabled={busy} onClick={() => act('retry')}>Retry</button>
        </p>
      )}
      {error && <p className="error">{error}</p>}

      {result.matches && (
        <table>
          <thead>
            <tr>
              <th>Requirement</th>
              <th>Verdict</th>
              <th>Evidence from your resume</th>
            </tr>
          </thead>
          <tbody>
            {result.matches.map((m, i) => (
              <tr key={i}>
                <td>
                  {m.requirement.text}
                  {!m.requirement.mustHave && <small> (nice to have)</small>}
                </td>
                <td>
                  <span className={`verdict ${m.verdict}`}>{m.verdict}</span>
                </td>
                <td>
                  {m.evidence ? (
                    <>
                      “{m.evidence.quote}” <small>#{m.evidence.chunkId} {m.evidence.section}</small>
                    </>
                  ) : m.rejectedClaim ? (
                    <small>The model claimed a match, but its quote was not in your resume.</small>
                  ) : (
                    <small>{m.reason}</small>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {status === 'awaiting_review' && (
        <>
          <label>
            Draft reply (check every claim before using it)
            <textarea rows={10} value={draft} onChange={(e) => setReply(e.target.value)} />
          </label>
          <label>
            Follow up in (days)
            <input
              type="number"
              min={0}
              max={365}
              value={followUpDays}
              onChange={(e) => setFollowUpDays(Number(e.target.value))}
            />
          </label>
          <button disabled={busy || !draft.trim()} onClick={() => act('review', { action: 'approve', reply: draft, followUpDays })}>
            Approve and track
          </button>{' '}
          <button className="secondary" disabled={busy} onClick={() => act('review', { action: 'reject' })}>
            Reject
          </button>
        </>
      )}
      {status === 'approved' && (
        <>
          <p>
            Saved to your <a href="#/tracker">tracker</a>. Nothing is sent automatically.
          </p>
          <pre>{result.reply}</pre>
          <button onClick={() => navigator.clipboard.writeText(result.reply ?? '')}>Copy reply</button>
        </>
      )}
      {status === 'rejected' && <p>Rejected. Nothing was saved to the tracker.</p>}
    </section>
  );
}
