// bJobsX profile page: /studio (the signed-in wallet's own) and /u/<username> (anyone's; owner tools when it's yours).
// The page names the wallet by its full paymail (name@bwalletx.com); with no name yet, a short key + "Get your name".
//
// Privacy model:
// - The LinkedIn export is parsed here, in the browser (lib/linkedin.js). The import is kept in this browser's
//   localStorage only. It is never sent to our server.
// - Every section is private by default. Publish puts ONLY the ticked sections on chain, in one transaction from the
//   owner's wallet, signed by their identity key (mint/records.js profileOutputs). bJobsX stores no copy: /u/<name>
//   and Browse read it back from chain and check the signature (api/_chain.js). The server keeps only the username.
//   "Make all private" publishes an empty profile; earlier versions stay on chain, and the page says so.
// - Connections (other people's data) are shown only to the owner, never published, and only minted (privately) when
//   the owner ticks "Include my connections".
// - Everything from the files or the server is escaped before it is put in the page.
// - Link LinkedIn (wallet first): /api/linkedin/start signs in with LinkedIn and keeps only name, photo and "email
//   verified", bound to this wallet. It shows on the owner's view; LinkedIn gives no job history (that's the import).
import * as L from '/lib/linkedin.js';
import * as R from '/mint/records.js';
import { esc, ls, recordsN, txN, usd, satsText, doneKey, doneFor, loadCfg, pinCheck, liveBlock, friendly } from '/mint/core.js';
import { checklist, state as siteState } from '/status.js';
import { agentWorkHtml } from '/lib/agent-history-view.js';

