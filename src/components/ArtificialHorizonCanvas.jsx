import React, { useEffect, useRef } from 'react';
import { wrapDeg } from '../engine/flightPhysics';

/*
  Primary Flight Display.
  Modelled on glass-cockpit PFDs: flat sky/ground, white symbology,
  yellow own-aircraft symbol, speed tape left, altitude tape right,
  heading tape on top (compass-card numbering: 3, 6, 12 …).
*/

const SKY = '#2b67a3';
const GROUND = '#6a4322';
const WHITE = '#f4f2ea';
const YELLOW = '#ffd21f';
const TAPE_BG = 'rgba(11, 12, 10, 0.72)';
const MONO = '"IBM Plex Mono", Consolas, monospace';

function drawValueBox(ctx, x, y, w, h, text, side) {
  // Box with a pointer notch toward the tape centre line
  const notch = 7;
  ctx.beginPath();
  if (side === 'right') {
    // pointer on the right edge (speed tape)
    ctx.moveTo(x, y - h / 2);
    ctx.lineTo(x + w, y - h / 2);
    ctx.lineTo(x + w, y - notch);
    ctx.lineTo(x + w + notch, y);
    ctx.lineTo(x + w, y + notch);
    ctx.lineTo(x + w, y + h / 2);
    ctx.lineTo(x, y + h / 2);
  } else {
    // pointer on the left edge (altitude tape)
    ctx.moveTo(x + w, y - h / 2);
    ctx.lineTo(x, y - h / 2);
    ctx.lineTo(x, y - notch);
    ctx.lineTo(x - notch, y);
    ctx.lineTo(x, y + notch);
    ctx.lineTo(x, y + h / 2);
    ctx.lineTo(x + w, y + h / 2);
  }
  ctx.closePath();
  ctx.fillStyle = '#000';
  ctx.fill();
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = WHITE;
  ctx.font = `600 16px ${MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + w / 2, y + 1);
}

function drawTape(ctx, { x, top, w, h, value, unitStep, labelEvery, range, side, unit, minValue = 0, format }) {
  const cy = top + h / 2;
  const pxPerUnit = h / (range * 2);

  ctx.save();
  ctx.fillStyle = TAPE_BG;
  ctx.fillRect(x, top, w, h);
  ctx.beginPath();
  ctx.rect(x, top, w, h);
  ctx.clip();

  const start = Math.floor((value - range) / unitStep) * unitStep;
  const end = Math.ceil((value + range) / unitStep) * unitStep;

  ctx.strokeStyle = WHITE;
  ctx.fillStyle = WHITE;
  ctx.lineWidth = 1.5;
  ctx.font = `500 13px ${MONO}`;
  ctx.textBaseline = 'middle';

  for (let v = start; v <= end; v += unitStep) {
    if (v < minValue) continue;
    const y = cy - (v - value) * pxPerUnit;
    const isLabel = Math.abs(v % labelEvery) < 1e-6;
    const tick = isLabel ? 10 : 5;
    ctx.beginPath();
    if (side === 'left') {
      // speed tape: ticks on the right edge
      ctx.moveTo(x + w, y);
      ctx.lineTo(x + w - tick, y);
    } else {
      ctx.moveTo(x, y);
      ctx.lineTo(x + tick, y);
    }
    ctx.stroke();

    if (isLabel) {
      if (side === 'left') {
        ctx.textAlign = 'right';
        ctx.fillText(String(v), x + w - 14, y);
      } else {
        ctx.textAlign = 'left';
        ctx.fillText(String(v), x + 14, y);
      }
    }
  }
  ctx.restore();

  // Unit caption above tape
  ctx.fillStyle = 'rgba(244, 242, 234, 0.7)';
  ctx.font = `500 11px ${MONO}`;
  ctx.textAlign = side === 'left' ? 'left' : 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillText(unit, side === 'left' ? x + 2 : x + w - 2, top - 3);

  // Current value box
  const boxW = w - 6;
  if (side === 'left') {
    drawValueBox(ctx, x - 1, cy, boxW, 26, format(value), 'right');
  } else {
    drawValueBox(ctx, x + 7, cy, boxW, 26, format(value), 'left');
  }
}

export default function ArtificialHorizonCanvas({ flightStateRef }) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d');
    let animId = 0;
    let dims = { width: 400, height: 300 };

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const w = Math.max(240, Math.floor(rect.width));
      const h = Math.max(200, Math.floor(rect.height));
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      dims = { width: w, height: h };
    };

    updateSize();
    const resizeObserver = new ResizeObserver(updateSize);
    resizeObserver.observe(container);

    const draw = () => {
      const s = flightStateRef.current;
      const { width, height } = dims;
      const tapeH = 32;
      const attTop = tapeH;
      const attH = height - tapeH;
      const cx = width / 2;
      const cy = attTop + attH / 2 + 6;

      ctx.clearRect(0, 0, width, height);

      /* ---------- 1. Attitude: sky, ground, pitch ladder ---------- */
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, attTop, width, attH);
      ctx.clip();

      const pxPerDeg = attH / 52;
      const diag = Math.hypot(width, attH) * 1.5;

      ctx.translate(cx, cy);
      ctx.rotate((-s.hudRoll * Math.PI) / 180);
      ctx.translate(0, s.hudPitch * pxPerDeg);

      ctx.fillStyle = SKY;
      ctx.fillRect(-diag, -diag, diag * 2, diag);
      ctx.fillStyle = GROUND;
      ctx.fillRect(-diag, 0, diag * 2, diag);

      ctx.strokeStyle = WHITE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-diag, 0);
      ctx.lineTo(diag, 0);
      ctx.stroke();

      ctx.font = `500 12px ${MONO}`;
      ctx.textBaseline = 'middle';
      ctx.fillStyle = WHITE;
      ctx.lineWidth = 1.5;
      for (let deg = -30; deg <= 30; deg += 2.5) {
        if (deg === 0) continue;
        if (Math.abs(deg - s.hudPitch) > 17) continue; // ladder window like a real PFD
        const y = -deg * pxPerDeg;
        const isTen = deg % 10 === 0;
        const isFive = deg % 5 === 0;
        const half = isTen ? 46 : isFive ? 26 : 10;
        ctx.beginPath();
        ctx.moveTo(-half, y);
        ctx.lineTo(half, y);
        ctx.stroke();
        if (isTen) {
          const label = String(Math.abs(deg));
          ctx.textAlign = 'right';
          ctx.fillText(label, -half - 6, y);
          ctx.textAlign = 'left';
          ctx.fillText(label, half + 6, y);
        }
      }
      ctx.restore();

      /* ---------- 2. Roll scale (fixed) + sky pointer (moves) ---------- */
      const r = Math.min(attH * 0.4, width * 0.28);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = WHITE;
      ctx.fillStyle = WHITE;
      ctx.lineWidth = 1.5;

      ctx.beginPath();
      ctx.arc(0, 0, r, (-150 * Math.PI) / 180, (-30 * Math.PI) / 180);
      ctx.stroke();

      for (const d of [-60, -45, -30, -20, -10, 10, 20, 30, 45, 60]) {
        const a = ((d - 90) * Math.PI) / 180;
        const len = Math.abs(d) === 30 || Math.abs(d) === 60 ? 12 : 7;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        ctx.lineTo(Math.cos(a) * (r + len), Math.sin(a) * (r + len));
        ctx.stroke();
      }
      // Zero index: fixed downward triangle above the arc
      ctx.beginPath();
      ctx.moveTo(0, -r - 1);
      ctx.lineTo(-7, -r - 11);
      ctx.lineTo(7, -r - 11);
      ctx.closePath();
      ctx.fill();

      // Sky pointer rotates with the horizon
      ctx.rotate((-s.hudRoll * Math.PI) / 180);
      ctx.beginPath();
      ctx.moveTo(0, -r + 1);
      ctx.lineTo(-7, -r + 12);
      ctx.lineTo(7, -r + 12);
      ctx.closePath();
      ctx.fillStyle = YELLOW;
      ctx.fill();
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      /* ---------- 3. Own-aircraft symbol (fixed) ---------- */
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = YELLOW;
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 1.25;
      const wing = (dir) => {
        ctx.beginPath();
        ctx.moveTo(dir * 78, -3);
        ctx.lineTo(dir * 26, -3);
        ctx.lineTo(dir * 26, 12);
        ctx.lineTo(dir * 20, 12);
        ctx.lineTo(dir * 20, 3);
        ctx.lineTo(dir * 78, 3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      };
      wing(-1);
      wing(1);
      ctx.fillRect(-4, -4, 8, 8);
      ctx.strokeRect(-4, -4, 8, 8);
      ctx.restore();

      /* ---------- 4. Speed and altitude tapes ---------- */
      const tapeTop = attTop + 24;
      const tapeHeight = attH - 48;
      drawTape(ctx, {
        x: 10,
        top: tapeTop,
        w: 62,
        h: tapeHeight,
        value: s.speed,
        unitStep: 1,
        labelEvery: 5,
        range: 9,
        side: 'left',
        unit: 'HIZ m/s',
        format: (v) => v.toFixed(1),
      });
      drawTape(ctx, {
        x: width - 72,
        top: tapeTop,
        w: 62,
        h: tapeHeight,
        value: s.altitude,
        unitStep: 5,
        labelEvery: 10,
        range: 35,
        side: 'right',
        unit: 'İRT m',
        format: (v) => v.toFixed(0),
      });

      // Vertical speed under altitude tape
      const vs = s.verticalSpeed;
      ctx.font = `500 12px ${MONO}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillStyle = Math.abs(vs) > 0.2 ? WHITE : 'rgba(244,242,234,0.55)';
      ctx.fillText(`VS ${vs >= 0 ? '+' : '−'}${Math.abs(vs).toFixed(1)}`, width - 12, tapeTop + tapeHeight + 5);

      /* ---------- 5. Heading tape ---------- */
      ctx.save();
      ctx.fillStyle = '#0b0c0a';
      ctx.fillRect(0, 0, width, tapeH);
      ctx.beginPath();
      ctx.rect(0, 0, width, tapeH);
      ctx.clip();

      const hdg = wrapDeg(s.heading);
      const pxPerHdg = width / 100;
      const start = Math.floor((hdg - 55) / 5) * 5;
      const end = Math.ceil((hdg + 55) / 5) * 5;
      ctx.strokeStyle = WHITE;
      ctx.fillStyle = WHITE;
      ctx.lineWidth = 1.5;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let d = start; d <= end; d += 5) {
        const x = cx + (d - hdg) * pxPerHdg;
        const n = wrapDeg(d);
        const major = n % 10 === 0;
        ctx.beginPath();
        ctx.moveTo(x, tapeH);
        ctx.lineTo(x, tapeH - (major ? 9 : 5));
        ctx.stroke();
        if (n % 30 === 0) {
          const card = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[n];
          ctx.font = card ? `600 14px ${MONO}` : `500 12px ${MONO}`;
          ctx.fillText(card || String(n).padStart(3, '0'), x, 12);
        }
      }
      ctx.restore();

      // Heading readout box
      ctx.fillStyle = '#000';
      ctx.fillRect(cx - 26, 2, 52, 21);
      ctx.strokeStyle = WHITE;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cx - 26, 2, 52, 21);
      ctx.beginPath();
      ctx.moveTo(cx - 5, 23);
      ctx.lineTo(cx + 5, 23);
      ctx.lineTo(cx, 30);
      ctx.closePath();
      ctx.fillStyle = WHITE;
      ctx.fill();
      ctx.font = `600 14px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(Math.round(hdg) % 360).padStart(3, '0'), cx, 13);

      ctx.strokeStyle = '#2a2b26';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, tapeH + 0.5);
      ctx.lineTo(width, tapeH + 0.5);
      ctx.stroke();

      animId = requestAnimationFrame(draw);
    };

    animId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
    };
  }, [flightStateRef]);

  return (
    <div
      ref={containerRef}
      className="relative h-[clamp(210px,30vh,290px)] w-full shrink-0 overflow-hidden bg-ink-0"
      role="img"
      aria-label="Suni ufuk göstergesi"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
