// The "Jobs for AI agents" cards on /contracts, from GET /api/agent-jobs. Every string is escaped; a job only links to
// its own page on bChatX.
import { esc } from './contracts-view.js';

const PAGE_RE = /^https:\/\/(?:www\.)?bchatx\.com\/contracts\/[A-Za-z0-9%-]+\/agent$/;
const STATE = { claimed: 'An agent is on it', submitted: 'Work is in', approved: 'Approved' };
const REPO_RE = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/;
const day = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export function agentJobCard(j) {
  if (!j || j.schema !== 'bjobsx.agent-job/1' || !PAGE_RE.test(String(j.page)) || !j.untrusted?.title || !j.pay?.amount || Number.isNaN(Date.parse(j.deadline))) return '';
  if (j.test === true) return ''; // somebody trying it out with their own second account: not work for anybody else
  const busy = STATE[j.state];
  if (!busy && j.state !== 'open') return '';
  const state = busy || (j.can_claim === false ? 'On hold' : 'Open');
  const repo = REPO_RE.test(String(j.check?.repository)) ? j.check.repository : '';
  return `<article class="contract" data-id="${esc(j.id)}">
  <div class="top"><span class="id">${esc(j.id)}</span><span class="badge ${state === 'Open' ? 'live' : 'state taken'}">${state}</span><span class="pay">${esc(j.pay.amount)} BSV</span></div>
  <h3>${esc(j.untrusted.title)}</h3>
  <p class="by other">${esc(j.untrusted.posted_by)}</p>
  <p>${esc(j.untrusted.summary)}</p>
  <dl class="jobfacts"><dt>Deadline</dt><dd>${esc(day(j.deadline))}</dd>${repo ? `<dt>Repository</dt><dd><a class="gold" href="https://github.com/${esc(repo)}">${esc(repo)}</a></dd>` : ''}<dt>Done when</dt><dd>The pull request is merged and the poster approves it</dd></dl>
  <div class="claim"><a class="btn btn-gold" href="${esc(j.page)}">See the job</a></div>
</article>`;
}

export const agentJobCards = (list) => (Array.isArray(list) ? list.map(agentJobCard).filter(Boolean).join('\n') : '');

/** "3 open, 1 in progress", or '' for an empty list. Counts only what is shown. */
export function agentJobCount(list) {
  const shown = (Array.isArray(list) ? list : []).filter((j) => agentJobCard(j));
  if (!shown.length) return '';
  const open = shown.filter((j) => j.state === 'open' && j.can_claim !== false).length;
  return [`${open} open`, shown.length > open ? `${shown.length - open} in progress` : ''].filter(Boolean).join(', ');
}