const $ = (id) => document.getElementById(id);
const TEST = !/^(www\.)?bjobsx\.com$/.test(location.hostname);
const uname = decodeURIComponent((location.pathname.match(/^\/u\/([^/]+)/) || [])[1] || '').toLowerCase();
const USERNAME_RE = /^[a-z0-9][a-z0-9_-]{2,29}$/;
const SECTION_NAMES = { intro: 'Name and headline', about: 'About', positions: 'Experience', education: 'Education', skills: 'Skills', certifications: 'Certifications' };
const KIND_NAMES = { profile: 'Whole profile', position: 'Position', education: 'Education', certification: 'Certification', connections: 'Connections' };
const say = (el, text, kind = '') => { el.textContent = text || ''; el.className = 'msg' + (kind ? ' ' + kind : ''); };
const badge = (el, live, text) => { el.className = 'badge ' + (live ? 'live' : 'coming'); el.textContent = text || (live ? 'Live' : 'Coming'); };
const safeUrl = (u) => (typeof u === 'string' && /^https:\/\/[^\s"'()<>\\]+$/i.test(u) ? u : null);
const enc = new TextEncoder();
const WOC_TX = (txid) => `https://whatsonchain.com/tx/${encodeURIComponent(txid)}`;
const LAST_PUB = 'bjx-pub-last'; // { identityKey, txid, at }: what this browser last published (the index can lag)

let P = null, pg = null, mode = null; // mode: 'owner' | 'public' | 'guest'
let data = null, sections = new Set(), cfg = null, busy = false, site = null;
const picked = new Set();
const key = () => (mode === 'owner' ? pg.identityKey : null);
const slot = () => key() || 'guest';
const importKey = () => `bjx-import-${slot()}`;
const sectionsKey = () => `bjx-public-${slot()}`;
const done = () => doneFor(key());

if (TEST) $('testbar').hidden = false;

// ?linkedin=linked|signin|error&reason=… from /api/linkedin/*: one short line, then the URL is tidied.
const LI_WORDS = {
  linked: ['LinkedIn linked ✓', 'ok'],
  signin: ['Connect your wallet first, then link LinkedIn.', ''],
  cancelled: ['You cancelled on LinkedIn, so nothing changed.', ''],
  expired: ['That took too long. Press Link LinkedIn again.', 'bad'],
  session: ['Your wallet changed while you were on LinkedIn. Press Link LinkedIn again.', 'bad'],
  off: ['LinkedIn sign-in is not switched on yet.', ''],
  error: ['LinkedIn didn’t link. Try again.', 'bad'],
};
const liResult = (() => {
  const q = new URLSearchParams(location.search), r = q.get('linkedin'), why = q.get('reason');
  if (!r) return null;
  q.delete('linkedin'); q.delete('reason');
  history.replaceState(null, '', location.pathname + (q.size ? '?' + q : '') + location.hash);
  const w = (k) => (Object.hasOwn(LI_WORDS, k) ? LI_WORDS[k] : null);
  return r === 'error' ? (why !== 'linked' && why !== 'signin' && w(why)) || LI_WORDS.error : w(r);
})();

// ── load ──────────────────────────────────────────────────────────────────────
async function load() {
  const last = ls.get(LAST_PUB);
  const hint = !uname && last && /^[0-9a-f]{64}$/.test(String(last.txid)) ? '&txid=' + last.txid : '';
  const p = await fetch(uname ? '/api/profile?name=' + encodeURIComponent(uname) : '/api/profile?me=1' + hint, { cache: 'no-store' })
    .then(async (r) => ({ ok: r.ok, status: r.status, j: await r.json().catch(() => ({})) })).catch(() => ({ ok: false, status: 0, j: {} }));
  $('loading').hidden = true;
  site = await siteState();
  checklist($('checklist'), site);
  if (uname && p.status === 404) { $('nf').hidden = false; $('nfTitle').textContent = `No profile called ${uname} yet.`; return; }
  if (!p.ok || !p.j.page) {
    if (uname) { $('nf').hidden = false; $('nfTitle').textContent = 'That profile didn’t open.'; $('nfLede').textContent = 'Try again in a minute.'; return; }
    $('gate').hidden = false;
    if (liResult) say($('gateMsg'), ...liResult);
    if (ls.get('bjx-import-guest')) startGuest();
    return;
  }
  P = p.j; pg = P.page;
  mode = P.isOwner ? 'owner' : 'public';
  if (uname && pg.username && uname !== pg.username) history.replaceState(null, '', '/u/' + encodeURIComponent(pg.username) + location.search + location.hash);
  if (mode === 'owner') {
    // An import made before connecting moves to this wallet's slot.
    if (!ls.get(importKey()) && ls.get('bjx-import-guest')) { ls.set(importKey(), ls.get('bjx-import-guest')); ls.del('bjx-import-guest'); }
    data = ls.get(importKey());
    const saved = ls.get(sectionsKey());
    sections = new Set(Array.isArray(saved) ? saved : publishedSections());
  }
  if (mode === 'owner') $('importHome').append($('importBody')); // the import lives in its card once connected
  $('page').hidden = false;
  paint();
  agentWork();
  if (mode === 'owner' && liResult) say($('liMsg'), ...liResult);
  if (mode === 'owner') { account(); cfg = await loadCfg(); paintMint(); if (location.hash.slice(1)) openModal(location.hash.slice(1)); }
}

/** Finished agent jobs. ⚠ By the wallet's proven $name only, never the username, which anybody can pick. */
async function agentWork() {
  if (!pg.alias) return;
  const h = await fetch('/api/agent-history?handle=' + encodeURIComponent(pg.alias)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  $('agentWork').innerHTML = agentWorkHtml(h);
}

/** Guest: no wallet. The import works and stays in this browser; publishing and minting need a wallet. */
function startGuest() {
  mode = 'guest'; pg = { username: null, alias: null, paymail: null, profile: null, settingsLive: false };
  data = ls.get(importKey());
  const saved = ls.get(sectionsKey());
  sections = new Set(Array.isArray(saved) ? saved : []);
  $('gate').hidden = true; $('page').hidden = false;
  paint();
}

const publishedSections = () => {
  const pr = pg?.profile; if (!pr) return [];
  return L.PUBLIC_SECTIONS.filter((s) => (s === 'intro' ? 'name' in pr : s === 'about' ? 'summary' in pr : s in pr));
};

// ── header ───────────────────────────────────────────────────────────────────
function setAvatar(url, name) {
  const av = $('av'); av.setAttribute('aria-label', name || '');
  av.textContent = (name || 'b').trim().charAt(0).toUpperCase(); av.classList.add('init'); av.style.backgroundImage = '';
  const u = safeUrl(url); if (!u) return;
  const i = new Image();
  i.onload = () => { av.style.backgroundImage = `url("${u}")`; av.textContent = ''; av.classList.remove('init'); };
  i.src = u;
}

function head() {
  const p = data?.profile, pub = pg.profile;
  const own = mode !== 'public';
  const importedName = p ? [p.firstName, p.lastName].filter(Boolean).join(' ') : '';
  const li = mode === 'owner' ? pg.linkedin : null;
  const name = (own ? importedName || li?.name : pub?.name) || pg.displayName || pg.alias || (mode === 'guest' ? 'Your profile' : 'bJobsX profile');
  document.title = `${own ? 'Your profile' : name} · bJobsX`;
  $('kick').textContent = own ? (mode === 'guest' ? 'Your profile · on this device' : 'Your profile') : 'Profile';
  $('name').textContent = name;
  // Full paymail is the primary identity label (never the key alone or the bare $handle).
  const sk = pg.identityKey ? pg.identityKey.slice(0, 6) + '\u2026' + pg.identityKey.slice(-4) : '';
  $('handle').textContent = pg.paymail || (mode === 'guest' ? 'Connect bWalletX to get your link' : sk);
  // Accounts linked in the wallet: public, signed badges (api/_social.js).
  const WL = { linkedin: 'LinkedIn', github: 'GitHub', x: 'X', google: 'Google' };
  const wl = (pg.walletLinks || []).filter((l) => WL[l.provider]);
  let wlEl = $('wlinks');
  if (!wlEl) { wlEl = document.createElement('p'); wlEl.id = 'wlinks'; wlEl.className = 'mute'; wlEl.style.margin = '4px 0 0'; $('handle').after(wlEl); }
  wlEl.textContent = wl.map((l) => `${WL[l.provider]} \u2713`).join(' \u00b7 ');
  wlEl.hidden = !wl.length;
  $('mail').textContent = (own ? p?.headline : pub?.headline) || '';
  if (!pg.paymail && mode === 'owner') $('mail').insertAdjacentHTML('beforeend', ' <a href="https://bwalletx.com/get" target="_blank" rel="noopener">Get your name</a>');
  setAvatar(li?.picture || pg.avatar, name);
  if (pg.username && mode !== 'guest') {
    $('linkRow').hidden = false; $('pubLink').textContent = 'bjobsx.com/u/' + pg.username;
    $('copyLink').onclick = async () => { try { await navigator.clipboard.writeText('https://bjobsx.com/u/' + pg.username); $('copyLink').textContent = 'Copied'; } catch { $('copyLink').textContent = 'Copy failed'; } setTimeout(() => { $('copyLink').textContent = 'Copy link'; }, 1600); };
  }
}

// ── profile sections ─────────────────────────────────────────────────────────
const when = (a, b) => [a, b || (a ? 'Present' : '')].filter(Boolean).join(' – ');
const toggle = (s) => mode === 'public' ? '' : `<label class="vis"><input type="checkbox" data-sec="${s}"${sections.has(s) ? ' checked' : ''}> <span>${sections.has(s) ? 'Public' : 'Private'}</span></label>`;
const panel = (s, title, body) => `<section class="panel sec" aria-label="${esc(title)}"><div class="sec-h"><h2>${esc(title)}</h2>${toggle(s)}</div>${body}</section>`;

/** Section bodies from a view {name, headline, location, industry, summary, websites, positions, education, skills, certifications}. */
function sectionsHtml(v, show) {
  const out = [];
  if (show('intro') && (v.name || v.headline)) out.push(panel('intro', 'Name and headline', `<p style="margin:0;font:700 20px 'Space Grotesk',system-ui,sans-serif;overflow-wrap:anywhere">${esc(v.name || '')}</p><p class="mute" style="margin:4px 0 0;overflow-wrap:anywhere">${esc(v.headline || '')}</p>`));
  if (show('about') && (v.summary || v.location || v.industry || v.websites?.length)) {
    const facts = [v.location && `<span>${esc(v.location)}</span>`, v.industry && `<span>${esc(v.industry)}</span>`,
      ...(v.websites || []).map((u) => (safeUrl(u) ? `<a href="${esc(u)}" rel="nofollow ugc noopener" target="_blank">${esc(u.replace(/^https:\/\//, '').replace(/\/$/, ''))}</a>` : ''))].filter(Boolean).join('');
    out.push(panel('about', 'About', `${facts ? `<p class="facts">${facts}</p>` : ''}${v.summary ? `<p class="summary">${esc(v.summary)}</p>` : ''}`));
  }
  if (show('positions') && v.positions?.length) out.push(panel('positions', 'Experience', `<ol class="tl">${v.positions.map((x) => `<li><b>${esc(x.title)}</b><span class="at">${esc(x.company)}${x.location ? ' · ' + esc(x.location) : ''}</span><br><span class="when">${esc(when(x.startedOn, x.finishedOn))}</span>${x.description ? `<p>${esc(x.description)}</p>` : ''}</li>`).join('')}</ol>`));
  if (show('education') && v.education?.length) out.push(panel('education', 'Education', `<ol class="tl">${v.education.map((x) => `<li><b>${esc(x.school)}</b><span class="at">${esc(x.degree)}</span><br><span class="when">${esc([x.startedOn, x.finishedOn].filter(Boolean).join(' – '))}</span>${x.notes ? `<p>${esc(x.notes)}</p>` : ''}${x.activities ? `<p>${esc(x.activities)}</p>` : ''}</li>`).join('')}</ol>`));
  if (show('skills') && v.skills?.length) out.push(panel('skills', `Skills (${v.skills.length})`, `<div class="chips">${v.skills.map((s) => `<span>${esc(s)}</span>`).join('')}</div>`));
  if (show('certifications') && v.certifications?.length) out.push(panel('certifications', 'Certifications', `<ol class="tl">${v.certifications.map((x) => `<li><b>${esc(x.name)}</b><span class="at">${esc(x.authority)}</span><br><span class="when">${esc([x.startedOn, x.finishedOn].filter(Boolean).join(' – '))}${x.licenseNumber ? ' · ' + esc(x.licenseNumber) : ''}</span>${safeUrl(x.url) ? `<p><a class="gold" href="${esc(x.url)}" rel="nofollow ugc noopener" target="_blank">See credential</a></p>` : ''}</li>`).join('')}</ol>`));
  return out.join('');
}

const viewOf = (d) => {
  const p = d.profile || {};
  return { name: [p.firstName, p.lastName].filter(Boolean).join(' '), headline: p.headline, location: p.location, industry: p.industry, summary: p.summary, websites: p.websites, positions: d.positions, education: d.education, skills: d.skills, certifications: d.certifications };
};

function paint() {
  head();
  const own = mode !== 'public';
  $('owner3').hidden = !own; $('ownerLinks').hidden = !own; $('pubLinks').hidden = own;
  $('duo').hidden = mode !== 'owner';
  if (mode === 'owner') paintLinkedIn();
  $('unameChip').hidden = mode === 'guest';
  $('st1').classList.toggle('done', mode === 'owner');
  $('st1b').textContent = mode === 'owner' ? 'Wallet connected' : 'Connect bWalletX';
  $('st1s').textContent = mode === 'owner' ? (pg.paymail || (pg.identityKey ? pg.identityKey.slice(0, 6) + '\u2026' + pg.identityKey.slice(-4) : 'Connected')) : 'To publish and mint';
  if (own) {
    const c = data ? L.counts(data) : null;
    $('st2').classList.toggle('done', !!data);
    $('st2s').textContent = [mode === 'owner' && pg.linkedin ? 'LinkedIn linked' : '', c ? `${c.positions} positions · ${c.education} schools · ${c.skills} skills` : 'Not imported yet'].filter(Boolean).join(' · ');
    if (!data && mode === 'owner') {
      $('profile').innerHTML = '<section class="panel"><p class="mute" style="margin:0">Your profile sections appear here after you import your history. Everything stays private until you choose.</p></section>';
    } else if (!data) {
      $('profile').innerHTML = `<section class="panel"><h2>Bring in your LinkedIn data</h2><p class="mute">Your profile fills in from the export LinkedIn gives you. Everything stays private until you choose.</p><div class="row2"><button class="btn btn-gold" type="button" data-open="import">Import LinkedIn</button><button class="btn btn-ghost" type="button" data-walk>How to get the export</button></div></section>`;
    } else {
      $('profile').innerHTML = sectionsHtml(viewOf(data), () => true) || '<section class="panel"><p class="mute">That import had no profile sections. Try the full ZIP.</p></section>';
    }
    paintPubbar(); paintConnections();
    $('mint').hidden = !data;
    if (data) paintMint();
  } else {
    const pr = pg.profile;
    $('profile').innerHTML = pr ? sectionsHtml(pr, () => true) : `<section class="panel"><p class="mute" style="margin:0">${pg.chainOk === false ? 'We couldn’t read this profile from the chain just now. Try again in a minute.' : 'Nothing on this profile is public yet.'}</p></section>`;
    if (pr && pg.profileTxid) $('profile').insertAdjacentHTML('beforeend', `<p class="hint">On chain, signed by its owner${pg.updatedAt ? ' · ' + esc(dateText(pg.updatedAt)) : ''} · <a class="gold" href="${esc(WOC_TX(pg.profileTxid))}" target="_blank" rel="noopener">See the transaction</a></p>`);
    if (P.signedIn === false) $('profile').insertAdjacentHTML('beforeend', '<p class="hint">Is this yours? Connect bWalletX at the top to manage it.</p>');
  }
}

const wantSections = () => L.PUBLIC_SECTIONS.filter((s) => sections.has(s));
/** Exactly what Publish would put on chain (null = nothing public). */
const wantProfile = () => L.cleanPublic(L.publicProfile(data, wantSections()));

function paintPubbar() {
  const bar = $('pubbar');
  bar.hidden = !data;
  if (!data) return;
  const want = wantSections();
  const live = publishedSections();
  const changed = JSON.stringify(wantProfile()) !== JSON.stringify(pg.profile || null);
  const names = (l) => (l.length ? l.map((s) => SECTION_NAMES[s]).join(', ') : 'nothing');
  $('pubQ').textContent = mode === 'guest' ? `Public when you publish: ${names(want)}. Connect bWalletX to publish.`
    : pg.chainOk === false ? `We couldn’t read your profile from the chain just now. After publishing: ${names(want)}.`
    : `Public on chain now: ${names(live)}.${changed ? ` After publishing: ${names(want)}.` : ''}`;
  const tx = $('pubTx');
  tx.hidden = !(mode === 'owner' && pg.profileTxid);
  if (!tx.hidden) { tx.href = WOC_TX(pg.profileTxid); tx.textContent = pg.profile ? 'See it on chain' : 'See the latest on chain'; }
  $('pubSave').textContent = want.length ? 'Publish' : live.length ? 'Make all private' : 'Publish';
  $('pubSave').disabled = busy || mode === 'guest' || !changed;
}

function paintConnections() {
  const list = data?.connections || [];
  $('connPanel').hidden = !list.length;
  if (!list.length) return;
  $('cSum').textContent = `Show ${list.length.toLocaleString('en-GB')} connections`;
  const SHOW = 300;
  $('cList').innerHTML = list.slice(0, SHOW).map((c) => `<tr><td><b>${esc([c.firstName, c.lastName].filter(Boolean).join(' '))}</b></td><td>${esc([c.position, c.company].filter(Boolean).join(' · '))}<br><span class="mute">${esc(c.connectedOn)}</span></td></tr>`).join('');
  $('cMore').textContent = list.length > SHOW ? `Showing the first ${SHOW}. All ${list.length.toLocaleString('en-GB')} are kept on this device.` : '';
}

$('profile').addEventListener('change', (e) => {
  const s = e.target.dataset?.sec; if (!s) return;
  e.target.checked ? sections.add(s) : sections.delete(s);
  e.target.nextElementSibling.textContent = e.target.checked ? 'Public' : 'Private';
  ls.set(sectionsKey(), [...sections]);
  say($('pubMsg'), '');
  paintPubbar();
});

// ── publish (on chain, signed by your wallet) ────────────────────────────────
/** Sign and save the username (push server). Profile content never goes there: it is on chain. */
async function saveName(username) {
  const w = await window.bjxWallet();
  const timestamp = Date.now();
  const msg = `bjobsx profile ${key()} ${username} - ${timestamp}`;
  const { signature } = await w.createSignature({ protocolID: [2, 'bjobsx profile'], keyID: 'settings', counterparty: 'anyone', data: Array.from(enc.encode(msg)) });
  const r = await fetch('/api/profile/save', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, timestamp, signature }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'That wasn’t saved.');
  return j;
}
const walletWords = (e) => /denied|declin|reject|cancel/i.test(String(e?.message)) ? 'Your wallet said no, so nothing changed.'
  : e?.code === 'NOT_FOUND' ? 'Your wallet isn’t connected in this browser. Press Connect bWalletX at the top, then try again.'
  : e?.code === 'NOT_ON_CHAIN' ? `Your wallet answered, but the network doesn’t show it yet (${String(e.txid).slice(0, 10)}…). Your bWalletX keeps trying to send it. Check back in a few minutes before you publish again.`
  : (e?.message || 'That didn’t work. Try again.');

$('pubSave').onclick = async () => {
  if (busy || mode !== 'owner') return;
  const want = wantSections(), profile = wantProfile();
  const json = R.profileContent(profile);
  if (json.length > R.PROFILE_MAX_BYTES) return say($('pubMsg'), 'That is too much to publish at once. Make fewer sections public, or shorten long descriptions.', 'bad');
  const msg = $('pubMsg');
  busy = true; paintPubbar(); $('pubSave').classList.add('busy'); say(msg, 'Working out the network fee…');
  try {
    const w = await window.bjxWallet();
    const walletKey = (await w.getPublicKey({ identityKey: true })).publicKey;
    if (walletKey !== key()) throw new Error('The wallet in this browser is a different identity from the one signed in. Reconnect bWalletX.');
    cfg = cfg || await loadCfg();
    const cost = R.profileCost(json.length, cfg?.satPerKb || 100);
    const dollars = usd(cost.totalSats, cfg);
    const price = satsText(cost.totalSats) + (dollars ? ` (${dollars})` : '');
    say(msg, '');
    const ok = profile
      ? await ask('Publish on chain?', `${want.map((s) => SECTION_NAMES[s]).join(', ')} go on the Bitcoin SV blockchain in clear, signed by your wallet. Anyone can read them, and it’s permanent: publishing again changes what bJobsX shows, but earlier versions stay on chain. Network fee about ${price}, paid from your wallet. No bJobsX charge.`, 'Publish')
      : await ask('Make everything private?', `This publishes an empty profile, so bJobsX shows nothing. Earlier versions stay on chain, where anyone can still read them. Network fee about ${price}, paid from your wallet.`, 'Make private');
    if (!ok) throw Object.assign(new Error(''), { quiet: true });
    say(msg, 'Check your wallet: it signs your profile, then sends it.');
    const { outputs } = await R.profileOutputs(w, json);
    const t = await w.createAction({
      description: profile ? 'bJobsX: publish your public profile' : 'bJobsX: make your profile private',
      outputs, labels: [R.PROFILE_LABEL], options: { randomizeOutputs: false, acceptDelayedBroadcast: false },
    });
    if (!t?.txid) throw new Error('The wallet returned no transaction.');
    say(msg, 'Approved. Checking the network has it…');
    if (!(await R.confirmOnChain(t.txid, { pending: t.pending === true }))) throw R.notOnChain(t.txid);
    const at = R.readProfileJson(json).at;
    ls.set(LAST_PUB, { identityKey: key(), txid: t.txid, at });
    Object.assign(pg, { profile, updatedAt: at, profileTxid: t.txid, chainOk: true });
    say(msg, profile ? `Published on chain ✓ Your page shows: ${want.map((s) => SECTION_NAMES[s]).join(', ')}.${pg.username ? '' : ' Pick a username so people can find it.'}`
      : 'Done ✓ Nothing on your page is public now. Earlier versions stay on chain.', 'ok');
    head();
  } catch (e) { say(msg, e?.quiet ? '' : walletWords(e), e?.quiet ? '' : 'bad'); }
  busy = false; $('pubSave').classList.remove('busy'); paintPubbar();
};

// ── username ─────────────────────────────────────────────────────────────────
function account() {
  badge($('uBadge'), pg.settingsLive);
  $('uIn').value = pg.username && USERNAME_RE.test(pg.username) ? pg.username : '';
  $('uIn').oninput = () => { const v = $('uIn').value.trim().toLowerCase(); $('uIn').setAttribute('aria-invalid', String(!!v && !USERNAME_RE.test(v))); };
  $('uForm').onsubmit = async (e) => {
    e.preventDefault();
    const out = $('uMsg'), btn = $('uSave'), username = $('uIn').value.trim().toLowerCase();
    if (!USERNAME_RE.test(username)) return say(out, 'Use 3 to 30 letters, numbers, - or _, starting with a letter or number.', 'bad');
    if (!pg.settingsLive) return say(out, `Coming soon: choosing your own username opens shortly.${pg.username ? ' Your link is bjobsx.com/u/' + pg.username + ' until then.' : ''}`);
    if (pg.usernameSaved && username === pg.username) return say(out, 'Nothing to change: that’s already saved.');
    btn.disabled = true; btn.classList.add('busy'); btn.textContent = 'Check your wallet…'; say(out, '');
    try {
      const j = await saveName(username);
      pg.username = j.username || username; pg.usernameSaved = true;
      say(out, 'Saved ✓ Your profile is at bjobsx.com/u/' + pg.username, 'ok'); head();
      if (uname) history.replaceState(null, '', '/u/' + encodeURIComponent(pg.username));
    } catch (er) { say(out, walletWords(er), 'bad'); }
    btn.disabled = false; btn.classList.remove('busy'); btn.textContent = 'Save';
  };
}

// ── Link LinkedIn ────────────────────────────────────────────────────────────
const dateText = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };
function paintLinkedIn() {
  const li = pg.linkedin, on = !!pg.linkedinOn, b = $('liBody');
  const inWallet = (pg.walletLinks || []).find((l) => l.provider === 'linkedin');
  if (inWallet && !li) {
    b.innerHTML = `<p class="nm" style="margin:0"><span class="ok-t">✓ LinkedIn linked in your wallet</span>${inWallet.handle ? ' · ' + esc(inWallet.handle) : ''}</p>`
      + '<p class="hint">Your bWalletX holds this link, so every b*X site can see it. Manage it in your wallet.</p>';
    return;
  }
  if (li) {
    const pic = safeUrl(li.picture), init = esc((li.name || 'L').trim().charAt(0).toUpperCase());
    b.innerHTML = `<div class="li-who"><span class="li-av${pic ? '' : ' init'}" role="img" aria-label="${esc(li.name)} on LinkedIn"${pic ? ` style="background-image:url('${esc(pic)}')"` : ''}>${pic ? '' : init}</span>`
      + `<div style="min-width:0"><p class="nm">Linked as ${esc(li.name)}</p><p class="meta">${li.emailVerified ? '<span class="ok-t">✓ Verified email</span>' : 'Email not verified on LinkedIn'}${li.linkedAt ? ' · ' + esc(dateText(li.linkedAt)) : ''}</p></div></div>`
      + `<p class="hint">Only you see this for now. The LinkedIn ✓ on your public page is coming.</p>`
      + `<div class="li-act" style="margin-top:14px"><button class="btn btn-ghost" type="button" id="liUnlink">Unlink</button></div>`;
    $('liUnlink').onclick = unlinkLinkedIn;
  } else {
    b.innerHTML = `<div class="li-act">${on ? '<a class="btn btn-gold" id="liGo" href="/api/linkedin/start">Link LinkedIn</a>'
      : '<button class="btn btn-gold" type="button" disabled aria-describedby="liSoon">Link LinkedIn</button><span class="badge coming" id="liSoon">Coming soon</span>'}</div>`
      + '<p class="hint">LinkedIn shares your name, photo and whether your email is verified. Not your job history: import that alongside.</p>'
      + '<p class="hint">Or link it in bWalletX (Settings › Identity), and every b*X site sees it. bJobsX picks it up on your next visit.</p>';
    if (on) $('liGo').onclick = (e) => {
      const a = e.currentTarget;
      if (a.classList.contains('busy')) return e.preventDefault();
      a.classList.add('busy'); a.textContent = 'Opening LinkedIn…'; $('liCard').setAttribute('aria-busy', 'true'); say($('liMsg'), '');
    };
  }
}
async function unlinkLinkedIn(e) {
  const btn = e.currentTarget;
  btn.disabled = true; btn.classList.add('busy'); btn.textContent = 'Unlinking…'; $('liCard').setAttribute('aria-busy', 'true');
  try {
    const r = await fetch('/api/linkedin/unlink', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'That didn’t unlink. Try again.');
    pg.linkedin = null; paint(); say($('liMsg'), 'Unlinked. Link it again any time.', 'ok');
  } catch (er) {
    btn.disabled = false; btn.classList.remove('busy'); btn.textContent = 'Unlink';
    say($('liMsg'), er?.message || 'That didn’t unlink. Try again.', 'bad');
  }
  $('liCard').setAttribute('aria-busy', 'false');
}
// Back from LinkedIn with the browser's back button: the page comes from the cache with "Opening LinkedIn…" still on.
window.addEventListener('pageshow', (e) => { if (e.persisted && mode === 'owner') { $('liCard').setAttribute('aria-busy', 'false'); paintLinkedIn(); } });

// ── import (in the browser only) ─────────────────────────────────────────────
async function importFiles(files) {
  const msg = $('iMsg');
  say(msg, 'Reading…');
  $('iDone').hidden = true;
  try {
    let d = data || L.empty();
    const list = [...files];
    if (!list.length) throw new Error('Choose a file first.');
    const csvs = [];
    for (const f of list) {
      if (/\.zip$/i.test(f.name) || f.type === 'application/zip' || f.type === 'application/x-zip-compressed') {
        if (f.size > L.LIMITS.zipBytes) throw new Error(`That ZIP is over ${L.LIMITS.zipBytes / 1048576} MB. Upload just the CSV files inside it instead.`);
        if (!window.JSZip) throw new Error('The ZIP reader didn’t load. Reload the page, or upload the CSV files instead.');
        d = await L.fromZip(window.JSZip, await f.arrayBuffer(), d);
      } else if (/\.csv$/i.test(f.name)) {
        if (f.size > L.LIMITS.csvBytes) throw new Error(`${f.name} is too big to read.`);
        csvs.push({ name: f.name, text: await f.text() });
      }
    }
    if (csvs.length) d = L.fromTexts(csvs, d);
    if (!d.files.length) throw new Error('None of those are LinkedIn files. Look for Profile.csv, Positions.csv, Education.csv, Skills.csv.');
    data = d;
    const kept = ls.set(importKey(), data);
    const c = L.counts(data);
    $('counts').innerHTML = [['Profile', c.profile ? 'Yes' : 'No'], ['Positions', c.positions], ['Education', c.education], ['Skills', c.skills], ['Certifications', c.certifications], ['Connections (private)', c.connections]]
      .map(([t, n]) => `<div><b>${esc(String(n))}</b><span>${esc(t)}</span></div>`).join('');
    say(msg, kept ? 'Imported ✓ Kept in this browser only. Everything is private until you choose.' : 'Imported ✓ This browser has no room to keep it, so it is here until you close the tab.', 'ok');
    $('iDone').hidden = false;
    paint();
  } catch (e) { say(msg, e?.message || 'That file didn’t open.', 'bad'); }
}
$('file').onchange = (e) => { importFiles(e.target.files); e.target.value = ''; };
const drop = $('drop');
['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', (e) => importFiles(e.dataTransfer?.files || []));
drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('file').click(); } });
drop.tabIndex = 0;
$('iSee').onclick = () => { if ($('import').open) $('import').close(); $('profile').scrollIntoView({ behavior: 'smooth' }); };
$('iClear').onclick = () => { ls.del(importKey()); data = null; $('counts').innerHTML = ''; $('iDone').hidden = true; say($('iMsg'), 'Removed from this browser.'); paint(); };

