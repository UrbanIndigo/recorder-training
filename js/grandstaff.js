// Draws a section of piano music on a grand staff (treble and bass,
// joined by a brace), with notes that sound together lined up. Spaced like
// printed music.

import { GAP, SIG_POS, head, ledgers, noteGlyph, restGlyph, beamCount } from './notation.js?v=6.3';
import { BEATS, beamGroups, signsFor } from './piano.js?v=6.3';

const TOP = 34; // above the treble staff
const BETWEEN = 62; // from the treble staff to the bass staff
const BELOW = 34;
const STAFF = 4 * GAP;
const STEM = 3.3 * GAP;
const BASS_TOP = TOP + STAFF + BETWEEN;
export const SYSTEM_HEIGHT = BASS_TOP + STAFF + BELOW;
const LEFT = 14; // brace
const RIGHT = 4;
const BAR_PAD = 14;
const SQUEEZE = 0.7; // how tightly bars may be packed to fit more on a line

const natural = (beats) => 10 + 22 * Math.sqrt(beats);

export class GrandStaff {
  /**
   * @param {HTMLElement} container
   * @param {object} section from pianoSection
   * @param {{names?: boolean, showTime?: boolean, last?: boolean}} [options]
   */
  constructor(container, section, options = {}) {
    this.container = container;
    this.section = section;
    this.options = options;
    this.render();
  }

  layout(width) {
    const sig = this.section.keySig.length * 10;
    this.prefix = LEFT + 36 + (sig ? sig + 4 : 0);
    const time = this.options.showTime ? 22 : 0;
    const bars = this.section.bars.map((bar, index) => {
      // One column for every moment either hand plays.
      const beats = [...new Set([...bar.right, ...bar.left].filter((e) => !e.barRest).map((e) => e.beat))].sort((a, b) => a - b);
      // Extra room before a note with a sharp, flat or natural beside it.
      const marked = new Set();
      for (const hand of [bar.right, bar.left]) {
        const signs = signsFor(hand, this.section.keySig);
        for (const e of hand) if (e.notes.some((n) => signs.has(n))) marked.add(e.beat);
      }
      const cols = beats.map((beat, i) => ({ beat, pad: marked.has(beat) ? 9 : 0, w: natural((beats[i + 1] ?? BEATS) - beat) + (marked.has(beat) ? 9 : 0) }));
      return { index, bar, cols, natural: cols.reduce((s, c) => s + c.w, 0) + BAR_PAD };
    });
    // Four, two or one bars to a line: the most that fits.
    const room = (li) => width - this.prefix - (li === 0 ? time : 0) - RIGHT;
    const split = (n) => Array.from({ length: Math.ceil(bars.length / n) }, (_, i) => bars.slice(i * n, i * n + n));
    const lines = [4, 2, 1].map(split).find((ls, k) => k === 2 || ls.every((l, li) => l.reduce((s, b) => s + b.natural, 0) * SQUEEZE <= room(li)));
    this.lines = lines.map((lineBars, li) => {
      const total = lineBars.reduce((s, b) => s + b.natural, 0);
      const scale = room(li) / total;
      let x = width - RIGHT - room(li);
      for (const b of lineBars) {
        b.startX = x;
        x += BAR_PAD * scale;
        b.x = new Map();
        for (const c of b.cols) {
          b.x.set(c.beat, x + 6 + c.pad);
          x += c.w * scale;
        }
        b.endX = x;
      }
      return { top: li * SYSTEM_HEIGHT, first: lineBars[0].index, bars: lineBars, time: li === 0 && !!time };
    });
    this.height = this.lines.length * SYSTEM_HEIGHT;
  }

  render() {
    const width = Math.max(280, this.container.clientWidth || 340);
    this.layout(width);
    const parts = this.lines.map((line) => this.drawLine(line, width));
    this.container.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${this.height}" width="100%" height="${this.height}" class="sheet grand" role="img" aria-label="Piano music for two hands, ${this.section.bars.length} bars">${parts.join('')}</svg>`;
    this.barRects = [...this.container.querySelectorAll('.pn-bar')];
  }

  /** Shade the bar being played (null for none). */
  setBar(index) {
    this.barRects.forEach((r, i) => r.classList.toggle('now', i === index));
  }

