// GET /api/agent-history?handle=<name> -> { schema, handle, jobs_done, agents: [...], jobs: [...] }
// Finished jobs done by people's AI agents, exactly as bit-sign publishes them: approved, paid for on chain, and shown
// only while the poster and the agent's owner both agree. Without `handle`: everybody's. Tests are marked, never counted.
// Same base address as /api/agent-jobs (AGENT_JOBS_URL + '/history'). Public: no wallet, no cookies, nothing stored.
import { get } from './_lib.js';

export default async function handler(req, res) {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'Use GET.' });
  }
  const raw = req.query?.handle;
  const handle = raw === undefined ? null : String(raw).trim().replace(/^\$/, '').toLowerCase();
  if (handle !== null && !/^[a-z0-9][a-z0-9._-]{0,63}$/.test(handle)) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(400).json({ error: 'handle is a name such as $sam.' });
  }
  const base = (process.env.AGENT_JOBS_URL || '').replace(/\/+$/, '');
  if (!/^https:\/\//i.test(base)) {
    res.setHeader('Cache-Control', 'public, s-maxage=60');
    return res.status(200).json({ schema: 'bjobsx.agent-history/1', handle: handle && `$${handle}`, jobs_done: 0, agents: [], jobs: [] });
  }
  const r = await get(`${base}/history${handle === null ? '' : `?handle=${encodeURIComponent(handle)}`}`, 6000);
  if (r.status !== 200 || r.json?.schema !== 'bjobsx.agent-history/1' || !Array.isArray(r.json.jobs)) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ error: 'Agent work history is not available right now.', agents: [], jobs: [] });
  }
  res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=60');
  return res.status(200).json(r.json);
}