// ── mint ─────────────────────────────────────────────────────────────────────
const items = () => (data ? R.itemsFor(data, { withConnections: $('withConn').checked }) : []);
const selection = () => items().filter((it) => picked.has(it.id) && !done()[it.id]);
const gate = () => (mode !== 'owner' ? 'Connect bWalletX to mint. Your import stays in this browser.' : liveBlock({ cfg, key: key(), walletKey: null, pinned: null, seen: '' }));

async function paintMint() {
  if (!data || $('mint').hidden) return;
  const list = items(), d = done();
  $('items').innerHTML = list.map((it) => {
    const m = !!d[it.id], sel = picked.has(it.id);
    return `<label class="it${sel ? ' sel' : ''}"><input type="checkbox" data-id="${esc(it.id)}"${sel || m ? ' checked' : ''}${m || busy ? ' disabled' : ''} aria-label="Select ${esc(it.title)}"><span style="min-width:0"><span class="k">${esc(KIND_NAMES[it.kind])}</span><br><span class="t">${esc(it.title || KIND_NAMES[it.kind])}</span></span>${m ? '<span class="seal">MINTED</span>' : '<span></span>'}</label>`;
  }).join('');
  const n = Object.keys(d).length;
  $('st3s').textContent = n ? `${recordsN(n)} minted` : 'Ready when you are';
  $('st3').classList.toggle('done', n > 0);
  const left = list.filter((it) => !d[it.id]), sel = selection();
  $('selAll').textContent = left.length && sel.length === left.length ? 'Clear' : 'Select all';
  $('selAll').disabled = busy || !left.length;
  const block = gate();
  badge($('mBadge'), !block, block ? 'Dry run' : 'Live');
  $('mintBtn').textContent = sel.length ? `Mint ${recordsN(sel.length)}` : 'Mint';
  $('mintBtn').disabled = busy || !sel.length || !!block;
  $('dryBtn').disabled = busy || !sel.length || mode !== 'owner';
  if (!sel.length) { $('usd').textContent = ''; $('sats').textContent = left.length ? 'Pick the records to mint.' : 'Everything here is minted.'; }
  else if (!cfg) { $('usd').textContent = ''; $('sats').textContent = 'Pricing…'; }
  else {
    const p = await R.plan(sel, cfg);
    $('usd').textContent = usd(p.totalSats, cfg) || '';
    $('sats').textContent = `${satsText(p.totalSats)} · 1p × ${sel.length} + network fee ${satsText(p.feeSats)} · ${txN(p.txs)}, one approval each`;
  }
  if (!busy) { const m = $('mintMsg'); if (block && !m.textContent) say(m, block); }
}

