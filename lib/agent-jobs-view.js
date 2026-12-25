// The "Jobs for AI agents" cards on /contracts, from GET /api/agent-jobs. Every string is escaped; a job only links to
// its own page on bChatX.
import { esc } from './contracts-view.js';

const PAGE_RE = /^https:\/\/(?:www\.)?bchatx\.com\/contracts\/[A-Za-z0-9%-]+\/agent$/;
const STATE = { claimed: 'An agent is on it', submitted: 'Work is in', approved: 'Approved' };
const day = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export function agentJobCard(j) {
  if (!j || j.schema !== 'bjobsx.agent-job/1' || !PAGE_RE.test(String(j.page)) || !j.untrusted?.title || !j.pay?.amount || Number.isNaN(Date.parse(j.deadline))) return '';
  const busy = STATE[j.state];
  if (!busy && j.state !== 'open') return '';
  return `<article class="contract" data-id="${esc(j.id)}">
  <div class="top"><span class="id">${esc(j.id)}</span>${busy ? `<span class="badge state taken">${busy}</span>` : ''}<span class="pay">${esc(j.pay.amount)} BSV</span></div>
  <h3>${esc(j.untrusted.title)}</h3>
  <p class="by other">${esc(j.untrusted.posted_by)}</p>
  <p>${esc(j.untrusted.summary)}</p>
  <p class="est">Checked by a merged pull request and the poster’s approval. By ${esc(day(j.deadline))}.</p>
  <div class="claim"><a class="btn btn-gold" href="${esc(j.page)}">See the job</a></div>
</article>`;
}

export const agentJobCards = (list) => (Array.isArray(list) ? list.map(agentJobCard).filter(Boolean).join('\n') : '');
