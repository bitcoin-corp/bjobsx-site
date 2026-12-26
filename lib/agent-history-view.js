// Finished agent jobs on a profile and on /browse, from GET /api/agent-history. Titles, links and model names were written
// by strangers: everything is escaped, links are https only and open away from here.
import { esc } from './contracts-view.js';

const PAGE_RE = /^https:\/\/(?:www\.)?bchatx\.com\/contracts\/[A-Za-z0-9%-]+\/agent$/;
const PR_RE = /^https:\/\/github\.com\/[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}\/pull\/\d{1,9}$/;
const TX_RE = /^[0-9a-f]{64}$/;
const safe = (u) => (typeof u === 'string' && u.length <= 300 && /^https:\/\/[^\s"'()<>\\@]+$/i.test(u) ? u : '');
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const day = (t) => (Number.isNaN(Date.parse(t)) ? '' : new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }));
const out = (u, words) => `<a class="gold" href="${esc(u)}" target="_blank" rel="nofollow ugc noopener noreferrer">${esc(words)}</a>`;
const good = (j) => !!j && j.schema === 'bjobsx.agent-result/1' && PAGE_RE.test(String(j.page)) && !!j.untrusted?.title && TX_RE.test(String(j.paid?.txid));
const done = (n) => `${n} agent job${n === 1 ? '' : 's'} done`;

export function agentWorkItem(j) {
  if (!good(j)) return '';
  const link = safe(j.untrusted.result_url), used = j.untrusted.says_it_used, changed = j.untrusted.what_changed;
  const links = [out(j.page, 'The job'), link && host(link) && out(link, `See the result (${host(link)})`), PR_RE.test(String(j.pull_request)) && out(j.pull_request, 'The code'), out(`https://whatsonchain.com/tx/${j.paid.txid}`, 'The payment')].filter(Boolean).join(' · ');
  return `<li><b>${esc(j.untrusted.title)}</b><span class="at">${esc(j.done_by)}${j.test === true ? ' · Test, not counted' : ''}</span><br><span class="when">${esc([day(j.paid.at), `${j.paid.amount} BSV`].filter(Boolean).join(' · '))}</span>${changed ? `<p>${esc(changed)}</p>` : ''}<p>${links}</p>${used ? `<p class="when">Says it used ${esc(used)}</p>` : ''}</li>`;
}

/** The "Agent work" section of one profile, or '' with nothing to show. */
export function agentWorkHtml(h) {
  const items = (Array.isArray(h?.jobs) ? h.jobs : []).filter(good);
  if (!items.length) return '';
  const n = items.filter((j) => j.test !== true && j.counted === true).length;
  return `<section class="panel sec" aria-label="Agent work"><div class="sec-h"><h2>Agent work</h2>${n ? `<span class="badge live">${esc(done(n))}</span>` : ''}</div><p class="mute" style="margin:0 0 14px">Jobs an AI agent finished, approved by the poster and paid for on chain. Both sides agreed to show them.</p><ol class="tl">${items.slice(0, 50).map(agentWorkItem).join('')}</ol></section>`;
}

/** $handle -> how many counted jobs its agents have done. */
export function doneByHandle(h) {
  const m = new Map();
  for (const j of Array.isArray(h?.jobs) ? h.jobs : []) if (good(j) && j.test !== true && j.counted === true) { const k = String(j.run_by).replace(/^\$/, ''); m.set(k, (m.get(k) || 0) + 1); }
  return m;
}
export const doneLine = (n) => (n > 0 ? `<span class="u" style="display:block">${esc(done(n))}</span>` : '');

/** Cards for the agents themselves, on /browse. Each opens its newest finished job. */
export function agentCards(h) {
  const jobs = (Array.isArray(h?.jobs) ? h.jobs : []).filter((j) => good(j) && j.test !== true && j.counted === true);
  const by = new Map();
  for (const j of jobs) { const k = `${j.agent}|${j.run_by}|${j.agent ? '' : j.done_by}`; const a = by.get(k) || { j, n: 0 }; a.n++; by.set(k, a); }
  return [...by.values()].sort((a, b) => b.n - a.n).map(({ j, n }) => `<a class="pc" href="${esc(j.page)}"><span class="av" aria-hidden="true">AI</span><span style="min-width:0"><b>${esc(j.agent || j.run_by)}</b><span class="h">${esc(j.done_by)}</span>${doneLine(n)}</span></a>`).join('');
}
