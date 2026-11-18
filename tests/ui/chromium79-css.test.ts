import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// The LG C1 runs Chromium 79: `gap` on flex containers arrived in Chrome 84 and is silently ignored.
// Grid gap is fine. This scans CSS rules and inline style objects for flex + gap together.
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(css|tsx)$/.test(f) ? [p] : [];
  });
}

describe('Chromium 79 CSS constraints', () => {
  it('never combines flex layout with gap', () => {
    const offenders: string[] = [];
    for (const f of files('src')) {
      const text = readFileSync(f, 'utf8');
      const blocks = f.endsWith('.css') ? text.match(/[^{}]+\{[^}]*\}/g) ?? [] : text.match(/style=\{\{[^}]*\}\}/g) ?? [];
      for (const b of blocks) {
        if (/display:\s*'?(inline-)?flex/.test(b) && /(^|[\s{;,'])(row-|column-)?gap['"]?\s*:/.test(b)) offenders.push(`${f}: ${b.trim().slice(0, 90)}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('never uses properties newer than Chromium 79 (inset: 87, aspect-ratio: 88)', () => {
    const offenders: string[] = [];
    for (const f of files('src')) {
      readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        if (/(^|[\s{;'"])(inset|aspect-ratio)['"]?\s*:/.test(line)) offenders.push(`${f}:${i + 1}: ${line.trim().slice(0, 80)}`);
      });
    }
    expect(offenders).toEqual([]);
  });
});
