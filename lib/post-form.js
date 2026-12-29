// /post: the job form's model. Pure (no DOM), so the page (post.js) and the tests share it.
//   emptyDraft()            a new form
//   cleanDraft(raw)         a draft from localStorage, every field checked
//   validate(d)             { field: message }, in form order; {} when it can be sent
//   toRow(d, who, {preview}) the row lib/contracts-view.js normalises into a card (the live preview)
//   toPayload(d)            the job the registry receives, signed by the wallet (lib/post-sign.js)
//   fieldFromApi(key)       the registry's field name -> ours (for its field errors)
// Pay is BSV, a token (an amount, or terms given to the chosen contractor) or shares in a named company. Shares never
// carry a count or a percentage here: those terms are given privately in the room (CEO, 15 Nov, §9.10).
import { mdToText } from './md.js';
import { hasShareTerms } from './share-terms.js';

export const CATEGORIES = ['Software', 'Design', 'Content', 'Research', 'Testing your own systems', 'Token work'];
export const PAY_TYPES = ['bsv', 'token', 'equity'];
/** What the person promises when they offer a company's shares (the registry's own words). */
export const OFFER_TICK = 'I’m a director of this company, or authorised by it, and the offer is lawful.';
/** One part of each kind, as the registry takes them. */
export const MAX_PARTS = 3;
export const DEFAULT_LAW = 'England and Wales';
export const LIMITS = { title: 80, summary: 160, description: 3000, doneWhen: 600, time: 60, amount: 24, ticker: 21, company: 160, number: 12, licence: 600, law: 80, promoText: 600, legalName: 120 };
export const ADULT_LINE = '18+ jobs can’t be posted';

const s = (v, max) => (typeof v === 'string' ? v.slice(0, max) : typeof v === 'number' ? String(v).slice(0, max) : '');
const t = (v) => String(v ?? '').trim();
const oneOf = (v, list, dflt) => (list.includes(v) ? v : dflt);

export const emptyPart = (type = 'bsv') => (type === 'token' ? { type, ticker: '', amount: '', terms: false } : type === 'equity' ? { type, company: '', number: '', confirmed: false } : { type: 'bsv', amount: '' });

export const emptyDraft = () => ({
  title: '', summary: '', description: '', category: '', doneWhen: '', time: '',
  pay: [emptyPart('bsv')],
  takers: 'open', adult: false, ip: 'assign', licence: '', law: DEFAULT_LAW,
  promotes: false, promoBasis: '', promoText: '', promoLawful: false,
  readRules: false, over18: false, legalName: '', ukResident: false,
});

function cleanPart(p) {
  if (!p || typeof p !== 'object') return null;
  const type = oneOf(p.type, PAY_TYPES, 'bsv');
  if (type === 'token') return { type, ticker: s(p.ticker, LIMITS.ticker), amount: s(p.amount, LIMITS.amount), terms: p.terms === true };
  if (type === 'equity') return { type, company: s(p.company, LIMITS.company), number: s(p.number, LIMITS.number), confirmed: p.confirmed === true };
  return { type, amount: s(p.amount, LIMITS.amount) };
}

/** A draft from anywhere (localStorage, a query string): unknown fields dropped, every value the right type. */
export function cleanDraft(raw) {
  const d = emptyDraft();
  if (!raw || typeof raw !== 'object') return d;
  for (const k of ['title', 'summary', 'description', 'doneWhen', 'time', 'licence', 'law', 'promoText', 'legalName']) if (k in raw) d[k] = s(raw[k], LIMITS[k]);
  d.category = oneOf(raw.category, CATEGORIES, '');
  d.takers = oneOf(raw.takers, ['open', 'approve'], 'open');
  d.ip = oneOf(raw.ip, ['assign', 'licence'], 'assign');
  d.promoBasis = oneOf(raw.promoBasis, ['approved', 'exempt'], '');
  for (const k of ['adult', 'promotes', 'promoLawful', 'readRules', 'over18', 'ukResident']) d[k] = raw[k] === true;
  if (Array.isArray(raw.pay)) d.pay = raw.pay.slice(0, 20).map(cleanPart).filter((p, i, all) => p && all.findIndex((x) => x && x.type === p.type) === i).slice(0, MAX_PARTS);
  if (!('law' in raw)) d.law = DEFAULT_LAW;
  return d;
}

// ── pay ──────────────────────────────────────────────────────────────────────
const BSV_RE = /^(?:\d{1,8}(?:\.\d{1,8})?|\.\d{1,8})$/;
const AMOUNT_RE = /^\d{1,3}(?:,\d{3})*(?:\.\d+)?$|^\d+(?:\.\d+)?$/;
const TICKER_RE = /^\$?[A-Za-z0-9]{1,20}$/;
/** A UK company number: 8 digits (the first may be 0s left out), or two letters and 6 digits. */
const COMPANY_NO_RE = /^(?!0+$)(?:\d{1,8}|[A-Za-z]{2}\d{6})$/;
/** "$acme" / "acme" -> "$ACME". */
export const normTicker = (v) => { const x = t(v).replace(/^\$/, ''); return x ? '$' + x.toUpperCase() : ''; };

