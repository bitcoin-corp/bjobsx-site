import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import handler, { FEED_MS } from '../api/feed.js';
import { cleanFeed, flagged, isWork, postHTML, linkify, profileHref, FEED_SOURCE, BCHATX } from '../lib/feed-view.js';
import { isTokenPay, tokenPayNote, TOKEN_PAY_NOTE, normalise, contractArticle, homeRows, hasShares, paysBsv, payNotes, sharesNote } from '../lib/contracts-view.js';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

async function call(method = 'GET') {
  const res = { code: 0, headers: {}, body: null, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, status(c) { this.code = c; return this; }, json(o) { this.body = o; return this; } };
  await handler({ method, query: {}, headers: {} }, res);
  return res;
}
const tx = (n) => String(n).repeat(64).slice(0, 64);
const source = { feed: 'bChat Open Feed', posts: [
  { txid: tx('a'), url: 'https://www.bitcoinchat.online/feed/p/' + tx('a'), text: 'Designer wanted <script>alert(1)</script> see https://example.com/x?a=1&b=2.', author: { name: 'Ada <img src=x onerror=alert(1)>', handle: 'ada' }, source: 'bchat', sourceLabel: 'bChat', sourceUrl: 'javascript:alert(1)', at: 2000, likes: 3, replies: 1, replyTo: null, extra: 'dropped' },
  { txid: tx('b'), text: 'Not for work: we are hiring', author: { name: 'X' }, nsfw: true, at: 3000 },
  { txid: tx('c'), text: 'Blurred one: we are hiring', author: { name: 'Y' }, blurred: true, at: 3000 },
  { txid: tx('d'), text: 'Sensitive media: we are hiring', author: { name: 'Z' }, media: [{ sensitive: true }], at: 3000 },
  { txid: tx('e'), text: 'Labelled: we are hiring', author: { name: 'W' }, labels: ['NSFW'], at: 3000 },
  { txid: tx('f'), text: 'Newer: developer wanted, from Treechat', author: { name: 'Bo', handle: null, address: '1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMH' }, sourceLabel: 'Treechat', sourceUrl: 'https://app.treechat.com/p/1', at: 5000, likes: -4 },
  { txid: tx('1'), text: '', author: { name: 'Empty' }, at: 1 },
  { txid: tx('a'), text: 'duplicate id, now hiring', author: { name: 'Dup' }, at: 1 },
] };

test('GET: cleaned posts, newest first, only safe fields, cached 60 s', async () => {
  let asked = '';
  globalThis.fetch = async (u) => { asked = String(u); return new Response(JSON.stringify(source), { status: 200, headers: { 'content-type': 'application/json' } }); };
  const r = await call();
  assert.equal(asked, FEED_SOURCE);
  assert.equal(r.code, 200);
  assert.equal(r.headers['cache-control'], 'public, s-maxage=60, stale-while-revalidate=300');
  assert.equal(r.body.live, true);
  const ps = r.body.posts;
  assert.deepEqual(ps.map((p) => p.id), [tx('f'), tx('a')]);
  for (const p of ps) {
    assert.deepEqual(Object.keys(p).sort(), ['at', 'author', 'id', 'likes', 'replies', 'reply', 'sourceLabel', 'sourceUrl', 'text', 'url']);
    assert.deepEqual(Object.keys(p.author).sort(), ['handle', 'href', 'name']);
    assert.equal(p.url, `${BCHATX}/feed/p/${p.id}`);
  }
  const [bo, ada] = ps;
  assert.equal(ada.author.href, `${BCHATX}/u/ada`);
  assert.equal(ada.sourceUrl, '', 'javascript: link dropped');
  assert.equal(bo.author.href, `${BCHATX}/k/1BgGZ9tcN4rm9KBzDn7KprQz87SZ26SAMH`);
  assert.equal(bo.likes, 0);
  assert.equal((await call('POST')).code, 405);
});

test('nsfw, blurred and sensitive posts are dropped', () => {
  for (const p of source.posts.slice(1, 5)) assert.equal(flagged(p), true, p.text);
  assert.equal(flagged(source.posts[0]), false);
  const ids = cleanFeed(source).map((p) => p.id);
  for (const k of ['b', 'c', 'd', 'e']) assert.ok(!ids.includes(tx(k)), k);
  assert.equal(cleanFeed({ posts: [{ txid: tx('9'), text: 'now hiring', author: { name: 'n', nsfw: 'true' } }] }).length, 0);
});

