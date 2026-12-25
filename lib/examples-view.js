// The example cards on /contracts, from data/example-jobs.json (scripts/build-examples.mjs). Finished work by the
// founder that nobody was paid for. ⚠ Every card says so, none of them can be claimed, and none is ever counted with
// open or paid jobs.
import { esc } from './contracts-view.js';

const day = (t) => new Date(`${t}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const BWX = /^https:\/\/bwalletx\.com\/[A-Za-z0-9/_.-]*$/;

export function exampleCard(e) {
  if (e?.schema !== 'bjobsx.example/1' || e.example !== true || e.claimable !== false || e.paid !== false) return '';
  if (!BWX.test(e.work) || !BWX.test(e.record) || !/^[0-9a-f]{64}$/.test(e.txid) || !/^KS-\d{4}-\d{4}$/.test(e.id)) return '';
  return `<article class="ex" data-example="${esc(e.id)}">
  <img src="/media/examples/${esc(e.id)}.webp" width="720" height="378" loading="lazy" decoding="async" alt="">
  <div class="exb">
    <p class="extag">Example <span>Done, not paid</span></p>
    <h3>${esc(e.title)}</h3>
    <p class="exs">${esc(e.summary)}</p>
    <dl><div><dt>Time</dt><dd>${esc(e.hours)} hours</dd></div><div><dt>Example price</dt><dd>$${esc(e.example_price_usd)}</dd></div><div><dt>Finished</dt><dd>${esc(day(e.delivered))}</dd></div></dl>
    <p class="exl"><a href="${esc(e.work)}">See the work</a><a href="${esc(e.record)}">Its contract</a><a href="https://whatsonchain.com/tx/${esc(e.txid)}" rel="noopener">On-chain stamp</a></p>
  </div>
</article>`;
}

/** The first six, then the rest behind a button that works without JavaScript. */
export function examplesHtml(list, first = 6) {
  const cards = (Array.isArray(list) ? list : []).map(exampleCard).filter(Boolean);
  const more = cards.slice(first);
  const rest = more.length ? `
<details class="exmore"><summary><span class="btn btn-ghost">Show ${more.length} more examples</span></summary>
<div class="exgrid">
${more.join('\n')}
</div></details>` : '';
  return `<div class="exgrid">\n${cards.slice(0, first).join('\n')}\n</div>${rest}`;
}
