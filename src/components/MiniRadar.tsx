import { useEffect, useRef } from 'react';
import type { HudSnapshot } from '../game/engine.ts';
import type { GameMode } from '../game/types.ts';

interface MiniRadarProps {
  hud: HudSnapshot;
  mode: GameMode;
}

export function MiniRadar({ hud, mode }: MiniRadarProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const size = 128;
    const half = size / 2;
    const scale = 0.85; // px per meter

    ctx.clearRect(0, 0, size, size);

    // Circular radar mask
    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = 'rgba(11, 15, 20, 0.84)';
    ctx.fillRect(0, 0, size, size);

    // Crosshair rings
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(half, half, half * 0.48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(half, 0);
    ctx.lineTo(half, size);
    ctx.moveTo(0, half);
    ctx.lineTo(size, half);
    ctx.stroke();

    // Rotate relative to player yaw so forward is always UP
    const cosY = Math.cos(hud.yaw);
    const sinY = Math.sin(hud.yaw);
    const toRadar = (wx: number, wz: number) => {
      const dx = wx - hud.playerX;
      const dz = wz - hud.playerZ;
      const rx = dx * cosY - dz * sinY;
      const rz = dx * sinY + dz * cosY;
      return {
        x: half + rx * scale,
        y: half + rz * scale,
      };
    };

    // Battle Royale safe zone ring
    if (mode === 'battle-royale') {
      const zc = toRadar(hud.zone.cx, hud.zone.cz);
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(zc.x, zc.y, hud.zone.radius * scale, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Units (teammates + nearby enemies)
    for (const u of hud.radarUnits) {
      if (u.self) continue;
      const d = Math.hypot(u.x - hud.playerX, u.z - hud.playerZ);
      const isAlly = mode === 'team-deathmatch' && u.team === hud.playerTeam;
      if (!isAlly && d > 48) continue;
      const p = toRadar(u.x, u.z);
      ctx.fillStyle = isAlly ? '#4da6c9' : '#e05a47';
      ctx.beginPath();
      ctx.arc(p.x, p.y, isAlly ? 3 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Self arrow at center
    ctx.fillStyle = '#e8a838';
    ctx.beginPath();
    ctx.moveTo(half, half - 6);
    ctx.lineTo(half - 4.5, half + 4.5);
    ctx.lineTo(half, half + 2);
    ctx.lineTo(half + 4.5, half + 4.5);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    // Outer hairline ring
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.stroke();
  }, [hud, mode]);

  return (
    <canvas
      ref={ref}
      width={128}
      height={128}
      className="w-28 h-28 md:w-32 md:h-32 pointer-events-none"
    />
  );
}