test('only posts that offer or ask for work get in', () => {
  const noise = ['GM treechat', 'S&P 500 DEATH cross ? Market Cycle SHIFT ?', 'Solana SOL about to MOVE? Rally or drop is coming.', 'thecloudgallery listed an ordinal · 100,000,000 sats',
    'Still Life - Cows Skull. Digital Version - 1 BSV. Work on Paper - Charcoal - 1 of 1', 'https://www.youtube.com/watch?v=npgHHtB3cBc', 'New smart contract is live', 'great job everyone', 'this works for me',
    'Shuffle through bAvatar designs before you mint one', 'The contract address is 0xabc', 'I need a coffee', 'looking for a good artist album to play', 'My job is done here', 'developers love this'];
  const work = ['We’re hiring a TypeScript developer, pay in BSV', 'Looking for a logo designer', 'Developer wanted: 1 BSV', 'I am available for freelance work', 'Bounty of $200 for a working fix', 'Paid testing on Android', 'Looking for work, Rust and Go', 'New contract: https://bjobsx.com/jobs#tn-03', 'Need a React dev for two weeks', 'Commissions open'];
  for (const s of noise) assert.equal(isWork(s), false, s);
  for (const s of work) assert.equal(isWork(s), true, s);
  const row = (n, text, more) => ({ txid: tx(n), text, author: { name: 'A' }, at: 1, ...more });
  assert.deepEqual(cleanFeed({ posts: [row(1, noise[0]), row(2, work[0]), row(3, work[1], { replyTo: tx(1) })] }).map((p) => p.id), [tx(2)], 'chat and replies are left out');
});