$('items').addEventListener('change', (e) => { const id = e.target.dataset?.id; if (!id) return; e.target.checked ? picked.add(id) : picked.delete(id); paintMint(); });
$('withConn').onchange = () => { if (!$('withConn').checked) for (const it of R.itemsFor(data, { withConnections: true })) if (it.kind === 'connections') picked.delete(it.id); paintMint(); };
$('selAll').onclick = () => { const left = items().filter((it) => !done()[it.id]); const all = left.length && left.every((it) => picked.has(it.id)); left.forEach((it) => (all ? picked.delete(it.id) : picked.add(it.id))); paintMint(); };
$('mintBtn').onclick = () => run(false);
$('dryBtn').onclick = () => run(true);
$('openBtn').onclick = () => readBack();

async function run(dryRun) {
  if (busy || mode !== 'owner') return;
  const msg = $('mintMsg'), err = $('mintErr');
  busy = true; say(err, '', 'bad'); paintMint();
  try {
    const w = await window.bjxWallet();
    const walletKey = (await w.getPublicKey({ identityKey: true })).publicKey;
    const pin = await pinCheck(w); // fresh on every press: an old answer never sticks
    cfg = await loadCfg();
    if (!cfg) throw new Error("We couldn't get today's prices. Try again in a minute.");
    if (!dryRun) { const b = liveBlock({ cfg, key: key(), walletKey, pinned: pin.ok, seen: pin.seen }); if (b) throw new Error(b); }
    const sel = selection();
    if (!sel.length) throw new Error('Pick the records to mint.');
    const p = await R.plan(sel, cfg);
    const payeeScript = cfg.payee ? await R.p2pkhScriptFor(cfg.payee) : null;
    if (!dryRun && !payeeScript) throw new Error('No payee set.');
    say(msg, dryRun ? 'Check your wallet: it encrypts your records with your keys. Nothing is sent.'
      : `Check your wallet: one approval per batch, "Mint ${recordsN(sel.length)}, locked to you on bjobsx.com", covers locking and paying (${usd(p.totalSats, cfg)}).`);
    let n = 0; const dry = [];
    await R.runMint({
      wallet: w, items: sel, dryRun, perTx: cfg.perTx || R.PER_TX, payeeScript, premiumSatsPerItem: p.premiumSatsPerItem,
      done: dryRun ? {} : done(),
      onChecking: () => say(msg, 'Approved. Checking the network has it…'),
      onBatch: (es) => {
        n += es.length;
        if (dryRun) dry.push(...es);
        else { const d = done(); for (const e of es) d[e.itemId] = { outpoint: e.outpoint, kid: e.kid }; ls.set(doneKey(key()), d); }
        say(msg, `${dryRun ? 'Dry run: ' : ''}${n} of ${recordsN(sel.length)} ${dryRun ? 'encrypted on this device. Nothing sent.' : 'written and seen on chain.'}`);
      },
    });
    if (dryRun) ls.set(`bjx-dry-${key()}`, dry.map((e) => ({ outpoint: e.outpoint, kid: e.kid, script: e.script })));
    picked.clear();
    say(msg, dryRun ? `Dry run done: ${recordsN(n)} encrypted by your wallet, about ${usd(p.totalSats, cfg)} if minted. Nothing was sent or spent.`
      : `Done: ${recordsN(n)} written, locked with your keys, and seen on chain.`, 'ok');
    readBack(w);
  } catch (e) { say(msg, ''); say(err, friendly(e), 'bad'); }
  busy = false; paintMint();
}

