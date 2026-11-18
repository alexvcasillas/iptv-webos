import { searchKey } from '../catalog/normalize';
import type { Work } from '../catalog/model';

const NUMBER = '(?:\\d{1,2}|i{1,3}|iv|v|vi{1,3}|ix|x)';
const TRAILING_NUMBER = new RegExp(`\\s${NUMBER}$`);
const CONNECTOR = / (?:y el|y la|y los|y las|and the) /;
const keyCache = new Map<string, string | null>();
const ARTICLES = new Set(['el', 'la', 'los', 'las', 'un', 'una', 'the', 'a', 'de', 'del']);

function meaningfulWords(key: string): number {
  return key.split(' ').filter((w) => !ARTICLES.has(w)).length;
}

/** Franchise base of a title: text before a subtitle (":" / " - "), a connector ("y la …") or a sequel number. */
export function franchiseKey(title: string): string | null {
  const hit = keyCache.get(title);
  if (hit !== undefined) return hit;
  let k = searchKey(title.split(/:| - /)[0]);
  const m = CONNECTOR.exec(k);
  if (m) k = k.slice(0, m.index);
  k = k.replace(TRAILING_NUMBER, '').trim();
  const out = k ? k : null;
  keyCache.set(title, out);
  return out;
}

function bareOrNumbered(full: string, key: string): boolean {
  return full === key || new RegExp(`^${key} ${NUMBER}$`).test(full);
}

/**
 * The next film of the same franchise by release year, only when the match is confident:
 * same multi-word base ("harry potter"), or a one-word base where both titles are bare/numbered
 * ("Rocky" → "Rocky II"), or the same base with both films in a saga category. Articles don't count as words.
 * Remakes (identical titles) never chain.
 */
export function nextInFranchise(work: Work, works: Work[], sagaCategoryIds: string[]): Work | null {
  const cur = work.best;
  const key = franchiseKey(cur.title);
  if (!key || cur.year == null) return null;
  const full = searchKey(cur.title);
  const multiWord = meaningfulWords(key) >= 2;
  const inSaga = (w: Work) => w.versions.some((v) => sagaCategoryIds.indexOf(v.categoryId) >= 0);
  const curSaga = inSaga(work);

  let best: Work | null = null;
  for (const w of works) {
    const m = w.best;
    if (w.key === work.key || m.year == null || m.year <= cur.year) continue;
    const otherFull = searchKey(m.title);
    if (otherFull === full) continue; // remake, not a sequel
    const otherKey = franchiseKey(m.title);
    if (!otherKey) continue;
    const sameKey = otherKey === key;
    const confident =
      (sameKey && multiWord) ||
      (sameKey && bareOrNumbered(full, key) && bareOrNumbered(otherFull, key)) ||
      (sameKey && curSaga && inSaga(w));
    if (confident && (!best || m.year < (best.best.year as number))) best = w;
  }
  return best;
}