test('rendering escapes everything; only http(s) links become links', () => {
  const [, ada] = cleanFeed(source);
  const html = postHTML(ada, 10000);
  assert.ok(!/<script/i.test(html));
  assert.ok(!/<img/i.test(html));
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(html.includes('Ada &lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(html.includes('<a href="https://example.com/x?a=1&amp;b=2" target="_blank" rel="nofollow noopener ugc">'), 'link without the trailing full stop');
  assert.ok(!html.includes('javascript:'));
  assert.ok(html.includes(`href="${BCHATX}/u/ada"`));
  assert.equal(linkify('javascript:alert(1) "x"'), 'javascript:alert(1) &quot;x&quot;');
  assert.ok(!/href="https:\/\/a\.b\/"/.test(linkify('https://a.b/"onmouseover=alert(1)')), 'a quote never closes the href');
  assert.equal(profileHref({ href: '/u/bob' }), `${BCHATX}/u/bob`);
  assert.equal(profileHref({ href: 'https://evil.example/u/bob' }), '');
  assert.equal(profileHref({ handle: '<b>' }), '');
});

test('slow, down or nonsense source: 200 with an empty list, never an error', async () => {
  globalThis.fetch = (u, opts) => new Promise((_, no) => opts.signal.addEventListener('abort', () => no(opts.signal.reason)));
  const t = Date.now();
  let r = await call();
  assert.ok(Date.now() - t < FEED_MS + 1500, 'gives up at the timeout');
  assert.equal(r.code, 200);
  assert.deepEqual(r.body.posts, []);
  assert.equal(r.body.live, false);
  assert.equal(r.headers['cache-control'], 'public, s-maxage=15');
  globalThis.fetch = async () => { throw new Error('down'); };
  r = await call();
  assert.equal(r.code, 200); assert.deepEqual(r.body.posts, []);
  globalThis.fetch = async () => new Response('<html>oops</html>', { status: 502 });
  r = await call();
  assert.equal(r.code, 200); assert.deepEqual(r.body.posts, []);
  globalThis.fetch = async () => new Response(JSON.stringify({ posts: 'nope' }), { status: 200 });
  r = await call();
  assert.equal(r.code, 200); assert.deepEqual(r.body.posts, []);
});

test('pay not in BSV carries the CEO token line; BSV pay does not', () => {
  assert.equal(TOKEN_PAY_NOTE, "Paid in a token, not BSV. bCorp doesn't value or endorse it.");
  assert.equal(isTokenPay({ pay: '1 BSV' }), false);
  assert.equal(isTokenPay({ pay: 'Up to 10 BSV' }), false);
  assert.equal(isTokenPay({ pay: '50,000 $ACME' }), true);
  assert.equal(isTokenPay({ pay: '0.5 BSV + 50,000 $TERRORNODE' }), true, 'each + part is checked');
  assert.equal(isTokenPay({ pay: '' }), false);
  assert.equal(isTokenPay({ pay: '1 BSV', payUnit: 'ACME' }), true, 'the unit wins over the text');
  assert.equal(isTokenPay({ pay: '1', payUnit: 'bsv' }), false);
  const row = { id: 'org-2', title: 'Logo', status: 'open', poster: { legalName: 'Acme Widgets Ltd' }, pay: { amount: '50,000', unit: '$ACME' } };
  const c = normalise(row);
  assert.equal(c.pay, '50,000 $ACME', 'shown exactly as given');
  assert.deepEqual(c.payParts, [{ amount: '50,000', unit: '$ACME' }]);
  assert.equal(tokenPayNote(c), TOKEN_PAY_NOTE);
  assert.equal(hasShares(c), false, "a poster's own token is never equity");
  assert.deepEqual(homeRows([c])[0].payParts, c.payParts);
  assert.ok(contractArticle(c).includes("Paid in a token, not BSV. bCorp doesn't value or endorse it."));
  assert.ok(!contractArticle(c).includes('Equity'));
  const bsv = normalise({ ...row, pay: '1 BSV' });
  assert.equal(tokenPayNote(bsv), '');
  assert.deepEqual(payNotes(bsv), []);
  assert.ok(!contractArticle(bsv).includes('Paid in a token'));
  assert.equal(paysBsv(bsv), true);
});

test('shares (equity) pay: named company only, the CEO notice, never a count, percentage, price or value', () => {
  const NOTE = "Pay includes shares in Acme Widgets Ltd. Terms are given to the chosen contractor. bCorp doesn't value or endorse them.";
  const base = { id: 'org-3', title: 'Checkout flow', status: 'open', poster: { legalName: 'Acme Widgets Ltd' } };
  const mixed = normalise({ ...base, pay: [{ amount: '0.5', unit: 'BSV' }, { unit: 'equity', company: 'Acme Widgets Ltd', amount: '2%', shares: 1000, price: '£1' }] });
  assert.equal(mixed.pay, '0.5 BSV + equity in Acme Widgets Ltd');
  assert.deepEqual(mixed.payParts, [{ amount: '0.5', unit: 'BSV' }, { unit: 'equity', company: 'Acme Widgets Ltd' }], 'no amount is kept on a shares part');
  assert.equal(hasShares(mixed), true);
  assert.equal(paysBsv(mixed), true);
  assert.equal(isTokenPay(mixed), false, 'shares are not a token');
  assert.equal(sharesNote('Acme Widgets Ltd'), NOTE);
  assert.deepEqual(payNotes(mixed), [NOTE], 'the shares notice instead of the token line');
  const html = contractArticle(mixed);
  assert.ok(html.includes('<span class="badge equity">Equity</span>'));
  assert.ok(html.includes(NOTE.replace(/"/g, '&quot;')));
  for (const bad of ['2%', '1000', '£1']) assert.ok(!html.includes(bad), bad);
  const only = normalise({ ...base, pay: { unit: 'Equity', company: 'Acme Widgets Ltd' } });
  assert.equal(only.pay, 'Equity in Acme Widgets Ltd');
  assert.equal(paysBsv(only), false);
  assert.equal(isTokenPay(only), false);
  assert.equal(homeRows([only])[0].payParts[0].company, 'Acme Widgets Ltd');
  const both = normalise({ ...base, pay: [{ amount: '50,000', unit: '$ACME' }, { unit: 'equity', company: 'Acme Widgets Ltd' }] });
  assert.deepEqual(payNotes(both), [NOTE, TOKEN_PAY_NOTE], 'a token part still carries the token line');
  assert.equal(normalise({ ...base, pay: { unit: 'equity' } }).payParts, undefined, 'shares need a named company');
  assert.equal(hasShares(normalise({ ...base, pay: 'equity in Acme Widgets Ltd' })), false, 'plain text is never treated as shares');
  const xss = normalise({ ...base, pay: { unit: 'equity', company: 'Evil <script>alert(1)</script> Ltd' } });
  assert.ok(!contractArticle(xss).includes('<script>'));
});
