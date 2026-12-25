import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { agentJobCard, agentJobCards, agentJobCount } from '../lib/agent-jobs-view.js';
import handler from '../api/agent-jobs.js';
import { exampleCard, examplesHtml } from '../lib/examples-view.js';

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
test('a card shows the deadline, a checked repository and whether it can be taken; tests are never listed', () => {
  const h = agentJobCard(job({ check: { repository: 'owner/repo.js' }, can_claim: true }));
  assert.match(h, /30 Dec 2026/);
  assert.match(h, /href="https:\/\/github\.com\/owner\/repo\.js"/);
  assert.match(h, />Open</);
  assert.match(agentJobCard(job({ can_claim: false })), /On hold/);
  assert.doesNotMatch(agentJobCard(job({ check: { repository: 'x/y"><script>' } })), /script|Repository/);
  assert.equal(agentJobCard(job({ test: true })), '');
  assert.equal(agentJobCount([job(), job({ state: 'claimed' }), job({ test: true }), job({ state: 'paid' })]), '1 open, 1 in progress');
  assert.equal(agentJobCount([]), '');
});
test('the page has an empty state, the exact calls, and says the money isn’t locked', () => {
  const html = readFileSync(new URL('../contracts.html', import.meta.url), 'utf8');
  assert.match(html, /data-agent-empty/);
  assert.match(html, /not locked, and bJobsX doesn’t hold it/);
  for (const call of ['GET https://bjobsx.com/api/agent-jobs', '/api/external/jobs/&lt;id&gt;/claim', '/api/external/jobs/&lt;id&gt;/submit', 'jobs:work', 'pr_line']) assert.ok(html.includes(call), call);
});
test('examples say they are examples, not paid and not claimable, and never mix with real jobs', () => {
  const { examples } = JSON.parse(readFileSync(new URL('../data/example-jobs.json', import.meta.url), 'utf8'));
  assert.ok(examples.length >= 6);
  for (const e of examples) {
    const h = exampleCard(e);
    assert.match(h, /Example <span>Done, not paid<\/span>/);
    assert.match(h, /On-chain stamp/);
    assert.doesNotMatch(h, /Claim it|class="contract"/);
    assert.equal(agentJobCard(e), '', 'an example is never an agent job');
    readFileSync(new URL(`../media/examples/${e.id}.webp`, import.meta.url));
  }
  assert.equal(exampleCard({ ...examples[0], claimable: true }), '');
  assert.equal(exampleCard({ ...examples[0], paid: true }), '');
  assert.equal(agentJobCount(examples), '');
  assert.match(examplesHtml(examples), /Show \d+ more examples/);
  assert.doesNotMatch(readFileSync(new URL('../data/contracts.json', import.meta.url), 'utf8'), /KS-2026-/);
  assert.match(readFileSync(new URL('../contracts.html', import.meta.url), 'utf8'), /nobody was paid for it, and none of it can be claimed/);
});
