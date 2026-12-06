import React, { useEffect, useRef } from 'react';
import { Minus, Plus } from 'lucide-react';
import ataturkPortrait from '../assets/ataturk.jpg';

const MONO = '"IBM Plex Mono", Consolas, monospace';
const FG = '#e8e6dc';
const FG_DIM = 'rgba(232, 230, 220, 0.55)';
const CYAN = '#46c8e0';
const MAGENTA = '#e050f0';
const AMBER = '#f2a900';
const RED = '#ff3b30';
const GREEN = '#3ccf5a';

const RANGE_RINGS = [50, 100, 150, 200, 250, 300];

/* Text with a dark halo so it stays legible over trails and rings */
function haloText(ctx, text, x, y, color) {
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#0b0c0a';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

export default function TacticalRadarCanvas({
  flightStateRef,
  waypoints,
  onAddWaypoint,
  onClearWaypoints,
  onClearTrajectory,
  zoom,
  onZoomChange,
  geofenceBreached,
  isConnected,
}) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const waypointsRef = useRef(waypoints);
  const zoomRef = useRef(zoom);
  const layoutRef = useRef({ width: 0, height: 0, ppm: 1, cx: 0, cy: 0 });

  useEffect(() => {
    waypointsRef.current = waypoints;
  }, [waypoints]);

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d');
    let animId = 0;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const w = Math.max(100, Math.floor(rect.width));
      const h = Math.max(100, Math.floor(rect.height));
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      layoutRef.current.width = w;
      layoutRef.current.height = h;
    };

    updateSize();
    const resizeObserver = new ResizeObserver(updateSize);
    resizeObserver.observe(container);

    const draw = (nowMs) => {
      const s = flightStateRef.current;
      const { width, height } = layoutRef.current;
      const z = zoomRef.current;

      const ppm = Math.max(0.35, (Math.min(width, height) / 340) * z);
      const cx = width / 2;
      const cy = height / 2;
      layoutRef.current.ppm = ppm;
      layoutRef.current.cx = cx;
      layoutRef.current.cy = cy;

      const toScreen = (wx, wy) => ({ sx: cx + wx * ppm, sy: cy - wy * ppm });

      /* 1. Substrate + 50 m grid */
      ctx.fillStyle = '#0b0c0a';
      ctx.fillRect(0, 0, width, height);

      const step = 50;
      const mx = Math.ceil(width / 2 / ppm / step) * step;
      const my = Math.ceil(height / 2 / ppm / step) * step;
      ctx.lineWidth = 1;
      for (let m = -mx; m <= mx; m += step) {
        const x = Math.round(cx + m * ppm) + 0.5;
        ctx.strokeStyle = m === 0 ? 'rgba(232,230,220,0.12)' : 'rgba(232,230,220,0.045)';
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let m = -my; m <= my; m += step) {
        const y = Math.round(cy - m * ppm) + 0.5;
        ctx.strokeStyle = m === 0 ? 'rgba(232,230,220,0.12)' : 'rgba(232,230,220,0.045)';
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      /* 2. Range rings with labels on the east axis */
      const maxVisible = Math.hypot(width / 2, height / 2) / ppm;
      ctx.font = `500 11px ${MONO}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      for (const r of RANGE_RINGS) {
        if (r > 150 && r > maxVisible) continue;
        ctx.beginPath();
        ctx.arc(cx, cy, r * ppm, 0, Math.PI * 2);
        ctx.strokeStyle = r <= 150 ? 'rgba(232,230,220,0.18)' : 'rgba(232,230,220,0.08)';
        ctx.lineWidth = 1;
        ctx.stroke();
        haloText(ctx, r === 150 ? '150 m' : String(r), cx + r * ppm + 4, cy - 3, FG_DIM);
      }

      // North reference
      ctx.font = `600 13px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      haloText(ctx, 'N', cx, 8, FG);
      ctx.beginPath();
      ctx.moveTo(cx, 26);
      ctx.lineTo(cx - 4, 33);
      ctx.lineTo(cx + 4, 33);
      ctx.closePath();
      ctx.fillStyle = FG;
      ctx.fill();

      /* 3. Geofence: amber caution boundary, solid red flashing at 1 Hz on breach */
      const gfR = s.geofenceRadius * ppm;
      const breached = s.geofenceBreached;
      const flashOn = Math.floor(nowMs / 500) % 2 === 0;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, gfR, 0, Math.PI * 2);
      if (breached) {
        ctx.setLineDash([]);
        ctx.lineWidth = 2;
        ctx.strokeStyle = flashOn ? RED : 'rgba(255,59,48,0.35)';
      } else {
        ctx.setLineDash([8, 6]);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = AMBER;
      }
      ctx.stroke();
      ctx.restore();

      ctx.font = `500 11px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      haloText(ctx, `GEOFENCE ${s.geofenceRadius} m`, cx, cy - gfR - 4, breached ? RED : AMBER);

      /* 4. HOME */
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, 10, 0, Math.PI * 2);
      ctx.fillStyle = '#0b0c0a';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = FG;
      ctx.stroke();
      ctx.fillStyle = FG;
      ctx.font = `600 12px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('H', cx, cy + 0.5);
      ctx.restore();

      /* 5. Waypoints: white planned route */
      const wps = waypointsRef.current;
      if (wps.length > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        for (const wp of wps) {
          const p = toScreen(wp.x, wp.y);
          ctx.lineTo(p.sx, p.sy);
        }
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(232,230,220,0.6)';
        ctx.lineWidth = 1.25;
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.font = `500 11px ${MONO}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        wps.forEach((wp, i) => {
          const p = toScreen(wp.x, wp.y);
          // Diamond, the standard waypoint glyph
          ctx.beginPath();
          ctx.moveTo(p.sx, p.sy - 6);
          ctx.lineTo(p.sx + 6, p.sy);
          ctx.lineTo(p.sx, p.sy + 6);
          ctx.lineTo(p.sx - 6, p.sy);
          ctx.closePath();
          ctx.fillStyle = '#0b0c0a';
          ctx.fill();
          ctx.strokeStyle = FG;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          haloText(ctx, `WP${i + 1}`, p.sx + 10, p.sy, FG);
        });
        ctx.restore();
      }

      /* 6. Flight trail (cyan, no glow) */
      const uav = toScreen(s.x, s.y);
      if (s.trajectory.length > 1) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        s.trajectory.forEach((pt, i) => {
          const p = toScreen(pt.x, pt.y);
          if (i === 0) ctx.moveTo(p.sx, p.sy);
          else ctx.lineTo(p.sx, p.sy);
        });
        ctx.lineTo(uav.sx, uav.sy);
        ctx.strokeStyle = CYAN;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }

      /* 7. Active RTH leg in magenta */
      if (s.armed === 1 && s.rth === 1 && s.distanceToHome > 2) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(uav.sx, uav.sy);
        ctx.lineTo(cx, cy);
        ctx.strokeStyle = MAGENTA;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }

      /* 8. Camera footprint from gimbal angle */
      const fovCenter = ((s.heading + (s.smoothGimbal - 90) - 90) * Math.PI) / 180;
      const half = (22 * Math.PI) / 180;
      const fovLen = Math.min(110, Math.max(46, 60 * Math.sqrt(z)));
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(uav.sx, uav.sy);
      ctx.arc(uav.sx, uav.sy, fovLen, fovCenter - half, fovCenter + half);
      ctx.closePath();
      ctx.fillStyle = 'rgba(232,230,220,0.07)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(232,230,220,0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      /* 9. Own-ship symbol */
      const alarm = s.armed === 1 && (s.geofenceBreached || s.lowBattery);
      const shipColor = alarm ? RED : s.armed === 0 ? FG : s.rth === 1 ? AMBER : GREEN;
      ctx.save();
      ctx.translate(uav.sx, uav.sy);
      ctx.rotate((s.heading * Math.PI) / 180);
      ctx.strokeStyle = 'rgba(232,230,220,0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-8, -8);
      ctx.lineTo(8, 8);
      ctx.moveTo(8, -8);
      ctx.lineTo(-8, 8);
      ctx.stroke();
      for (const [rx, ry] of [[-8, -8], [8, -8], [8, 8], [-8, 8]]) {
        ctx.beginPath();
        ctx.arc(rx, ry, 4, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(232,230,220,0.7)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(6, 6);
      ctx.lineTo(0, 2);
      ctx.lineTo(-6, 6);
      ctx.closePath();
      ctx.fillStyle = shipColor;
      ctx.fill();
      ctx.strokeStyle = '#0b0c0a';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      ctx.font = `500 11px ${MONO}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      haloText(ctx, `${Math.round(s.altitude)} m  ${s.speed.toFixed(1)} m/s`, uav.sx + 16, uav.sy - 12, FG);

      /* 10. Breach warning drawn on the map */
      if (breached && flashOn) {
        const label = 'SINIR İHLALİ';
        ctx.font = `600 15px ${MONO}`;
        const tw = ctx.measureText(label).width + 24;
        ctx.fillStyle = RED;
        ctx.fillRect(cx - tw / 2, 44, tw, 28);
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, cx, 58.5);
      }

      animId = requestAnimationFrame(draw);
    };

    animId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
    };
  }, [flightStateRef]);

  const handleCanvasClick = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const { cx, cy, ppm } = layoutRef.current;
    if (!ppm) return;
    onAddWaypoint?.({
      x: (e.clientX - rect.left - cx) / ppm,
      y: (cy - (e.clientY - rect.top)) / ppm,
    });
  };

  return (
    <div className="flex h-full min-h-[460px] flex-col bg-ink-0">
      {/* Toolbar */}
      <div className="flex h-10 shrink-0 items-stretch border-b border-rule bg-ink-1 text-[13px]">
        <h2 className="flex items-center border-r border-rule px-3 font-semibold text-fg">
          Taktik Harita
        </h2>
        <span className="flex items-center border-r border-rule px-3 text-fg-dim">
          Geofence <span className="num ml-1.5 text-av-amber">{flightStateRef.current?.geofenceRadius ?? 140} m</span>
        </span>
        <span className="flex items-center border-r border-rule px-3 text-fg-dim">
          Görev noktası <span className="num ml-1.5 text-fg">{waypoints.length}</span>
        </span>
        {geofenceBreached && (
          <span className="flex items-center bg-av-red px-3 font-bold text-white">SINIR İHLALİ</span>
        )}

        <div className="flex-1" />

        <div className="flex items-center gap-1 border-l border-rule px-2">
          <button
            type="button"
            aria-label="Uzaklaştır"
            onClick={() => onZoomChange(Math.max(0.5, +(zoom - 0.25).toFixed(2)))}
            className="key h-7 w-7 justify-center px-0"
          >
            <Minus className="h-3.5 w-3.5" strokeWidth={2} />
          </button>
          <button
            type="button"
            onClick={() => onZoomChange(1)}
            title="Ölçeği sıfırla"
            className="num h-7 w-14 text-center text-[12px] text-fg-dim hover:text-fg"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            aria-label="Yakınlaştır"
            onClick={() => onZoomChange(Math.min(2.5, +(zoom + 0.25).toFixed(2)))}
            className="key h-7 w-7 justify-center px-0"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
          </button>
        </div>
        <button
          type="button"
          onClick={onClearTrajectory}
          className="border-l border-rule px-3 text-fg-dim hover:bg-ink-2 hover:text-fg"
        >
          İzi Temizle
        </button>
        {waypoints.length > 0 && (
          <button
            type="button"
            onClick={onClearWaypoints}
            className="border-l border-rule px-3 text-fg-dim hover:bg-ink-2 hover:text-fg"
          >
            Noktaları sil
          </button>
        )}
      </div>

      {/* Canvas */}
      <div ref={containerRef} className="relative min-h-0 flex-1 cursor-crosshair">
        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          className="block h-full w-full"
          aria-label="Taktik harita. Görev noktası eklemek için tıklayın."
        />

        {/* Top-left: Turkish Flag */}
        <figure className="pointer-events-none absolute left-3 top-3 flex flex-col items-center border border-rule bg-ink-1/90 p-1.5">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 -30000 90000 60000"
            className="h-11 w-[66px] border border-rule-strong"
            role="img"
            aria-label="Türk Bayrağı"
          >
            <path fill="#e30a17" d="m0-30000h90000v60000H0z" />
            <path
              fill="#fff"
              d="m41750 0 13568-4408-8386 11541V-7133l8386 11541zm925 8021a15000 15000 0 1 1 0-16042 12000 12000 0 1 0 0 16042z"
            />
          </svg>
          <figcaption className="num mt-1 text-[10px] font-medium tracking-[0.04em] text-fg-dim">
            TÜRKİYE
          </figcaption>
        </figure>

        {/* Top-right: Mustafa Kemal Atatürk */}
        <figure className="pointer-events-none absolute right-3 top-3 flex flex-col items-center border border-rule bg-ink-1/90 p-1.5">
          <img
            src={ataturkPortrait}
            alt="Mustafa Kemal Atatürk"
            className="h-[62px] w-[54px] border border-rule-strong object-cover object-top grayscale contrast-110"
          />
          <figcaption className="num mt-1 text-[10px] font-medium tracking-[0.03em] text-fg-dim">
            M. KEMAL ATATÜRK
          </figcaption>
        </figure>
      </div>

      {/* Footer: legend + keyboard map */}
      <div className="flex min-h-9 shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-t border-rule bg-ink-1 px-3 py-1 text-[12px] text-fg-dim">
        <span className="flex items-center gap-2">
          <span className="h-[2px] w-4 bg-av-cyan" /> Uçuş izi
        </span>
        <span className="flex items-center gap-2">
          <span className="h-[2px] w-4 bg-av-magenta" /> Eve dönüş rotası
        </span>
        <span className="flex items-center gap-2">
          <span className="h-0 w-4 border-t border-dashed border-av-amber" /> Geofence
        </span>
        <span>Haritaya tıklayınca görev noktası eklenir</span>

        {!isConnected && (
          <span className="ml-auto flex items-center gap-1.5">
            <kbd>Space</kbd> ARM
            <kbd className="ml-2">↑</kbd>
            <kbd>↓</kbd> gaz
            <kbd className="ml-2">W</kbd>
            <kbd>S</kbd> burun
            <kbd className="ml-2">A</kbd>
            <kbd>D</kbd> yatış
            <kbd className="ml-2">R</kbd> RTH
          </span>
        )}
      </div>
    </div>
  );
}
