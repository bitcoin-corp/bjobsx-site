// bjobsx.com signed-in home. index.html's inline check confirms the wallet session (GET /api/bwalletx/session), then
// loads app.css and calls start(). Same URL as the landing; signing out goes back to it.
// LinkedIn's parts in the bX suite's layout (bofficex-menu/STANDARD.md): slim top row and side column (topbar.js), your
// banner over the jobs in the middle, people and how it works on the right. Phone: one column and a bottom tab bar.
//
// Read only. bJobsX hosts no user data here:
//   /api/profile?me=1  your paymail name, avatar, published headline, "LinkedIn linked" (sealed cookie)
//   /api/contracts     our contracts file (and the registry, later)
//   /api/feed          posts in bChatX's open feed that offer or ask for work, proxied and cached
//   /api/browse        public profiles (push server)
//   this browser       records minted and your LinkedIn import (localStorage, written by /studio)
// Public posts happen on chain in bChatX (the composer opens it); jobs are posted here, on /post; messages live in bMessageX.
import { esc, posterLine, statusLabel, payNotes, hasShares, paysBsv, isTokenPay } from '/lib/contracts-view.js';
import { postHTML, hueFor } from '/lib/feed-view.js';

// The top bar, the phone tab bar and what they need (links, icons, who you are, search) live in topbar.js, shared
// with every other page.
import { L, $, $$, tgt, json, ico, ARR, B_MARK, me, data, avatar, topHTML, tabsHTML, paintTop, paintOpen, readProfile, search, wireTop, gotoOrg } from '/topbar.js';

const lsGet = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

let equityOn = false, profileRead = false, contracts = [], people = null, posts = null, filt = 'all';
// A plain filter: it only hides cards, never sorts or features them.
const FILTERS = [['all', 'All'], ['bsv', 'Paid in BSV'], ['equity', 'Pays in equity (shares only)'], ['tokens', 'Paid in tokens']];
const FILTER_FN = { bsv: paysBsv, equity: hasShares, tokens: isTokenPay };
const FILTER_EMPTY = { bsv: 'No open jobs pay in BSV right now.', equity: 'No open jobs pay in equity right now.', tokens: 'No open jobs pay in tokens right now.' };

// ── shell ────────────────────────────────────────────────────────────────────
function shell() {
  return `
<a class="ap-skip" href="#ap-feed">Skip to the jobs</a>
${topHTML('home')}

<div class="ap-page">
  <section class="ap-card ap-mecard" aria-label="You">
    <div class="ap-cover" aria-hidden="true"><span>JOBSX</span></div>
    <div class="ap-me-in">
      <a class="ap-me-pic" href="/studio" aria-label="Your profile">${avatar('ap-av-l')}</a>
      <div class="ap-me-t">
        <h1 class="ap-me-name" data-me-name></h1>
        <p class="ap-me-pm"><span data-me-pm></span><span data-me-get></span></p>
        <p class="ap-me-hl" data-me-hl hidden></p>
        <p class="ap-me-facts"><span class="ap-li" data-me-li hidden><i aria-hidden="true">&#10003;</i> LinkedIn linked</span><span data-minted title="Records minted on this device" hidden></span><span data-imp title="Imported on this device" hidden></span></p>
      </div>
      <a class="ap-btn ap-btn-line ap-me-cta" href="/studio">Your profile</a>
    </div>
  </section>

  <div class="ap-grid">
    <main class="ap-main" id="ap-feed" aria-label="Jobs and work posts">
      <div class="ap-head"><h2 data-sep-c>Open jobs</h2><a href="/jobs">All jobs and how they work</a></div>
      <div class="ap-filt" role="group" aria-label="Filter the jobs">${FILTERS.map(([k, t]) => `<button type="button" data-filt="${k}" aria-pressed="${k === 'all'}">${esc(t)}</button>`).join('')}</div>
      <div class="ap-stream" data-contracts-stream aria-live="polite"><div class="ap-card ap-skel"></div><div class="ap-card ap-skel"></div></div>
      <section class="ap-card ap-compose" aria-label="Post something">
        <div class="ap-compose-row">${avatar('ap-av-c')}<a class="ap-compose-b" href="${L.feed}" target="_blank" rel="noopener">Say what you're working on</a><a class="ap-compose-post" href="${L.post}">Post a job</a></div>
        <p class="ap-compose-n">Posts are public and go on chain. They open in bChatX, in a new tab.</p>
      </section>
      <div class="ap-head" data-posts-sep hidden><h2>Work posts on bChatX</h2><a href="${L.feed}" target="_blank" rel="noopener">Open in bChatX${ARR}</a></div>
      <div class="ap-stream" data-posts aria-live="polite" hidden></div>
    </main>

    <aside class="ap-right" aria-label="People, and how it works">
      <section class="ap-card ap-box" aria-labelledby="ap-ppl-h">
        <h2 id="ap-ppl-h">People to know</h2>
        <ul class="ap-ppl" data-ppl><li class="ap-muted">Loading&hellip;</li></ul>
        <a class="ap-more" href="/browse">See everyone</a>
      </section>
      <section class="ap-card ap-box" aria-labelledby="ap-how-h">
        <h2 id="ap-how-h">How it works</h2>
        <ol class="ap-how"><li>Pick a job. The price is on it.</li><li>Do the work. For code, open a pull request.</li><li>When it's approved, you're paid to your own wallet.</li></ol>
        <a class="ap-more" href="${L.board}" target="_blank" rel="noopener">Ask on the bJobs Board${ARR}</a>
      </section>
    </aside>
  </div>
</div>

${tabsHTML('home')}`;
}

