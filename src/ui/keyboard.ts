export const KEYBOARD_ROWS: string[][] = [
  ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
  ['h', 'i', 'j', 'k', 'l', 'm', 'n'],
  ['ñ', 'o', 'p', 'q', 'r', 's', 't'],
  ['u', 'v', 'w', 'x', 'y', 'z', '.'],
  ['1', '2', '3', '4', '5', '6', '7'],
  ['8', '9', '0'],
  ['espacio', 'borrar'],
];

const MAX = 40;

export function applyKey(query: string, key: string): string {
  if (key === 'borrar') return query.slice(0, -1);
  if (key === 'espacio') return query === '' || query.endsWith(' ') ? query : query + ' ';
  return query.length >= MAX ? query : query + key;
}