/** "Your minted records": live records from the wallet's actions + this device's dry run, decrypted locally. */
async function readBack(w) {
  const out = $('minted'), rows = [];
  out.innerHTML = '<p class="mute">Opening your records on this device…</p>';
  try {
    w = w || await window.bjxWallet();
    const seen = new Set();
    try {
      const a = await w.listActions({ labels: [R.LABEL], includeOutputs: true, includeOutputLockingScripts: true, limit: 200 });
      for (const t of a.actions || []) for (const o of t.outputs || []) {
        if (!o.lockingScript || !R.parseRecordScript(o.lockingScript)) continue;
        const r = await R.openRecord(w, o.lockingScript).catch(() => null);
        if (r && !seen.has(r.record.id)) { seen.add(r.record.id); rows.push({ ...r, outpoint: `${t.txid}:${o.outputIndex}`, dry: false }); }
      }
      if (rows.length) { const d = done(); for (const r of rows) d[r.record.id] = d[r.record.id] || { outpoint: r.outpoint, kid: r.kid }; ls.set(doneKey(key()), d); }
    } catch {}
    for (const e of ls.get(`bjx-dry-${key()}`) || []) {
      const r = await R.openRecord(w, e.script).catch(() => null);
      if (r) rows.push({ ...r, outpoint: e.outpoint, dry: true });
    }
  } catch (e) { out.innerHTML = `<p class="msg bad">${esc(friendly(e))}</p>`; return; }
  const title = (r) => (r.record.kind === 'profile' ? 'Whole profile' : r.record.kind === 'connections' ? `Connections (${r.record.data.length})` : r.record.data.title || r.record.data.school || r.record.data.name || KIND_NAMES[r.record.kind]);
  out.innerHTML = rows.length ? rows.map((r, i) => `<div class="rec"><div><b>${esc(title(r))}</b><br><span class="mute">${esc(KIND_NAMES[r.record.kind])} · ${r.dry ? 'Dry run, on this device only' : 'On chain · ' + esc(r.outpoint.slice(0, 10)) + '…'} · <span class="vis-t" data-i="${i}">private</span></span></div>${r.record.kind === 'connections' ? '<span class="mute" style="font-size:13px">Always private</span>' : `<button class="btn btn-ghost pubBtn" type="button" data-i="${i}">Make public</button>`}</div>`).join('')
    : '<p class="mute">No minted records yet.</p>';
  out.onclick = (e) => { const b = e.target.closest('.pubBtn'); if (b) makePublic(rows[Number(b.dataset.i)], b); };
  paintMint();
}

