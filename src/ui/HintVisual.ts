import Phaser from 'phaser';
import { COLORS } from '../config/GameConfig';
import type { VisualHint } from '../types/math';
import { darkTxt } from './text';

const BLUE = 0x367bf5;
const ORANGE = 0xff9345;
const GREY = 0xc9d3e3;

/**
 * Draws a visual maths explanation (counters, groups, number line, tens & ones, shapes)
 * inside a w x h box centred at (0,0) of the returned container.
 * The visual guides counting but the final answer is left for the child to say.
 */
export function drawHintVisual(scene: Phaser.Scene, v: VisualHint, w: number, h: number, animate = true): Phaser.GameObjects.Container {
  const c = scene.add.container(0, 0);
  const g = scene.add.graphics();
  c.add(g);
  const pop = (obj: Phaser.GameObjects.GameObject & { setScale: (s: number) => unknown }, i: number) => {
    if (!animate) return;
    obj.setScale(0);
    scene.tweens.add({ targets: obj, scale: 1, delay: 60 * i, duration: 200, ease: 'Back.Out' });
  };

  switch (v.type) {
    case 'dots': {
      drawCounters(scene, c, v.count, 0, BLUE, -w / 2 + 20, w - 40, h - 20, pop, true);
      break;
    }
    case 'groups': {
      if (v.op === '+') {
        const half = (w - 70) / 2;
        drawCounters(scene, c, v.a, 0, BLUE, -w / 2 + 10, half, h - 20, pop, false);
        c.add(darkTxt(scene, 0, 0, '+', 44));
        drawCounters(scene, c, v.b, 0, ORANGE, 35, half, h - 20, pop, false, v.a);
      } else {
        drawCounters(scene, c, v.a, v.b, BLUE, -w / 2 + 20, w - 40, h - 20, pop, true);
      }
      break;
    }
    case 'numberLine': {
      numberLine(scene, c, g, v.from, v.to, w, [{ from: v.start, to: v.end, step: v.step }], animate);
      break;
    }
    case 'sequence': {
      const known = v.items.filter((x): x is number => x !== null);
      const first = v.items[0] ?? known[0] - v.step;
      const last = v.items[v.items.length - 1] ?? known[known.length - 1] + v.step;
      const lo = Math.min(first, last);
      const hi = Math.max(first, last);
      const pad = Math.abs(v.step);
      numberLine(scene, c, g, Math.max(0, lo - pad), hi + pad, w, [{ from: first, to: last, step: v.step }], animate, v.items.map((x, i) => (x === null ? first + v.step * i : null)).filter((x): x is number => x !== null));
      break;
    }
    case 'compare': {
      const n = v.values.length;
      const slot = w / n;
      v.values.forEach((val, i) => drawTensOnes(scene, c, val, -w / 2 + slot * (i + 0.5), 0, slot - 16, h - 10, pop, i * 4));
      break;
    }
    case 'tensOnes': {
      drawTensOnes(scene, c, v.value, 0, 0, w, h, pop, 0, true);
      break;
    }
    case 'shape': {
      const r = Math.min(w, h) * 0.38;
      const pts: Phaser.Math.Vector2[] = [];
      const sides = v.sides;
      const rect = v.shape === 'rectangle';
      if (rect) {
        pts.push(new Phaser.Math.Vector2(-r * 1.5, -r * 0.8), new Phaser.Math.Vector2(r * 1.5, -r * 0.8), new Phaser.Math.Vector2(r * 1.5, r * 0.8), new Phaser.Math.Vector2(-r * 1.5, r * 0.8));
      } else {
        for (let i = 0; i < sides; i++) {
          const a = -Math.PI / 2 + (i * Math.PI * 2) / sides + (sides === 4 ? Math.PI / 4 : 0);
          pts.push(new Phaser.Math.Vector2(Math.cos(a) * r, Math.sin(a) * r));
        }
      }
      g.fillStyle(0xffe58a, 1);
      g.fillPoints(pts, true);
      g.lineStyle(6, COLORS.navy, 1);
      g.strokePoints(pts, true);
      pts.forEach((p, i) => {
        const q = pts[(i + 1) % pts.length];
        const mx = (p.x + q.x) / 2;
        const my = (p.y + q.y) / 2;
        const len = Math.hypot(mx, my) || 1;
        const label = darkTxt(scene, mx + (mx / len) * 26, my + (my / len) * 26, String(i + 1), 26);
        label.setColor('#e0457b');
        c.add(label);
        pop(label, i * 2);
      });
      break;
    }
  }
  return c;
}

type Pop = (obj: Phaser.GameObjects.GameObject & { setScale: (s: number) => unknown }, i: number) => void;

