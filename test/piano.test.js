import test from 'node:test';
import assert from 'node:assert/strict';
import { pianoSection, stepDifficulty, beamGroups, handPosition, RIGHT_LEVELS, LEFT_LEVELS, STYLES, leftLevel, swung, signsFor } from '../js/piano.js';
import { KEYS } from '../js/tune.js';

function seeded(seed) {
  return () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
}
const MAJOR = [0, 2, 4, 5, 7, 9, 11];

test('every level gives full bars, in the key, within reach of each hand', () => {
  for (const key of KEYS) for (const r of RIGHT_LEVELS) for (const l of LEFT_LEVELS) for (const range of ['five', 'octave']) {
    const s = pianoSection({ keyId: key.id, right: r.id, left: l.id, range, random: seeded(r.id * 31 + l.id * 7 + key.pc) });
    const home = handPosition(key.id);
    assert.equal(s.bars.length, 4);
    for (const bar of s.bars) for (const hand of ['right', 'left']) {
      let beat = 0;
      for (const e of bar[hand]) {
        assert.equal(e.beat, beat);
        beat += e.beats;
        assert.equal(e.midis.length > 0, !e.rest);
        for (const m of e.midis) {
          assert.ok(MAJOR.includes((((m - key.pc) % 12) + 12) % 12), `${key.id} ${m}`);
          const up = m - home[hand];
          assert.ok(up >= 0 && up <= (hand === 'right' && range === 'octave' ? 12 : 7), `${hand} ${up}`);
        }
      }
      assert.equal(beat, 4);
    }
  }
});

test('hands never overlap in "take turns", and level 0 has no left hand', () => {
  for (let seed = 1; seed < 20; seed++) {
    const turns = pianoSection({ right: 4, left: 1, random: seeded(seed) });
    turns.bars.forEach((b) => assert.equal(b.right.every((e) => e.rest) || b.left.every((e) => e.rest), true));
    assert.ok(turns.bars.some((b) => b.left.some((e) => !e.rest)));
    assert.ok(pianoSection({ right: 2, left: 0, random: seeded(seed) }).bars.every((b) => b.left[0].barRest));
  }
});

test('when the hands play together on beat 1 they agree', () => {
  // No seconds, sevenths or tritones between the hands on the first beat.
  for (let seed = 1; seed < 80; seed++) {
    for (const left of [2, 3, 4, 5, 6]) {
      for (const bar of pianoSection({ right: 2, left, range: 'octave', random: seeded(seed) }).bars) {
        const top = bar.right[0].midis[0];
        for (const m of bar.left[0].midis) assert.ok(![1, 2, 6, 10, 11].includes((top - m) % 12), `level ${left}: ${m} ${top}`);
      }
    }
  }
});

test('harder moves the left hand first, then the right; easier undoes it', () => {
  assert.deepEqual(stepDifficulty({ right: 3, left: 2 }, 1), { right: 3, left: 3 });
  assert.deepEqual(stepDifficulty({ right: 3, left: 8 }, 1), { right: 4, left: 8 });
  assert.deepEqual(stepDifficulty({ right: 8, left: 8 }, 1), { right: 8, left: 8 });
  assert.deepEqual(stepDifficulty({ right: 3, left: 3 }, -1), { right: 3, left: 2 });
  assert.deepEqual(stepDifficulty({ right: 3, left: 1 }, -1), { right: 2, left: 1 });
  assert.deepEqual(stepDifficulty({ right: 1, left: 1 }, -1), { right: 1, left: 1 });
});

test('beams: eighths in fours, sixteenths by the beat, none across the middle', () => {
  const ev = (lengths) => { let beat = 0; return lengths.map((beats) => { const e = { beat, beats }; beat += beats; return e; }); };
  assert.deepEqual(beamGroups(ev(Array(8).fill(0.5))), [[0, 1, 2, 3], [4, 5, 6, 7]]);
  assert.deepEqual(beamGroups(ev([0.25, 0.25, 0.25, 0.25, 1, 2])), [[0, 1, 2, 3]]);
  assert.deepEqual(beamGroups(ev([1, 0.5, 0.25, 0.25, 2])), [[1, 2, 3]]);
  assert.deepEqual(beamGroups(ev([1, 1, 0.5, 0.5, 1])), [[2, 3]]);
  assert.deepEqual(beamGroups(ev([0.5, 1, 0.5, 2])), []);
});