/** Styled in-page confirm (never a browser dialog). */
function ask(title, body, yes) {
  return new Promise((resolve) => {
    const m = document.createElement('div'); m.className = 'ask'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
    m.innerHTML = `<div><h3>${esc(title)}</h3><p>${esc(body)}</p><div class="row"><button type="button" class="btn btn-ghost no">Cancel</button><button type="button" class="btn btn-gold go">${esc(yes)}</button></div></div>`;
    const close = (v) => { m.remove(); document.removeEventListener('keydown', k); resolve(v); };
    const k = (e) => { if (e.key === 'Escape') close(false); };
    m.onclick = (e) => { if (e.target === m || e.target.closest('.no')) close(false); else if (e.target.closest('.go')) close(true); };
    document.addEventListener('keydown', k); document.body.appendChild(m); m.querySelector('.go').focus();
  });
}

async function makePublic(r, btn) {
  if (!r || r.record.kind === 'connections') return;
  const ok = await ask('Make this record public?', 'It goes on chain in clear, signed by you. Anyone can read it. That can’t be undone.', 'Make public');
  if (!ok) return;
  btn.disabled = true;
  try {
    const w = await window.bjxWallet();
    const script = await R.publicScript(w, r.record, r.kid, r.outpoint);
    const pin = await pinCheck(w);
    if (r.dry || !pin.ok) { btn.textContent = `Dry run: ${script.length / 2} bytes, not sent`; return; }
    const t = await w.createAction({ description: 'bJobsX: make one profile record public', outputs: [{ lockingScript: script, satoshis: 0, outputDescription: 'Public profile record' }], labels: [R.LABEL, 'bjobsx public'], options: { randomizeOutputs: false, acceptDelayedBroadcast: false, spendingAuthorization: { protocolID: R.PROTOCOL } } });
    if (!t?.txid) throw new Error('Not sent');
    btn.textContent = 'Checking the network…';
    if (!(await R.confirmOnChain(t.txid, { pending: t.pending === true }))) throw R.notOnChain(t.txid);
    btn.textContent = 'Public ✓';
    const v = $('minted').querySelector(`.vis-t[data-i="${btn.dataset.i}"]`); if (v) v.textContent = 'public';
  } catch (e) { btn.disabled = false; btn.textContent = 'Try again'; say($('mintErr'), friendly(e), 'bad'); }
}

