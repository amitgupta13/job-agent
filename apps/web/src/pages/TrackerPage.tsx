import { useEffect, useState } from 'react';
import { api, type Application, APPLICATION_STATUSES } from '../api';

export function TrackerPage() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [dueOnly, setDueOnly] = useState(false);
  const [error, setError] = useState('');

  const load = () => api<Application[]>('/applications').then(setApplications, (e: Error) => setError(e.message));
  useEffect(() => void load(), []);

  async function update(id: string, changes: Partial<Pick<Application, 'status' | 'followUpAt'>>) {
    setError('');
    try {
      await api(`/applications/${id}`, 'PATCH', changes);
    } catch (e) {
      setError((e as Error).message);
    }
    await load();
  }

  const dueCount = applications.filter((a) => a.due).length;
  const shown = dueOnly ? applications.filter((a) => a.due) : applications;

  return (
    <section>
      <label className="inline">
        <input type="checkbox" checked={dueOnly} onChange={(e) => setDueOnly(e.target.checked)} />
        Follow-up due only ({dueCount})
      </label>
      {error && <p className="error">{error}</p>}
      {shown.length === 0 ? (
        <p>{dueOnly ? 'Nothing is due.' : 'No applications yet. Approve an analysis to add one.'}</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Role</th>
              <th>Status</th>
              <th>Follow up on</th>
              <th>Reply</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((a) => (
              <tr key={a.id} className={a.due ? 'due' : undefined}>
                <td>
                  <strong>{a.role}</strong>
                  <br />
                  {a.company}
                </td>
                <td>
                  <select
                    aria-label={`Status of ${a.role} at ${a.company}`}
                    value={a.status}
                    onChange={(e) => update(a.id, { status: e.target.value as Application['status'] })}
                  >
                    {APPLICATION_STATUSES.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </td>
                <td>
                  <input
                    type="date"
                    aria-label={`Follow-up date for ${a.role} at ${a.company}`}
                    value={a.followUpAt ?? ''}
                    onChange={(e) => update(a.id, { followUpAt: e.target.value || null })}
                  />
                  {a.due && <strong className="due-label"> Due</strong>}
                </td>
                <td>
                  <details>
                    <summary>Show</summary>
                    <pre>{a.reply}</pre>
                  </details>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