test('every style and level: full bars, playable notes, spelled right', () => {
  const NAT = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  for (const style of Object.keys(STYLES)) for (const key of KEYS) for (const r of RIGHT_LEVELS) for (const l of LEFT_LEVELS) for (let index = 0; index < 3; index++) {
    const s = pianoSection({ style, index, keyId: key.id, right: r.id, left: l.id, range: 'octave', random: seeded(index + r.id * 31 + l.id * 7 + key.pc) });
    const home = handPosition(key.id);
    for (const bar of s.bars) for (const hand of ['right', 'left']) {
      assert.equal(bar[hand].reduce((a, e) => a + e.beats, 0), 4, `${style} ${r.id} ${l.id}`);
      for (const e of bar[hand]) {
        const up = e.midis.map((m) => m - home[hand]);
        for (const u of up) assert.ok(u >= (hand === 'right' ? 0 : -14) && u <= (hand === 'right' ? 12 : 19), `${style} ${hand} ${l.id} ${u}`);
        if (up.length) assert.ok(Math.max(...up) - Math.min(...up) <= 12, 'one hand can reach it');
        for (const n of e.notes) {
          const shift = { '': 0, '♯': 1, '♭': -1 }[n.acc];
          assert.notEqual(shift, undefined, `${style} ${key.id} ${n.name}`);
          assert.equal((NAT[n.name[0]] + shift + 12) % 12, n.midi % 12);
          if (!STYLES[style].dominant) assert.equal(signsFor(bar[hand], s.keySig).size, 0);
        }
      }
    }
  }
});

test('blues goes round in twelve bars with flat sevenths; jazz has sevenths', () => {
  const symbols = [0, 1, 2, 3].map((index) => pianoSection({ style: 'blues', index, left: 6, random: seeded(3) }).bars.map((b) => b.symbol).join(' '));
  assert.deepEqual(symbols, ['C7 C7 C7 C7', 'F7 F7 C7 C7', 'G7 F7 C7 G7', 'C7 C7 C7 C7']);
  const names = pianoSection({ style: 'blues', index: 1, left: 6, random: seeded(3) }).bars[0].left.map((e) => e.notes[0].name);
  assert.deepEqual(names, ['F', 'A', 'C', 'D', 'E♭', 'D', 'C', 'A']);
  const jazz = new Set();
  for (let i = 0; i < 30; i++) pianoSection({ style: 'jazz', random: seeded(i) }).bars.forEach((b) => jazz.add(b.symbol));
  assert.deepEqual([...jazz].sort(), ['Am7', 'Cmaj7', 'Dm7', 'Em7', 'G7']);
});

test('swing makes the first eighth long and leaves the beats alone', () => {
  assert.equal(swung(1, true), 1);
  assert.ok(Math.abs(swung(1.5, true) - 5 / 3) < 1e-9);
  assert.equal(swung(1.5, false), 1.5);
  assert.equal(leftLevel('jazz', 5).name, 'Walking bass');
  assert.equal(leftLevel('jazz', 2).name, 'One long note a bar');
});

test('the left hand never climbs into the right hand\'s notes', () => {
  for (const style of Object.keys(STYLES)) for (const key of KEYS) for (const left of [2, 3, 4, 5, 6]) for (let index = 0; index < 12; index++) {
    const s = pianoSection({ style, index, keyId: key.id, left, right: 3, random: seeded(index * 13 + left) });
    const top = Math.max(...s.bars.flatMap((b) => b.left.flatMap((e) => e.midis)));
    assert.ok(top < handPosition(key.id).right && top <= 60, `${style} ${key.id} ${left}: ${top}`);
  }
});

test('the busy levels are full, with sixteenths in both hands and no repeated quick notes', () => {
  const count = (bar) => bar.filter((e) => !e.rest).length;
  const quick = (bar) => new Set(bar.filter((e) => e.beats === 0.25).map((e) => Math.floor(e.beat))).size; // beats with sixteenths
  for (const style of Object.keys(STYLES)) for (let i = 0; i < 40; i++) {
    const s = pianoSection({ style, index: i, right: 7, left: 8, random: seeded(i * 7 + 1) });
    assert.equal(s.swing, false);
    for (const b of s.bars) {
      assert.ok(quick(b.right) >= 3 && quick(b.left) >= 1);
      assert.ok(count(b.right) >= 7 && count(b.left) >= 5);
      for (const hand of [b.right, b.left]) hand.forEach((e, k) => k && !e.rest && !e.tied && !hand[k - 1].rest && hand[k - 1].beats === 0.25 && assert.notEqual(e.notes[0].step, hand[k - 1].notes[0].step));
    }
    for (const b of pianoSection({ style, index: i, right: 8, left: 2, random: seeded(i) }).bars) assert.ok(count(b.right) >= 11);
  }
  assert.equal(pianoSection({ style: 'jazz', right: 6, left: 7 }).swing, true);
});

