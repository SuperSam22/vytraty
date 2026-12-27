import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from '../tools/update-sw.mjs';

test('sw.js знає про всі файли й останні зміни', () => {
  const { old, next } = build();
  assert.equal(old, next, 'Запусти: node tools/update-sw.mjs');
});
