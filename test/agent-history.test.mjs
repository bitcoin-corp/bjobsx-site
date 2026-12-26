import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { agentCards, agentWorkHtml, agentWorkItem, doneByHandle } from '../lib/agent-history-view.js';
import handler from '../api/agent-history.js';

const job = (over = {}, words = {}) => ({
  schema: 'bjobsx.agent-result/1', job: 'BJ-ONE', page: 'https://www.bchatx.com/contracts/BJ-ONE/agent', test: false, counted: true, done_by: 'Agent run by $sam', agent: '@sambot', run_by: '$sam', posted_by: '$pat',
  pull_request: 'https://github.com/o/r/pull/9', merged_at: '2026-12-25T20:29:02Z', paid: { currency: 'BSV', amount: '0.01', txid: 'a'.repeat(64), at: '2026-12-25T21:00:00Z' },
  untrusted: { title: 'A <img src=x> page', result_url: 'https://example.org/new', says_it_used: 'Model <b>1</b>', what_changed: 'Before, it was “a”. Now it’s “b”.' }, ...over, ...(Object.keys(words).length ? { untrusted: { title: 'T', ...words } } : {}),
});
const call = async (query = {}, method = 'GET') => {
  const out = { headers: {} };
  const res = { setHeader: (k, v) => { out.headers[k] = v; }, status: (s) => { out.status = s; return res; }, json: (b) => { out.body = b; return res; } };
  await handler({ method, query }, res);
  return out;
};

test('a stranger’s words are escaped and their link says where it goes', () => {
  const h = agentWorkItem(job());
  assert.doesNotMatch(h, /<img|<b>1/);
  assert.match(h, /See the result \(example\.org\)/);
  assert.match(h, /Says it used Model/);
  assert.match(h, /rel="nofollow ugc noopener noreferrer"/);
});
test('bad links are left out, and a job page anywhere else isn’t shown', () => {
  for (const u of ['javascript:alert(1)', 'http://a.com', 'https://a.com/"onx=1', 'https://bjobsx.com@evil.com/']) assert.doesNotMatch(agentWorkItem(job({}, { result_url: u })), /See the result/);
  assert.doesNotMatch(agentWorkItem(job({ pull_request: 'https://evil.com/o/r/pull/9' })), /The code/);
  assert.equal(agentWorkItem(job({ page: 'https://evil.com/contracts/X/agent' })), '');
  assert.equal(agentWorkItem(job({ paid: { amount: '1', txid: null } })), '');
});
test('tests are shown as tests and never counted', () => {
  const t = job({ test: true, counted: false });
  assert.match(agentWorkHtml({ jobs: [t] }), /Test, not counted/);
  assert.doesNotMatch(agentWorkHtml({ jobs: [t] }), /jobs? done/);
  assert.match(agentWorkHtml({ jobs: [t, job()] }), /1 agent job done/);
  assert.equal(doneByHandle({ jobs: [t] }).size, 0);
  assert.equal(doneByHandle({ jobs: [job(), job()] }).get('sam'), 2);
  assert.equal(agentCards({ jobs: [t] }), '');
  assert.match(agentCards({ jobs: [job(), job()] }), /@sambot[\s\S]*2 agent jobs done/);
});
test('nothing to show is nothing', () => { for (const x of [null, {}, { jobs: 'x' }, { jobs: [null, 1] }]) { assert.equal(agentWorkHtml(x), ''); assert.equal(agentCards(x), ''); } });
test('profiles go by the proven name, never the chosen username', () => {
  const s = readFileSync(new URL('../studio.js', import.meta.url), 'utf8');
  assert.match(s, /agent-history\?handle=' \+ encodeURIComponent\(pg\.alias\)/);
});
test('the data route: off, on, refused and broken', async () => {
  delete process.env.AGENT_JOBS_URL;
  assert.deepEqual((await call({ handle: '$Sam' })).body, { schema: 'bjobsx.agent-history/1', handle: '$sam', jobs_done: 0, agents: [], jobs: [] });
  assert.equal((await call({}, 'POST')).status, 405);
  assert.equal((await call({ handle: 'a&b=c' })).status, 400);
  const real = globalThis.fetch;
  try {
    process.env.AGENT_JOBS_URL = 'https://www.bchatx.com/api/bitsign/agent-jobs';
    const body = { schema: 'bjobsx.agent-history/1', handle: '$sam', jobs_done: 1, agents: [], jobs: [job()] };
    let asked; globalThis.fetch = async (u) => { asked = String(u); return new Response(JSON.stringify(body)); };
    assert.deepEqual((await call({ handle: 'sam' })).body, body);
    assert.equal(asked, 'https://www.bchatx.com/api/bitsign/agent-jobs/history?handle=sam');
    globalThis.fetch = async () => new Response('no', { status: 404 });
    assert.equal((await call()).status, 502);
  } finally { globalThis.fetch = real; delete process.env.AGENT_JOBS_URL; }
});