/** Counters arranged in rows of five (like a ten-frame). Crossed-out ones show "take away". */
function drawCounters(scene: Phaser.Scene, c: Phaser.GameObjects.Container, count: number, crossed: number, color: number, left: number, width: number, height: number, pop: Pop, numbered: boolean, numberOffset = 0): void {
  const perRow = count > 10 ? 10 : 5;
  const rows = Math.ceil(count / perRow);
  const size = Math.max(16, Math.min(width / (perRow + 1) - 4, height / Math.max(rows, 1) - 6, 46));
  const gap = size + 6;
  const totalW = Math.min(perRow, count) * gap + (perRow === 10 ? 10 : 0);
  const x0 = left + (width - totalW) / 2 + gap / 2;
  const y0 = -((rows - 1) * gap) / 2;
  for (let i = 0; i < count; i++) {
    const col = i % perRow;
    const row = Math.floor(i / perRow);
    const x = x0 + col * gap + (perRow === 10 && col >= 5 ? 10 : 0);
    const y = y0 + row * gap;
    const isCrossed = i >= count - crossed;
    const dot = scene.add.circle(x, y, size / 2, isCrossed ? GREY : color).setStrokeStyle(3, COLORS.navy);
    c.add(dot);
    pop(dot, i);
    if (numbered && !isCrossed && count <= 20) {
      const n = darkTxt(scene, x, y, String(i + 1 + numberOffset), Math.round(size * 0.5));
      n.setColor('#ffffff');
      c.add(n);
      pop(n, i);
    }
    if (isCrossed) {
      const xg = scene.add.graphics();
      xg.lineStyle(5, 0xe0457b, 1);
      xg.lineBetween(x - size * 0.4, y - size * 0.4, x + size * 0.4, y + size * 0.4);
      xg.lineBetween(x + size * 0.4, y - size * 0.4, x - size * 0.4, y + size * 0.4);
      c.add(xg);
    }
  }
}

/** Tens as tall rods, ones as small cubes, with the number underneath. */
function drawTensOnes(scene: Phaser.Scene, c: Phaser.GameObjects.Container, value: number, cx: number, cy: number, w: number, h: number, pop: Pop, delay: number, showLegend = false): void {
  const tens = Math.floor(value / 10);
  const ones = value % 10;
  const rodW = Math.max(7, Math.min(14, (w * 0.55) / Math.max(tens, 1) - 3));
  const rodH = Math.min(h - 50, 110);
  const cube = Math.max(8, Math.min(14, rodH / 10));
  const onesCols = ones > 5 ? 2 : 1;
  const totalW = tens * (rodW + 3) + 12 + onesCols * (cube + 3);
  let x = cx - totalW / 2;
  const top = cy - rodH / 2 - 16;
  const g = scene.add.graphics();
  c.add(g);
  for (let t = 0; t < tens; t++) {
    g.fillStyle(BLUE, 1).fillRect(x, top, rodW, rodH);
    g.lineStyle(2, COLORS.navy, 1).strokeRect(x, top, rodW, rodH);
    for (let k = 1; k < 10; k++) g.lineBetween(x, top + (rodH / 10) * k, x + rodW, top + (rodH / 10) * k);
    x += rodW + 3;
  }
  x += 12;
  for (let o = 0; o < ones; o++) {
    const col = o % onesCols;
    const row = Math.floor(o / onesCols);
    const ox = x + col * (cube + 3);
    const oy = top + rodH - (row + 1) * (cube + 3) + 3;
    g.fillStyle(ORANGE, 1).fillRect(ox, oy, cube, cube);
    g.lineStyle(2, COLORS.navy, 1).strokeRect(ox, oy, cube, cube);
  }
  const label = darkTxt(scene, cx, top + rodH + 26, String(value), 34);
  c.add(label);
  pop(label, delay);
  if (showLegend) {
    c.add(darkTxt(scene, cx, top - 18, `${tens} tens and ${ones} ones`, 22));
  }
}

function numberLine(scene: Phaser.Scene, c: Phaser.GameObjects.Container, g: Phaser.GameObjects.Graphics, from: number, to: number, w: number, hops: { from: number; to: number; step: number }[], animate: boolean, highlight: number[] = []): void {
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  const span = Math.max(1, hi - lo);
  const left = -w / 2 + 30;
  const right = w / 2 - 30;
  const px = (n: number) => left + ((n - lo) / span) * (right - left);
  const y = 22; // baseline: leaves room above for hop arcs and below for labels inside a 176px panel
  g.lineStyle(5, COLORS.navy, 1);
  g.lineBetween(left - 10, y, right + 10, y);
  // Ticks: every number if few, otherwise every `labelStep`.
  const labelStep = span <= 12 ? 1 : span <= 30 ? 2 : span <= 60 ? 5 : 10;
  for (let n = Math.ceil(lo); n <= hi; n++) {
    const major = n % labelStep === 0 || n === lo || n === hi;
    g.lineBetween(px(n), y - (major ? 12 : 6), px(n), y + (major ? 12 : 6));
    if (major) {
      const isH = highlight.includes(n);
      const spacing = ((right - left) / span) * labelStep;
      const label = darkTxt(scene, px(n), y + 32, isH ? '?' : String(n), Math.round(Math.max(16, Math.min(26, spacing * 0.58))));
      if (isH) label.setColor('#e0457b');
      c.add(label);
    }
  }
  for (const hop of hops) {
    const steps = Math.round(Math.abs(hop.to - hop.from) / Math.abs(hop.step || 1));
    for (let i = 0; i < steps; i++) {
      const a = hop.from + hop.step * i;
      const b = a + hop.step;
      const arc = scene.add.graphics();
      arc.lineStyle(4, 0xe0457b, 1);
      const curve = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(px(a), y - 8), new Phaser.Math.Vector2((px(a) + px(b)) / 2, y - 70), new Phaser.Math.Vector2(px(b), y - 8));
      curve.draw(arc, 24);
      c.add(arc);
      const count = darkTxt(scene, (px(a) + px(b)) / 2, y - 62, String(i + 1), 18);
      count.setColor('#e0457b');
      c.add(count);
      if (animate) {
        arc.setAlpha(0);
        count.setAlpha(0);
        scene.tweens.add({ targets: [arc, count], alpha: 1, delay: 250 + i * 280, duration: 200 });
      }
    }
  }
}
