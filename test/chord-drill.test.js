import test from 'node:test';
import assert from 'node:assert/strict';
import { newDrill, nextDrillChord, markHard, markFine, hardChords, chordKey, chordFromKey, SPEEDS, DEFAULT_SPEED, LEARNT_AFTER, SEVENTHS, DRILL_GROUPS } from '../js/chord-drill.js';
import { makeChord } from '../js/chords.js';

function seeded(seed) {
  return () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
}
/** A run of chords, with the last two passed back in. */
function deal(drill, n, random = seeded(5)) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(nextDrillChord(drill, out.slice(-2), random));
  return out;
}

test('starts at a chord every 4 seconds, and gets faster', () => {
  assert.equal(SPEEDS[DEFAULT_SPEED], 4);
  SPEEDS.forEach((s, i) => i && assert.ok(s < SPEEDS[i - 1]));
});

test('only deals what you chose', () => {
  const plain = deal({ ...newDrill(), types: ['minor', 'dim'] }, 200);
  assert.deepEqual([...new Set(plain.map((c) => c.type))].sort(), ['dim', 'minor']);
  assert.ok(plain.every((c) => c.inversion === 0 && [0, 2, 4, 5, 7, 9, 11].includes(c.rootPc)));
  const inv = deal({ ...newDrill(), inversions: '2', roots: 'all' }, 300);
  assert.deepEqual([...new Set(inv.map((c) => c.inversion))].sort(), [0, 1, 2]);
  assert.equal(new Set(inv.map((c) => c.rootPc)).size, 12);
  // Only 7ths have a 3rd inversion.
  assert.ok(deal({ ...newDrill(), inversions: '3', sevenths: 'some' }, 300).every((c) => c.inversion < 3 || c.tones.length === 4));
});

test('7ths come up as often as asked, built on the chosen chords', () => {
  const share = (sevenths, types) => {
    const cs = deal({ ...newDrill(), sevenths, types }, 1000);
    return cs.filter((c) => c.tones.length === 4).length / 1000;
  };
  assert.equal(share('none', ['major']), 0);
  assert.ok(Math.abs(share('some', ['major', 'minor']) - 0.25) < 0.06);
  assert.equal(share('only', ['major', 'minor', 'dim', 'aug']), 1);
  assert.ok(deal({ ...newDrill(), sevenths: 'only', types: ['minor'] }, 50).every((c) => SEVENTHS.minor.includes(c.type)));
  // There's no 7th built on augmented here: it stays augmented.
  assert.ok(deal({ ...newDrill(), sevenths: 'only', types: ['aug'] }, 20).every((c) => c.type === 'aug'));
});

test('never the same chord twice running', () => {
  const cs = deal({ ...newDrill(), types: ['major'] }, 200);
  cs.forEach((c, i) => i && assert.notEqual(chordKey(c), chordKey(cs[i - 1])));
});

test('hard chords come up more, then come off once learnt', () => {
  const drill = { ...newDrill(), roots: 'all' };
  const hard = makeChord(8, 'dim', 0);
  assert.equal(chordFromKey(chordKey(hard)).symbol, hard.symbol);
  markHard(drill, hard);
  const n = deal(drill, 300).filter((c) => chordKey(c) === chordKey(hard));
  assert.ok(n.length > 40, `${n.length}`);
  assert.ok(n.every((c) => c.hard));
  for (let i = 1; i < LEARNT_AFTER; i++) assert.equal(markFine(drill, hard), false);
  markHard(drill, hard); // still hard: start counting again
  assert.equal(hardChords(drill)[0].times, 2);
  for (let i = 1; i < LEARNT_AFTER; i++) assert.equal(markFine(drill, hard), false);
  assert.equal(markFine(drill, hard), true);
  assert.deepEqual(hardChords(drill), []);
  assert.equal(markFine(drill, hard), false);
});

test('only hard chords: works with one, two or none saved', () => {
  const drill = { ...newDrill(), onlyHard: true };
  assert.equal(deal(drill, 5).length, 5);
  const a = makeChord(0, 'aug', 0), b = makeChord(5, 'minor', 1);
  markHard(drill, a);
  assert.ok(deal(drill, 5).every((c) => chordKey(c) === chordKey(a)));
  markHard(drill, b);
  const two = deal(drill, 6).map(chordKey);
  two.forEach((k, i) => i && assert.notEqual(k, two[i - 1]));
});

test('sus, added-note and 9th chords can be drilled, alone or beside 7ths', () => {
  const extras = DRILL_GROUPS.slice(1).flatMap(([, types]) => types);
  const seen = new Set(deal({ ...newDrill(), types: extras, inversions: '3', roots: 'all' }, 600).map((c) => c.type));
  assert.deepEqual([...seen].sort(), [...extras].sort());
  // Asking for 7ths turns sus4 into 7sus4 but leaves the others as chosen.
  const only = new Set(deal({ ...newDrill(), types: ['major', 'sus2', 'sus4'], sevenths: 'only' }, 300).map((c) => c.type));
  assert.deepEqual([...only].sort(), ['dom7', 'maj7', 'sus2', 'sus7']);
});