// ── you ──────────────────────────────────────────────────────────────────────
function paintMe() {
  paintTop();
  const hl = $('[data-me-hl]'); hl.textContent = me.headline; hl.hidden = !me.headline;
  $('[data-me-li]').hidden = !me.linkedin;
  $('[data-me-get]').innerHTML = !me.paymail && profileRead ? ' <a href="https://bwalletx.com/get" target="_blank" rel="noopener">Get your name</a>' : '';
  // Records minted and the LinkedIn import live in this browser (written by /studio), keyed by the identity key.
  const fact = (sel, n, t) => { const e = $(sel); e.hidden = !n; e.textContent = t; };
  const minted = Object.keys(lsGet(`bjx-mint-${me.identityKey}`) || {}).length;
  fact('[data-minted]', minted, `${plural(minted, 'record')} minted`);
  const imp = lsGet(`bjx-import-${me.identityKey}`), roles = Array.isArray(imp?.positions) ? imp.positions.length : 0;
  fact('[data-imp]', roles, `${plural(roles, 'role')} from LinkedIn`);
}

// ── contracts ────────────────────────────────────────────────────────────────
/** One job: a row with a small picture, what it is, what it pays, and who posted it. */
function contractCard(c) {
  const art = c.art ? `<img src="${esc(c.art)}" alt="" loading="lazy" decoding="async">` : `<span class="ap-ghost">${esc(c.ghost || c.scope)}</span>`;
  const status = c.status !== 'open' ? `<span class="ap-flag">${esc(statusLabel(c.status))}</span>` : '';
  const go = `href="${esc(c.href)}"${tgt(c.href)}`;
  return `<article class="ap-card ap-cc" style="--c:${esc(c.color)}" aria-labelledby="cc-${esc(c.id)}">
  <a class="ap-cc-art" ${go} tabindex="-1" aria-hidden="true">${art}<b>${esc(c.ref)}</b></a>
  <div class="ap-cc-b">
    <p class="ap-cc-k"><i></i>${esc(c.scope)} · ${esc(c.kind)}${status}</p>
    <h3 id="cc-${esc(c.id)}"><a ${go}>${esc(c.title)}</a></h3>
    <p class="ap-cc-l">${esc(c.line)}</p>
    ${payNotes(c).map((n) => `<p class="ap-tok">${esc(n)}</p>`).join('')}
    <p class="ap-by">${c.time ? `${esc(c.time)} · ` : ''}${esc(posterLine(c))}</p>
  </div>
  <div class="ap-cc-f">${hasShares(c) ? '<span class="ap-eq">Equity</span>' : ''}<span class="ap-pay">${esc(c.pay)}</span><a class="ap-btn ap-btn-line ap-btn-s" ${go} aria-label="View: ${esc(c.title)}">View</a></div>
</article>`;
}