/** The registry's pay_parts. In a preview, empty fields get placeholders so the card always reads. */
export function payParts(d, { preview = false } = {}) {
  return (d.pay || []).map((p) => {
    if (p.type === 'token') {
      const ticker = normTicker(p.ticker) || (preview ? '$TOKEN' : '');
      return { unit: 'token', ticker, amount: p.terms ? null : (t(p.amount) || (preview ? '…' : '')) };
    }
    if (p.type === 'equity') return { unit: 'equity', company: t(p.company) || (preview ? 'the company' : ''), company_number: t(p.number).replace(/\s+/g, '').toUpperCase(), confirmed: p.confirmed === true };
    return { unit: 'BSV', amount: t(p.amount) || (preview ? '…' : '') };
  });
}

// ── checks ───────────────────────────────────────────────────────────────────
export const MSG = {
  title: 'Give the job a title.',
  titleLong: `Keep the title to ${LIMITS.title} characters.`,
  summary: 'Add a one-line summary.',
  summaryLine: 'Keep the summary to one line.',
  description: 'Describe the work.',
  category: 'Choose a category.',
  doneWhen: 'Say when the work counts as done.',
  time: 'Give a time estimate, for example "About 2 hours".',
  pay: 'Add at least one part to the pay.',
  payTwice: 'Use one part of each kind: BSV, a token, shares.',
  bsv: 'Enter a BSV amount, for example 0.5.',
  ticker: 'Enter the token’s ticker, for example $ACME.',
  tokenAmount: 'Enter an amount, or tick "Terms given to the chosen contractor".',
  company: 'Enter the company’s name.',
  companyTerms: 'Give the company’s name only. Share counts and percentages go to the chosen contractor, in the room.',
  number: 'Enter the company’s number, as Companies House has it. UK companies only.',
  confirmed: 'Confirm that you’re a director of the company, or authorised by it, and that the offer is lawful.',
  shareTerms: 'Leave out percentages, share counts, prices and valuations. Those go to the contractor you choose, in the room.',
  licence: 'Say what licence you’re giving the work under.',
  law: 'Say which country’s law governs the contract.',
  promoBasis: 'Say whether the promotion is approved by an FCA-authorised firm or is exempt.',
  promoText: 'Give the details: the firm and its FCA number, or the exemption.',
  promoLawful: 'Confirm the promotion is lawful.',
  readRules: 'Confirm you’ve read What you can post.',
  over18: 'You must be 18 or over to post a job.',
  adult: '18+ jobs can’t be posted.',
};

/** Every problem, keyed by field name ('pay.0.amount' for a pay part), in the order the form shows them. */
export function validate(d) {
  const e = {};
  if (!t(d.title)) e.title = MSG.title; else if (t(d.title).length > LIMITS.title) e.title = MSG.titleLong;
  if (!t(d.summary)) e.summary = MSG.summary; else if (/\n/.test(t(d.summary))) e.summary = MSG.summaryLine; else if (t(d.summary).length > LIMITS.summary) e.summary = `Keep the summary to ${LIMITS.summary} characters.`;
  if (!t(d.description)) e.description = MSG.description;
  if (!CATEGORIES.includes(d.category)) e.category = MSG.category;
  if (!t(d.doneWhen)) e.doneWhen = MSG.doneWhen;
  if (!t(d.time)) e.time = MSG.time;
  const pay = d.pay || [];
  if (!pay.length) e.pay = MSG.pay; else if (new Set(pay.map((p) => p.type)).size < pay.length) e.pay = MSG.payTwice;
  pay.forEach((p, i) => {
    const k = (f) => `pay.${i}.${f}`;
    if (p.type === 'token') {
      if (!TICKER_RE.test(t(p.ticker))) e[k('ticker')] = MSG.ticker;
      if (!p.terms && !(AMOUNT_RE.test(t(p.amount)) && Number(t(p.amount).replace(/,/g, '')) > 0)) e[k('amount')] = MSG.tokenAmount;
    } else if (p.type === 'equity') {
      if (!t(p.company)) e[k('company')] = MSG.company;
      else if (/%|\bshares?\b|\d+\s*(?:per\s*cent|percent)/i.test(p.company)) e[k('company')] = MSG.companyTerms;
      if (!COMPANY_NO_RE.test(t(p.number).replace(/\s+/g, ''))) e[k('number')] = MSG.number;
      if (p.confirmed !== true) e[k('confirmed')] = MSG.confirmed;
    } else if (!(BSV_RE.test(t(p.amount)) && Number(t(p.amount)) > 0)) e[k('amount')] = MSG.bsv;
  });
  if (d.adult) e.adult = MSG.adult;
  if (d.ip === 'licence' && !t(d.licence)) e.licence = MSG.licence;
  if (!t(d.law)) e.law = MSG.law;
  if (d.promotes) {
    if (!['approved', 'exempt'].includes(d.promoBasis)) e.promoBasis = MSG.promoBasis;
    if (!t(d.promoText)) e.promoText = MSG.promoText;
    if (!d.promoLawful) e.promoLawful = MSG.promoLawful;
  }
  if (pay.some((p) => p.type === 'equity')) for (const k of ['title', 'summary', 'description', 'doneWhen', 'time', 'law', ...(d.ip === 'licence' ? ['licence'] : []), ...(d.promotes ? ['promoText'] : [])]) if (!e[k] && hasShareTerms(t(d[k]))) e[k] = MSG.shareTerms;
  if (!d.readRules) e.readRules = MSG.readRules;
  if (!d.over18) e.over18 = MSG.over18;
  return e;
}

