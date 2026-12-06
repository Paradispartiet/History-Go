import test from 'node:test';
import assert from 'node:assert/strict';
import { containsCurrentTerm } from '../tools/audit-people-profile-canonical.mjs';

test('historical names do not trigger a current-residence claim', () => {
  for (const text of ['Utdannet ved Operahögskolan i Göteborg.', 'I 2002 spilte han Eilert Løvborg.', 'Kreditert sammen med Bendik Kaltenborn i 2017.']) assert.equal(containsCurrentTerm(text), false, text);
});
test('actual current claims still require source freshness', () => {
  for (const text of ['Hun bor i Oslo.', 'Han er ansatt ved teatret.', 'Hun arbeider ved museet.', 'Han leder institusjonen.', 'Hun spiller nå på scenen.', 'Hun er teatersjef.']) assert.equal(containsCurrentTerm(text), true, text);
});