  drawLine(line, width) {
    const p = [];
    const t = line.top + TOP, b = line.top + BASS_TOP;
    const bottom = b + STAFF;
    for (const bar of line.bars) p.push(`<rect class="pn-bar" x="${bar.startX}" y="${t - 16}" width="${bar.endX - bar.startX}" height="${bottom - t + 32}" rx="6"/>`);
    for (const top of [t, b]) {
      for (let k = 0; k < 5; k++) p.push(`<line class="staff-line" x1="${LEFT}" x2="${width - RIGHT}" y1="${top + k * GAP}" y2="${top + k * GAP}"/>`);
    }
    // Brace and the line joining the staves.
    const mid = (t + bottom) / 2;
    p.push(`<path class="brace" d="M${LEFT - 3} ${t} C${LEFT - 12} ${t + 26} ${LEFT - 1} ${mid - 24} ${LEFT - 11} ${mid} C${LEFT - 1} ${mid + 24} ${LEFT - 12} ${bottom - 26} ${LEFT - 3} ${bottom}"/>`);
    p.push(`<line class="barline" x1="${LEFT}" x2="${LEFT}" y1="${t}" y2="${bottom}"/>`);
    p.push(`<text class="clef clef-treble" x="${LEFT + 3}" y="${t + GAP * 3.35}" style="font-size:52px">𝄞</text>`);
    p.push(`<text class="clef clef-bass" x="${LEFT + 5}" y="${b + GAP * 2.1}" style="font-size:34px">𝄢</text>`);
    this.section.keySig.forEach((name, i) => {
      const x = LEFT + 38 + i * 10;
      p.push(`<text class="accidental keysig" x="${x}" y="${t + STAFF - SIG_POS[name] * (GAP / 2) + 5}">${name[1]}</text>`);
      p.push(`<text class="accidental keysig" x="${x}" y="${b + STAFF - (SIG_POS[name] - 2) * (GAP / 2) + 5}">${name[1]}</text>`);
    });
    if (line.time) {
      for (const top of [t, b]) p.push(`<text class="timesig" x="${this.prefix + 8}" y="${top + GAP * 1.85}">4</text><text class="timesig" x="${this.prefix + 8}" y="${top + GAP * 3.85}">4</text>`);
    }
    for (const bar of line.bars) if (bar.bar.symbol) p.push(`<text class="pn-chord" x="${bar.startX + 8}" y="${line.top + 11}">${bar.bar.symbol}</text>`);
    for (const bar of line.bars) p.push(`<line class="barline" x1="${bar.endX}" x2="${bar.endX}" y1="${t}" y2="${bottom}"/>`);
    for (const hand of ['right', 'left']) {
      p.push(`<g class="hand-${hand}">${line.bars.map((bar) => this.drawHand(bar, hand, hand === 'right' ? t : b)).join('')}${this.drawTies(line, hand, hand === 'right' ? t : b)}</g>`);
    }
    return p.join('');
  }

  /** Ties, curving away from the stems. One over the end of a line is drawn as two halves. */
  drawTies(line, hand, top) {
    const events = this.section.bars.flatMap((bar, index) => bar[hand].map((e) => ({ e, index })));
    const at = new Map(line.bars.map((b) => [b.index, b]));
    const base = hand === 'right' ? 30 : 18;
    const p = [];
    events.forEach(({ e, index }, i) => {
      if (!e.tieNext) return;
      const from = at.get(index), next = events[i + 1], to = at.get(next.index);
      if (!from && !to) return;
      const s = e.notes[0].step - base;
      const end = to ? to.x.get(next.e.beat) - 5 : from.endX - 2;
      const start = from ? from.x.get(e.beat) + 5 : Math.min(to.startX - 2, end - 16);
      const dy = this.stemUp((from || to).bar[hand], from ? e : next.e, base) ? 1 : -1;
      const y = top + STAFF - s * (GAP / 2) + dy * 6;
      const mid = (start + end) / 2;
      p.push(`<path class="tie" d="M${start} ${y} Q${mid} ${y + dy * 11} ${end} ${y} Q${mid} ${y + dy * 5.5} ${start} ${y} Z"/>`);
    });
    return p.join('');
  }

  /** Does this note's stem go up? Notes under one beam go the same way. */
  stemUp(events, e, base) {
    const i = events.indexOf(e);
    const group = beamGroups(events).find((g) => g.includes(i)) || [i];
    return group.reduce((sum, k) => sum + events[k].notes[0].step - base, 0) / group.length < 4;
  }

