import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../../css/app.css', import.meta.url), 'utf8');
const radice = Number(css.match(/^html \{ font-size: calc\(var\(--scala-testo, 1\) \* ([\d.]*)rem\)/m)[1]);
const px = nome => Math.round(Number(css.match(new RegExp(`${nome}:\\s*([\\d.]+)rem`))[1]) * radice * 16 * 10) / 10;

test('i token dei testi valgono i pixel dichiarati, con la radice a 14 px', () => {
  assert.deepEqual(['--fs-3xs', '--fs-2xs', '--fs-xs', '--fs-sm', '--fs-base', '--fs-md', '--fs-lg'].map(px),
    [11, 12, 12, 13, 14, 16, 18]);
});

test('nessun testo dell\'interfaccia sotto gli 11 px (escluse le scritte dentro SVG)', () => {
  const piccoli = css.split('\n').filter(r => /font(-size)?:[^;]*(?<![\d.])(8|9|10)px/.test(r) && !/fill:|-svg|svg |attr/.test(r));
  assert.deepEqual(piccoli, []);
});