test('a beat with sixteenths has its own beam', () => {
  const at = (lengths) => { let beat = 0; return lengths.map((beats) => { const e = { beat, beats }; beat += beats; return e; }); };
  assert.deepEqual(beamGroups(at([0.5, 0.5, 0.5, 0.25, 0.25, 2])), [[0, 1], [2, 3, 4]]);
  assert.deepEqual(beamGroups(at([0.5, 0.5, 0.5, 0.5, 2])), [[0, 1, 2, 3]]);
});

test('1-and-a, 1-e-a and 1-e-and all turn up often from level 6', () => {
  const shapes = { '0.5 0.25 0.25': 0, '0.25 0.5 0.25': 0, '0.25 0.25 0.5': 0 };
  const tally = (level, hand) => {
    const n = { ...shapes };
    for (let i = 0; i < 100; i++) for (const b of pianoSection({ style: 'classical', right: hand === 'right' ? level : 3, left: hand === 'left' ? level : 5, random: seeded(i * 11 + level) }).bars) {
      const found = new Set([0, 1, 2, 3].map((k) => b[hand].filter((e) => Math.floor(e.beat) === k && !e.rest).map((e) => e.beats).join(' ')));
      for (const k of Object.keys(n)) if (found.has(k)) n[k]++;
    }
    return n; // bars out of 400 with each
  };
  for (const [level, hand, least] of [[6, 'right', 60], [7, 'right', 160], [8, 'right', 120], [8, 'left', 80]]) {
    for (const [shape, n] of Object.entries(tally(level, hand))) assert.ok(n >= least, `${hand} ${level}: ${shape} in ${n}`);
  }
});

test('rests turn up in about half the bars, in both hands, but seldom on beat 1', () => {
  for (const [right, left, hand] of [[4, 5, 'right'], [6, 5, 'right'], [7, 5, 'right'], [1, 7, 'left'], [1, 8, 'left']]) {
    let some = 0, first = 0;
    for (let i = 0; i < 100; i++) for (const b of pianoSection({ right, left, random: seeded(i * 7 + right + left) }).bars) {
      const rests = b[hand].filter((e) => e.rest);
      assert.ok(rests.length <= 1);
      if (rests.length) some++;
      if (b[hand][0].rest) first++;
    }
    assert.ok(some > 160 && some < 280, `${hand} ${right}/${left}: ${some} of 400`);
    assert.ok(first < 40, `${first}`);
  }
});

test('ties join the same note, need no accidental, and only appear where they are needed', () => {
  for (const style of Object.keys(STYLES)) for (const [right, left] of [[4, 5], [6, 7], [7, 8], [8, 8]]) {
    let ties = 0, overBar = 0;
    for (let i = 0; i < 60; i++) {
      const s = pianoSection({ style, right, left, index: i, random: seeded(i * 7 + right) });
      for (const hand of ['right', 'left']) {
        const all = s.bars.flatMap((b, bar) => b[hand].map((e) => ({ ...e, bar })));
        assert.ok(!all[0].tied && !all.at(-1).tieNext);
        all.forEach((e, k) => {
          const next = all[k + 1];
          assert.equal(!!e.tieNext, !!next?.tied);
          if (!e.tieNext) return;
          ties++;
          if (next.bar > e.bar) overBar++;
          assert.deepEqual(e.midis, next.midis);
          assert.equal(e.held, e.beats + next.beats);
          assert.ok(next.beat % 2 === 0 || (next.beat % 1 === 0 && e.beat % 1 !== 0));
          if (next.bar > e.bar) assert.ok(!signsFor(s.bars[next.bar][hand], s.keySig).has(next.notes[0]));
        });
      }
    }
    assert.ok(ties > 60 && ties < 420 && overBar > 5, `${style} ${right}/${left}: ${ties} ties, ${overBar} over the bar, in 240 bars`);
  }
  for (const [right, left] of [[1, 5], [3, 2], [6, 1]]) for (let i = 0; i < 30; i++) {
    for (const b of pianoSection({ right, left, random: seeded(i) }).bars) assert.ok([...b.right, ...b.left].every((e) => !e.tied && !e.tieNext));
  }
});