  drawHand(bar, hand, top) {
    const events = bar.bar[hand];
    const base = hand === 'right' ? 30 : 18; // E4 or G2 on the bottom line
    const bottom = top + STAFF;
    const step = (note) => note.step - base;
    const signs = signsFor(events, this.section.keySig);
    const sign = (note, x) => (signs.has(note) ? `<text class="accidental" x="${x - 14}" y="${y(step(note)) + 5}">${signs.get(note)}</text>` : '');
    const y = (s) => bottom - s * (GAP / 2);
    const p = [];
    const groups = beamGroups(events);
    const beamed = new Set(groups.flat());
    events.forEach((e, i) => {
      if (e.barRest) {
        p.push(`<g class="rest"><rect class="rest-fill" x="${(bar.startX + bar.endX) / 2 - 6}" y="${top + GAP}" width="12" height="${GAP / 2}"/></g>`);
        return;
      }
      const x = bar.x.get(e.beat);
      if (e.rest) {
        p.push(`<g class="rest">${restGlyph(e.beats, x, top + 2 * GAP)}</g>`);
        return;
      }
      const steps = e.notes.map(step);
      p.push(e.notes.map((n) => sign(n, x)).join(''));
      if (this.options.names && !e.tied) p.push(`<text class="pn-name" x="${x}" y="${bottom + 28}">${e.notes.map((n) => n.name).join(' ')}</text>`);
      if (beamed.has(i)) return;
      if (steps.length === 1) {
        p.push(`<g class="note">${noteGlyph(e, x, y(steps[0]), steps[0], bottom)}</g>`);
        return;
      }
      // Notes played together share a stem.
      const lo = Math.min(...steps), hi = Math.max(...steps);
      const up = (lo + hi) / 2 < 4;
      const sx = up ? x + 5.6 : x - 5.6;
      const heads = steps.map((s) => head(x, y(s), e.beats <= 1) + ledgers(x, s, bottom)).join('');
      const tip = up ? y(hi) - STEM : y(lo) + STEM;
      const flag = e.beats <= 0.5 ? `<path class="flag" d="M${sx} ${tip} c1 ${up ? '6 8 9 7.5 17 c2.5 -7 -3 -11 -7.5 -12' : '-6 8 -9 7.5 -17 c2.5 7 -3 11 -7.5 12'} z"/>` : '';
      const dots = e.dotted ? steps.map((s) => `<circle class="dot" cx="${x + 11}" cy="${y(s) - (s % 2 === 0 ? GAP / 2 : 0)}" r="1.9"/>`).join('') : '';
      const stem = e.beats < 4 ? `<line class="stem" x1="${sx}" x2="${sx}" y1="${up ? y(lo) : y(hi)}" y2="${tip}"/>` : '';
      p.push(`<g class="note">${heads}${stem}${flag}${dots}</g>`);
    });
    for (const g of groups) p.push(this.drawBeam(g.map((i) => ({ e: events[i], x: bar.x.get(events[i].beat), s: step(events[i].notes[0]) })), y, bottom));
    return p.join('');
  }

  drawBeam(notes, y, bottom) {
    const up = notes.reduce((s, n) => s + n.s, 0) / notes.length < 4;
    const sx = (n) => (up ? n.x + 5.6 : n.x - 5.6);
    const a = notes[0], z = notes.at(-1);
    const slope = Math.max(-GAP, Math.min(GAP, y(z.s) - y(a.s))) / (sx(z) - sx(a) || 1);
    const along = (x) => slope * (x - sx(a));
    const off = up ? Math.min(...notes.map((n) => y(n.s) - STEM - along(sx(n)))) : Math.max(...notes.map((n) => y(n.s) + STEM - along(sx(n))));
    const tip = (x) => off + along(x);
    const p = notes.map((n) => `<g class="note">${head(n.x, y(n.s), true)}${ledgers(n.x, n.s, bottom)}<line class="stem" x1="${sx(n)}" x2="${sx(n)}" y1="${y(n.s)}" y2="${tip(sx(n))}"/></g>`);
    const beam = (x1, x2, level) => {
      const shift = up ? level * 7 : -level * 7 - 4.5;
      p.push(`<polygon class="beam" points="${x1 - 0.7},${tip(x1) + shift} ${x2 + 0.7},${tip(x2) + shift} ${x2 + 0.7},${tip(x2) + shift + 4.5} ${x1 - 0.7},${tip(x1) + shift + 4.5}"/>`);
    };
    beam(sx(a), sx(z), 0);
    // Second beam between neighbouring sixteenths.
    for (let i = 1; i < notes.length; i++) if (beamCount(notes[i].e.beats) > 1 && beamCount(notes[i - 1].e.beats) > 1) beam(sx(notes[i - 1]), sx(notes[i]), 1);
    // A sixteenth with none beside it (1-e-a) gets half a beam, pointing into the group.
    notes.forEach((n, i) => {
      if (beamCount(n.e.beats) < 2 || [notes[i - 1], notes[i + 1]].some((m) => m && beamCount(m.e.beats) > 1)) return;
      if (i) beam(sx(n) - 8, sx(n), 1);
      else beam(sx(n), sx(n) + 8, 1);
    });
    return `<g class="beam-group">${p.join('')}</g>`;
  }
}