// ── card and payload ─────────────────────────────────────────────────────────
/** The row for normalise() (lib/contracts-view.js): the same card /jobs shows. who: {legalName, alias}. */
export function toRow(d, who = {}, { preview = true } = {}) {
  const ph = (v, p) => t(v) || (preview ? p : '');
  const cat = d.category || '';
  const legal = t(d.legalName) || t(who.legalName) || (preview ? 'Your legal name' : '');
  const build = mdToText(d.description);
  return {
    id: 'preview', ref: 'NEW', version: '1', status: 'open',
    poster: { legalName: legal, handle: who.alias || '' },
    scope: cat, kind: cat,
    title: ph(d.title, 'Your job title'),
    line: ph(d.summary, 'A one-line summary of the work.'),
    pay_parts: payParts(d, { preview }),
    time: t(d.time),
    detail: {
      anchor: 'c-preview',
      area: cat.toUpperCase(),
      est: t(d.time),
      build: build.length > 600 ? build.slice(0, 597).trimEnd() + '…' : build,
      done: t(d.doneWhen) ? [t(d.doneWhen)] : [],
    },
  };
}

/** The job itself, as the registry reads it (it files it as pending_review). lib/post-sign.js signs exactly this. */
export function toPayload(d) {
  return {
    site: 'bjobsx.com',
    title: t(d.title),
    line: t(d.summary),
    description: t(d.description),
    category: d.category,
    done_when: t(d.doneWhen),
    time: t(d.time),
    pay_parts: payParts(d),
    takers: d.takers === 'approve' ? 'approve' : 'open',
    adult: d.adult === true,
    ip: d.ip === 'licence' ? { mode: 'licence', licence: t(d.licence) } : { mode: 'assign' },
    governing_law: t(d.law) || DEFAULT_LAW,
    promotion: d.promotes ? { basis: d.promoBasis, statement: t(d.promoText), lawful: d.promoLawful === true } : null,
    read_rules: d.readRules === true,
    over_18: d.over18 === true,
    ...(t(d.legalName) ? { legal_name: t(d.legalName) } : {}),
    ...(d.ukResident ? { uk_resident: true } : {}),
  };
}

const API_FIELDS = {
  title: 'title', line: 'summary', summary: 'summary', description: 'description', category: 'category',
  done_when: 'doneWhen', time: 'time', pay: 'pay', pay_parts: 'pay', takers: 'takers', adult: 'adult',
  ip: 'licence', licence: 'licence', 'ip.licence': 'licence', governing_law: 'law',
  promotion: 'promoText', 'promotion.basis': 'promoBasis', 'promotion.statement': 'promoText', 'promotion.lawful': 'promoLawful',
  read_rules: 'readRules', over_18: 'over18', legal_name: 'legalName', uk_resident: 'ukResident',
};
const PART_FIELDS = { amount: 'amount', ticker: 'ticker', company: 'company', company_number: 'number', confirmed: 'confirmed', unit: 'amount' };

/** The registry's field name ('pay_parts.1.company_number', 'pay_parts[1].ticker', 'done_when') -> ours, or '' when unknown. */
export function fieldFromApi(key) {
  const k = String(key ?? '').replace(/\[(\d+)\]/g, '.$1');
  const m = k.match(/^(?:pay_parts|pay)\.(\d+)(?:\.(\w+))?$/);
  if (m) {
    const i = Number(m[1]);
    if (i >= MAX_PARTS) return 'pay';
    return m[2] ? (PART_FIELDS[m[2]] ? `pay.${i}.${PART_FIELDS[m[2]]}` : 'pay') : 'pay';
  }
  return API_FIELDS[k] || '';
}
