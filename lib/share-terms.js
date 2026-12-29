// Share terms in words the public reads: a percentage, a number of shares, a price or a valuation. Those go to the chosen
// contractor, in the room. The registry holds the same rules; test/share-terms.json is the same examples. Change both.
// It can't catch every wording. A moderator reads every post too.
// Word by word, looking a few words ahead at most, so a long text takes longer and no worse. No long patterns here.
const set = (words) => new Set(words.split(' '));
const ALONE = set('% percent percentage percentages pct bps valuation valuations valued');
const PAIRS = set('per-cent per-share basis-point basis-points share-price share-prices market-cap market-capitalisation share-options');
const MONEY = set('pound pounds quid sterling dollar dollars euro euros gbp usd eur pence');
const CURRENCY = set('£ $ € ¥ gbp usd eur');
const SIZE = set('k m mn bn hundred thousand million billion hundreds thousands millions billions');
const COUNT = set('one two three four five six seven eight nine ten twenty fifty dozen dozens hundred hundreds thousand thousands million millions billion billions');
const SHARES = set('shares stock warrants');
const LINKS = set(': = x × ( – - of are is totalling');
const PART = set('third thirds quarter quarters fifth fifths tenth tenths');
const FEW = set('a one two three');
const WHOLE = set('company business firm equity shares stock');

const isWord = (t) => !!t && /^[a-z]/.test(t);
const isNumber = (t) => !!t && /^\d/.test(t);

export function hasShareTerms(text) {
  // As a reader sees it: full-width digits made plain, invisible characters and Markdown marks gone.
  const s = text.replace(/<[^>]*>/g, '').normalize('NFKC').replace(/[\p{Cf}*_`~\\]/gu, '').replace(/’/g, "'").toLowerCase();
  const w = s.match(/\d[\d,.]*|[a-z][a-z']*|\S/g) ?? [];
  /** From `i`, is one of `wanted` there after at most `gap` other words? Hyphens aren't counted; anything else ends the look. */
  const within = (i, gap, wanted) => {
    for (let seen = 0, j = i; j < i + 2 * gap + 2; j++) {
      if (w[j] === '-') continue;
      if (!isWord(w[j])) return false;
      if (wanted.has(w[j])) return true;
      if (++seen > gap) return false;
    }
    return false;
  };
  for (let i = 0; i < w.length; i++) {
    const t = w[i], next = w[i + 1];
    if (ALONE.has(t) || PAIRS.has(`${t}-${next}`)) return true;
    if (CURRENCY.has(t) && isNumber(next)) return true;
    if (isNumber(t) || COUNT.has(t)) {
      if (next === 'p' && /^\d{1,2}(?:\.\d{1,4})?$/.test(t)) return true;
      // "10,000." ends a sentence: what follows isn't what is counted.
      if (!t.endsWith('.')) {
        const j = SIZE.has(next) ? i + 2 : i + 1;
        if (MONEY.has(w[j]) || w[j] === 'share' || within(j, 3, SHARES)) return true;
      }
    }
    if (t === 'worth') for (let j = i + 1; j <= i + 3; j++) { if (isNumber(w[j])) return true; if (!isWord(w[j])) break; }
    if (t === 'share' || t === 'shares') { let j = i + 1; while (j < i + 6 && LINKS.has(w[j])) j++; if (isNumber(w[j])) return true; }
    const before = w[i - 1] === '-' ? w[i - 2] : w[i - 1];
    if (t === 'half' || t === 'majority' || (PART.has(t) && next !== 'party' && (next === 'of' || FEW.has(before)))) {
      if (next !== '-' && within(next === 'of' ? i + 2 : i + 1, 2, WHOLE)) return true;
    }
  }
  return false;
}
