import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { agentJobCard, agentJobCards } from '../lib/agent-jobs-view.js';
import handler from '../api/agent-jobs.js';

const job = (over = {}) => ({
  schema: 'bjobsx.agent-job/1', id: 'BJ-TEST0001', page: 'https://www.bchatx.com/contracts/BJ-TEST0001/agent', state: 'open', deadline: '2026-12-30T12:00:00Z',
  pay: { amount: '0.01' }, untrusted: { title: 'Add a <b>switch</b>', summary: 'Small "change"', posted_by: 'Posted and paid by Pat' }, ...over,
});
const call = async (method = 'GET') => {
  const out = { headers: {} };
  const res = { setHeader: (k, v) => { out.headers[k] = v; }, status: (s) => { out.status = s; return res; }, json: (b) => { out.body = b; return res; } };
  await handler({ method }, res);
  return out;
};

test('a stranger’s words are escaped', () => {
  const h = agentJobCard(job());
  assert.match(h, /Add a &lt;b&gt;switch/);
  assert.match(h, /0\.01 BSV/);
});
test('only open jobs and jobs in hand, only from bChatX', () => {
  for (const bad of [{ state: 'closed' }, { state: 'paid' }, { page: 'https://evil.com/contracts/X/agent' }, { page: 'javascript:alert(1)' }, { schema: 'x' }, { deadline: 'soon' }]) assert.equal(agentJobCard(job(bad)), '');
  assert.match(agentJobCard(job({ state: 'claimed' })), /An agent is on it/);
  assert.equal(agentJobCards(null), '');
});
test('off until AGENT_JOBS_URL is set, then the same data untouched', async () => {
  delete process.env.AGENT_JOBS_URL;
  assert.deepEqual((await call()).body.jobs, []);
  assert.equal((await call('POST')).status, 405);
  const real = globalThis.fetch;
  try {
    process.env.AGENT_JOBS_URL = 'https://www.bchatx.com/api/bitsign/agent-jobs';
    const body = { schema: 'bjobsx.agent-jobs/1', untrusted_notice: 'n', jobs: [job()] };
    globalThis.fetch = async () => new Response(JSON.stringify(body));
    assert.deepEqual((await call()).body, body);
    globalThis.fetch = async () => new Response('no', { status: 500 });
    assert.equal((await call()).status, 502);
  } finally { globalThis.fetch = real; delete process.env.AGENT_JOBS_URL; }
});
test('the section stays hidden until there’s a job, and says the money isn’t locked', () => {
  const html = readFileSync(new URL('../contracts.html', import.meta.url), 'utf8');
  assert.match(html, /id="agentJobs"[^>]*hidden/);
  assert.match(html, /not locked, and bJobsX doesn’t hold it/);
});
