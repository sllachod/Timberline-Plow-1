import React, { useEffect, useRef } from 'react';
import type { RadarSnapshot } from '../game/types';

interface MiniRadarProps {
  radar: RadarSnapshot;
  compact?: boolean;
  className?: string;
}

export const MiniRadar: React.FC<MiniRadarProps> = ({
  radar,
  compact = false,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const size = compact ? 86 : 112;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const px = Math.round(size * dpr);
    if (canvas.width !== px || canvas.height !== px) {
      canvas.width = px;
      canvas.height = px;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);

    // Background plate
    ctx.fillStyle = '#15100c';
    ctx.fillRect(0, 0, size, size);

    const half = size / 2;
    const safeRange = Math.max(8, radar.range);
    const scale = (size * 0.46) / safeRange;

    // Subtle range rings & crosshairs
    ctx.strokeStyle = 'rgba(232, 184, 109, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(half, half, size * 0.24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(half, half, size * 0.44, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(232, 184, 109, 0.1)';
    ctx.beginPath();
    ctx.moveTo(half, 4);
    ctx.lineTo(half, size - 4);
    ctx.moveTo(4, half);
    ctx.lineTo(size - 4, half);
    ctx.stroke();

    const toCanvasX = (wx: number) => half + (wx - radar.centerX) * scale;
    const toCanvasY = (wz: number) => half + (wz - radar.centerZ) * scale;

    // 1. Black ice patches (dark cobalt disc with electric rim)
    for (let i = 0; i < radar.dots.length; i++) {
      const dot = radar.dots[i];
      if (dot.kind !== 'ice') continue;
      const cx = toCanvasX(dot.x);
      const cy = toCanvasY(dot.z);
      if (cx < 2 || cx > size - 2 || cy < 2 || cy > size - 2) continue;
      ctx.fillStyle = 'rgba(30, 58, 138, 0.9)';
      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(cx, cy, compact ? 3.5 : 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 2. Normal snow dots
    ctx.fillStyle = '#e2e8f0';
    const snowDotSize = compact ? 1.8 : 2.2;
    for (let i = 0; i < radar.dots.length; i++) {
      const dot = radar.dots[i];
      if (dot.kind !== 'snow') continue;
      const cx = toCanvasX(dot.x);
      const cy = toCanvasY(dot.z);
      if (cx < 2 || cx > size - 2 || cy < 2 || cy > size - 2) continue;
      ctx.fillRect(cx - snowDotSize * 0.5, cy - snowDotSize * 0.5, snowDotSize, snowDotSize);
    }

    // 3. Hidden snow dots (bright sky cyan)
    ctx.fillStyle = '#38bdf8';
    const hiddenDotSize = compact ? 2.4 : 2.9;
    for (let i = 0; i < radar.dots.length; i++) {
      const dot = radar.dots[i];
      if (dot.kind !== 'hidden') continue;
      const cx = toCanvasX(dot.x);
      const cy = toCanvasY(dot.z);
      if (cx < 2 || cx > size - 2 || cy < 2 || cy > size - 2) continue;
      ctx.fillRect(
        cx - hiddenDotSize * 0.5,
        cy - hiddenDotSize * 0.5,
        hiddenDotSize,
        hiddenDotSize,
      );
    }

    // 4. Express rescue beacon (gold diamond)
    for (let i = 0; i < radar.dots.length; i++) {
      const dot = radar.dots[i];
      if (dot.kind !== 'rescue') continue;
      const cx = Math.max(6, Math.min(size - 6, toCanvasX(dot.x)));
      const cy = Math.max(6, Math.min(size - 6, toCanvasY(dot.z)));
      const r = compact ? 4 : 4.8;
      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = '#fffbeb';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r, cy);
      ctx.lineTo(cx, cy + r);
      ctx.lineTo(cx - r, cy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 5. Player heading marker
    const pxPos = Math.max(6, Math.min(size - 6, toCanvasX(radar.truckX)));
    const pyPos = Math.max(6, Math.min(size - 6, toCanvasY(radar.truckZ)));
    const fx = Math.sin(radar.truckYaw);
    const fz = Math.cos(radar.truckYaw);
    const rx = Math.cos(radar.truckYaw);
    const rz = -Math.sin(radar.truckYaw);

    const tip = compact ? 5.2 : 6.4;
    const tail = compact ? 3.8 : 4.5;
    const wing = compact ? 3.4 : 4.2;

    ctx.fillStyle = '#ef4444';
    ctx.strokeStyle = '#fffbeb';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(pxPos + fx * tip, pyPos + fz * tip);
    ctx.lineTo(pxPos - fx * tail + rx * wing, pyPos - fz * tail + rz * wing);
    ctx.lineTo(pxPos - fx * (tail * 0.45), pyPos - fz * (tail * 0.45));
    ctx.lineTo(pxPos - fx * tail - rx * wing, pyPos - fz * tail - rz * wing);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }, [radar, size, compact]);

  return (
    <div
      data-testid="mini-radar"
      className={`lodge-panel pointer-events-none inline-flex flex-col rounded-xl border p-1.5 text-[#fff8eb] ${className}`}
      aria-label="Radar de nieve restante"
    >
      <div className="mb-1 flex items-center justify-between gap-1.5 px-0.5 text-[9px] font-extrabold uppercase tracking-wider text-[#fde68a]">
        <span>Radar</span>
        {!compact && <span className="text-[8px] font-bold text-[#d6c2a5]">[Tab]</span>}
      </div>
      <canvas
        ref={canvasRef}
        style={{ width: size, height: size }}
        className="block rounded-lg border border-[#8a6d53]/45"
      />
      <div className="mt-1 flex items-center justify-between gap-1 px-0.5 text-[8px] font-bold text-[#e7d8c1]">
        <span className="flex items-center gap-0.5">
          <span className="inline-block h-1.5 w-1.5 rounded-xs bg-[#e2e8f0]" />
          Nieve
        </span>
        <span className="flex items-center gap-0.5">
          <span className="inline-block h-1.5 w-1.5 rounded-xs bg-[#38bdf8]" />
          Oculta
        </span>
        <span className="flex items-center gap-0.5">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#60a5fa]" />
          Hielo
        </span>
      </div>
    </div>
  );
};
