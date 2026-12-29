// Share terms in words the public reads: a percentage, a number of shares, a price or a valuation. Those go to the chosen
// contractor, in the room. The registry holds the same rules; test/share-terms.json is the same examples. Change both.
// It can't catch every wording. A moderator reads every post too.
// Word by word, looking a few words ahead at most, so a long text takes longer and no worse. No long patterns here.
const set = (words) => new Set(words.split(' '));
const ALONE = set('% percent percentage percentages pct bps valuation valuations valued');
const PAIRS = set('per-cent per-share basis-point basis-points share-price share-prices market-cap market-capitalisation share-options');
const MONEY = set('pound pounds quid sterling dollar dollars euro euros gbp usd eur pence grand');
const CURRENCY = set('£ $ € ¥ gbp usd eur');
const SIZE = set('k m mn bn hundred thousand million billion hundreds thousands millions billions');
const COUNT = set('one two three four five six seven eight nine ten twenty fifty dozen dozens hundred hundreds thousand thousands million millions billion billions');
const SHARES = set('shares stock warrants');
/** In a contract's text, where "20 stock photos" is just as likely. */
const COUNTED = set('shares warrants');
const LINKS = set(': = x × ( – - of are is totalling');
const PART = set('third quarter fifth sixth seventh eighth ninth tenth twelfth fifteenth twentieth thirtieth fortieth fiftieth hundredth thousandth'.replace(/\w+/g, '$& $&s'));
const FEW = set('a one two three');
const WHOLE = set('company business firm equity shares stock shareholding stake');
const HOLDING = set('equity shareholding stake');

const isWord = (t) => !!t && /^[a-z]/.test(t);
const isNumber = (t) => !!t && /^\d/.test(t);

function read(text) {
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
  return { w, within };
}

/** At word `i`: a number of shares, or a part of a company. */
function partOfCompany({ w, within }, i) {
  const t = w[i], next = w[i + 1];
  if ((isNumber(t) && !t.endsWith('.')) || COUNT.has(t)) {
    const j = SIZE.has(next) ? i + 2 : i + 1;
    if (w[j] === 'share' || within(j, 5, COUNTED)) return true;
    // "5% of the company", "a 5% stake", "0.05 of the company", "1/3 of the company"
    const k = w[i + 1] === '%' || w[i + 1] === 'percent' || w[i + 1] === 'pct' ? i + 2 : w[i + 1] === 'per' && w[i + 2] === 'cent' ? i + 3 : i + 1;
    const small = t.startsWith('0.') || w[i - 1] === '.';
    if ((k > i + 1 || (small && next === 'of')) && within(w[k] === 'of' ? k + 1 : k, 2, WHOLE)) return true;
    if ((next === '/' || next === '⁄') && isNumber(w[i + 2]) && w[i + 3] === 'of' && within(i + 4, 2, WHOLE)) return true;
  }
  if (t === 'share' || t === 'shares' || HOLDING.has(t)) { let j = i + 1; while (j < i + 6 && LINKS.has(w[j])) j++; if (isNumber(w[j])) return true; }
  const before = w[i - 1] === '-' ? w[i - 2] : w[i - 1];
  return (t === 'half' || t === 'majority' || (PART.has(t) && next !== 'party' && (next === 'of' || FEW.has(before))))
    && next !== '-' && within(next === 'of' ? i + 2 : i + 1, 2, WHOLE);
}

export function hasShareTerms(text) {
  const r = read(text), { w, within } = r;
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
    if (partOfCompany(r, i)) return true;
    // "a twentieth of it", "1/3 of what we own": in a post that pays in shares, a part of anything is refused. In a contract it may be a part of the fee.
    if (next === 'of' && ((PART.has(t) && (FEW.has(w[i - 1] === '-' ? w[i - 2] : w[i - 1]) || isNumber(w[i - 1]))) || (isNumber(t) && (w[i - 1] === '/' || w[i - 1] === '⁄')))) return true;
  }
  return false;
}