// ── wallet changes ───────────────────────────────────────────────────────────
document.addEventListener('bjobsx-wallet', (e) => {
  const k = e.detail?.identityKey || null;
  say($('mintErr'), '', 'bad');
  if ((!P || mode === 'guest') && k) location.reload();
  else if (mode === 'owner' && k !== pg.identityKey) location.assign(uname ? location.pathname : '/studio');
  else if (mode === 'public' && k) location.reload();
});

// ── modals: short steps open over the page; the mint list stays on the page ──
const MODALS = ['import', 'account', 'status'];
function openModal(id) {
  if (id === 'mint') { if (!data) id = 'import'; else { $('mint').scrollIntoView({ behavior: 'smooth' }); return; } }
  if (!MODALS.includes(id)) return;
  if (id === 'import' && !mode) startGuest();
  if (id === 'import' && mode === 'owner') { $('importCard').scrollIntoView({ behavior: 'smooth', block: 'center' }); $('drop').focus({ preventScroll: true }); return; }
  if (id === 'account' && mode !== 'owner') return;
  MODALS.forEach((m) => { const d = $(m); if (d.open && m !== id) d.close(); });
  const d = $(id); if (!d.open) d.showModal();
}
document.addEventListener('click', (e) => {
  const o = e.target.closest('[data-open]');
  if (o) { e.preventDefault(); openModal(o.dataset.open); return; }
  const dlg = e.target.closest('dialog.modal');
  if (dlg && dlg.id !== 'walk' && (e.target === dlg || e.target.closest('[data-close]'))) dlg.close();
});

load();
