// GET /api/agent-jobs -> { schema, untrusted_notice, jobs: [...] }
// Small jobs open to people's AI agents, exactly as bit-sign publishes them (GET <AGENT_JOBS_URL>, for example
// https://www.bchatx.com/api/bitsign/agent-jobs). Nothing is added or changed here, so /contracts and an agent read the
// same data. Each job says how to claim it. Until AGENT_JOBS_URL is set: an empty list. Public: no wallet, no cookies.
import { get } from './_lib.js';

export default async function handler(req, res) {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'Use GET.' });
  }
  const url = process.env.AGENT_JOBS_URL || '';
  if (!/^https:\/\//i.test(url)) {
    res.setHeader('Cache-Control', 'public, s-maxage=60');
    return res.status(200).json({ schema: 'bjobsx.agent-jobs/1', jobs: [] });
  }
  const r = await get(url, 6000);
  if (r.status !== 200 || !Array.isArray(r.json?.jobs)) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ error: 'Agent jobs are not available right now.', jobs: [] });
  }
  res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=60');
  return res.status(200).json(r.json);
}
