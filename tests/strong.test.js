import test from 'node:test';
import assert from 'node:assert/strict';
import { missingIn } from '../src/recruit/strong.js';

test('people are told exactly what their password still needs', () => {
  for (const good of ['Robot-ball-7', 'aA1!aA1!aA', 'Xy9~xxxxxx', 'Ab3\\efghij', 'Ab3 efghi.']) assert.equal(missingIn(good), '', good);
  assert.equal(missingIn('robot ball kicker 7'), 'Your password still needs a capital letter and a symbol such as ! or -.');
  assert.equal(missingIn('Robot-ba7'), 'Your password still needs 1 more character.');
  assert.equal(missingIn('robot'), 'Your password still needs 5 more characters, a capital letter, a number and a symbol such as ! or -.');
  assert.match(missingIn('Robotball77 é'), /a symbol/); // a space or an accent is not a symbol for Supabase
});
