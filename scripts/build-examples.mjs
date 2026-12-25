// Writes data/example-jobs.json from the Kintsugi work log on bwalletx.com: real, finished work by the founder that
// nobody was paid for, shown on /contracts as examples of what a job looks like. Each one comes from its own contract
// record, whose hash was stamped on chain; nothing here is typed by hand except which ones to show.
// Usage: node scripts/build-examples.mjs <path to a bwalletx-site checkout>, then pnpm contracts.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PICK = ['KS-2026-0121', 'KS-2026-0061', 'KS-2026-0051', 'KS-2026-0055', 'KS-2026-0143', 'KS-2026-0071', 'KS-2026-0043', 'KS-2026-0041', 'KS-2026-0104', 'KS-2026-0035', 'KS-2026-0120', 'KS-2026-0089'];
const from = process.argv[2];
if (!from) { console.error('Give the path to a bwalletx-site checkout.'); process.exit(1); }
const read = (f) => readFileSync(join(from, f), 'utf8');
const json = (f) => JSON.parse(read(f));
const index = new Map(json('data/kintsugi-contracts/index.json').contracts.map((c) => [c.id, c]));
const topic = new Map(json('data/kintsugi-log.json').items.map((i) => [i.url, i.topic]));
const stamp = new Map(json('data/kintsugi-stamps.json').map((s) => [s.contract_id, s.txid]));

const examples = PICK.map((id) => {
  const c = index.get(id);
  const text = read(c.file);
  const field = (k) => text.match(new RegExp(`^${k}: (.*)$`, 'm'))?.[1]?.trim();
  const usd = text.match(/\$([\d,]+) to the developer/)?.[1];
  const hours = field('Estimate')?.match(/^([\d.]+) h/)?.[1];
  const txid = stamp.get(id);
  if (!/^Client: Example — not signed$/m.test(text) || !usd || !hours || !/^[0-9a-f]{64}$/.test(txid)) throw new Error(`${id}: the record isn't in the shape we expect.`);
  return {
    schema: 'bjobsx.example/1', id, example: true, claimable: false, paid: false,
    title: c.title, summary: field('Description'), topic: topic.get(c.url), hours: Number(hours), example_price_usd: Number(usd.replace(/,/g, '')),
    delivered: c.last, image: `/media/examples/${id}.webp`,
    work: `https://bwalletx.com${c.url}`, record: `https://bwalletx.com/${c.file}`, sha256: c.sha256, txid,
  };
});
writeFileSync(new URL('../data/example-jobs.json', import.meta.url), JSON.stringify({
  note: 'Examples only. Finished work by the founder, from bwalletx.com/kintsugi/work. Nobody was paid, nothing was signed, and none of it can be claimed. Open jobs are at /api/agent-jobs and /api/contracts.',
  examples,
}, null, 1) + '\n');
console.log(`${examples.length} examples`);