/** The shares filter shows once paying in shares is switched on, or while a job pays in them. */
function paintEquity() { const b = $('[data-filt=equity]'); if (b) b.hidden = !equityOn && !contracts.some(hasShares); }

function paintContracts() {
  paintEquity();
  const open = contracts.filter((c) => c.status === 'open');
  paintOpen(open.length);
  const stream = $('[data-contracts-stream]');
  const fn = FILTER_FN[filt];
  const shown = fn ? open.filter(fn) : open;
  $('[data-sep-c]').textContent = fn ? FILTERS.find(([k]) => k === filt)[1] : 'Open jobs';
  stream.innerHTML = shown.length ? shown.map(contractCard).join('') : `<p class="ap-card ap-empty">${esc(fn ? FILTER_EMPTY[filt] : 'No open jobs right now.')} <a href="/jobs">See all jobs</a></p>`;
}

// ── feed ─────────────────────────────────────────────────────────────────────
function paintPosts() {
  // Only bChatX posts that offer or ask for work (lib/feed-view.js isWork). None: no section at all.
  const show = filt === 'all' && !!posts?.length;
  $$('[data-posts-sep], [data-posts]').forEach((e) => { e.hidden = !show; });
  if (!show) return;
  const now = Date.now();
  $('[data-posts]').innerHTML = posts.map((p) => postHTML(p, now)).join('');
}

// ── people ───────────────────────────────────────────────────────────────────
function paintPeople(j) {
  people = data.people = j?.profiles || [];
  const list = people.filter((p) => p.username !== me.username).slice(0, 5);
  $('[data-ppl]').innerHTML = list.map((p) => {
    const nm = p.name || p.username;
    return `<li><a href="/u/${encodeURIComponent(p.username)}"><span class="ap-av ap-av-s" style="--h:40" aria-hidden="true"><b>${esc(nm.charAt(0).toUpperCase())}</b></span><span class="ap-ppl-t"><b>${esc(nm)}</b>${p.headline ? `<span>${esc(p.headline)}</span>` : `<span>bjobsx.com/u/${esc(p.username)}</span>`}</span></a></li>`;
  }).join('') || `<li class="ap-muted">${j?.live ? 'No public profiles yet. Make yours public in <a href="/studio">your profile</a>.' : 'Public profiles open shortly.'}</li>`;
}

// ── filters (the menu and the drawer: wireTop in topbar.js) ─────────────────
function wire() {
  wireTop();
  $$('[data-filt]').forEach((b) => b.addEventListener('click', () => {
    filt = b.dataset.filt;
    $$('[data-filt]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    paintContracts(); paintPosts();
  }));
}

// ── start ────────────────────────────────────────────────────────────────────
/** Draw the signed-in home into #app. Returns false (and leaves the landing) if the session turns out not to be there. */
export async function start(identityKey) {
  if (document.readyState === 'loading') await new Promise((r) => document.addEventListener('DOMContentLoaded', r, { once: true }));
  const root = document.getElementById('app');
  if (!root) return false;
  me.identityKey = identityKey;
  const profileP = json('/api/profile?me=1');
  root.innerHTML = shell();
  root.hidden = false;
  document.documentElement.classList.add('bjx-app');
  document.documentElement.classList.remove('bjx-wait');
  document.title = 'Home · bJobsX';
  wire(); search(); paintMe();

  profileP.then((p) => {
    if (p && p.signedIn === false) { try { localStorage.removeItem('bjx-in'); } catch {} location.replace('/'); return; }
    const pg = p?.page;
    if (!pg) return;
    readProfile(pg); profileRead = true;
    paintMe();
    if (people) paintPeople({ profiles: people, live: true });
  });
  json('/api/post-config').then((c) => { equityOn = c?.equity === true; paintEquity(); });
  const contractsP = json('/api/contracts').then((j) => {
    contracts = data.contracts = Array.isArray(j?.contracts) ? j.contracts : [];
    paintContracts();
  });
  json('/api/browse').then(paintPeople);
  const feedP = json('/api/feed');
  await contractsP;
  feedP.then((j) => { posts = Array.isArray(j?.posts) ? j.posts : []; paintPosts(); });
  // "For organisations" on another page lands here.
  if (location.hash === '#ap-org') gotoOrg();
  return true;
}
