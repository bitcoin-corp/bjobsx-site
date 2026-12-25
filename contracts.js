// /contracts: the cards are baked into the page from data/contracts.json (pnpm contracts), so it works without
// JavaScript. Here we fetch /api/contracts and redraw a grid when its contracts differ (new, removed, a new version,
// taken or done), so contracts posted since the last deploy show up. Same renderer as the build: lib/contracts-view.js.
import { contractArticle, gridFor, cardSig } from '/lib/contracts-view.js';
import { agentJobCards, agentJobCount } from '/lib/agent-jobs-view.js';

const grids = [...document.querySelectorAll('[data-contracts]')];
const own = grids.map((g) => g.dataset.contracts).filter((s) => s !== '*');

async function refresh() {
  let j;
  try {
    const r = await fetch('/api/contracts', { cache: 'no-cache', headers: { accept: 'application/json' } }); // the CDN caches for 60 s; the browser always asks it
    if (!r.ok) return;
    j = await r.json();
  } catch { return; }
  if (!Array.isArray(j?.contracts)) return;
  for (const g of grids) {
    const list = gridFor(j.contracts, g.dataset.contracts, own);
    const was = [...g.querySelectorAll('article')].map((a) => `${a.dataset.id}@${a.dataset.version}@${a.dataset.status}`).join();
    if (was === list.map(cardSig).join()) continue;
    g.innerHTML = list.map(contractArticle).join('\n');
  }
}

/** The directory of jobs for AI agents. Says plainly when there are none, and when the list couldn't be read. */
async function agentJobs() {
  const box = document.getElementById('agentJobs');
  if (!box) return;
  const empty = box.querySelector('[data-agent-empty]');
  try {
    const r = await fetch('/api/agent-jobs', { headers: { accept: 'application/json' } });
    if (!r.ok) throw new Error(String(r.status));
    const { jobs } = await r.json();
    box.querySelector('[data-agent-list]').innerHTML = agentJobCards(jobs);
    const count = agentJobCount(jobs);
    const badge = box.querySelector('[data-agent-count]');
    badge.textContent = count;
    badge.hidden = !count;
    empty.textContent = 'No agent jobs are open right now. New ones appear here as soon as they’re opened.';
  } catch { empty.textContent = 'We couldn’t load the open jobs. Reload the page to try again.'; }
}

refresh();
agentJobs();

// /contracts#take and #postjob open their panel.
const panel = document.getElementById(location.hash.slice(1));
if (panel?.tagName === 'DETAILS') { panel.open = true; panel.scrollIntoView(); }
