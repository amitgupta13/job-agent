// End-to-end check against a running API and real model, using only fictional data.
// WARNING: replaces the stored resume with samples/resume.txt.
import { readFile } from 'node:fs/promises';

const API = process.env.API_URL ?? 'http://localhost:3000/api';
const sample = (name) => readFile(new URL(`../samples/${name}`, import.meta.url), 'utf8');

async function call(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: body ? { 'content-type': 'application/json' } : {},
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

async function analyse(name) {
  const started = Date.now();
  const { status, body } = await call('POST', '/analyses', { text: await sample(name), force: true });
  if (status !== 202) throw new Error(`start failed: ${status} ${JSON.stringify(body)}`);
  for (;;) {
    await new Promise((r) => setTimeout(r, 1000));
    const { body: a } = await call('GET', `/analyses/${body.id}`);
    if (a.status !== 'running') {
      console.log(`\n=== ${name}: ${a.status} in ${((Date.now() - started) / 1000).toFixed(1)}s`);
      if (a.error) console.log('error:', a.error);
      if (a.result.matches) {
        console.log(`${a.result.company} / ${a.result.role}, score ${a.result.score}`);
        for (const m of a.result.matches) {
          console.log(
            `  [${m.verdict}${m.rejectedClaim ? ', claim rejected' : ''}] ${m.requirement.text}` +
              `${m.requirement.mustHave ? '' : ' (nice)'} -> ${m.evidence?.quote ?? '-'}`,
          );
        }
        console.log(`reply:\n${a.result.reply}`);
      }
      return a;
    }
  }
}

console.log('resume:', await call('POST', '/resume/text', { text: await sample('resume.txt') }));
const first = await analyse('job-backend.txt');
if (first.status === 'awaiting_review') {
  const review = await call('POST', `/analyses/${first.id}/review`, { action: 'approve', followUpDays: 0 });
  console.log('approve:', review.status);
  console.log('approve again (expect 409):', (await call('POST', `/analyses/${first.id}/review`, { action: 'approve' })).status);
  console.log('same text again (expect 409):', (await call('POST', '/analyses', { text: await sample('job-backend.txt') })).status);
  console.log('tracker:', (await call('GET', '/applications')).body.map(({ reply, ...a }) => a));
}
await analyse('job-with-injection.txt');
await analyse('not-a-job.txt');
