import { useRef, useState } from 'react';
import { Crosshair, RotateCw, ArrowUp, ChevronDown, Target } from 'lucide-react';
import type { TouchHudLayout } from '../game/types.ts';

interface MobileControlsProps {
  layout: TouchHudLayout;
  onInput: (input: {
    moveX?: number;
    moveY?: number;
    lookDx?: number;
    lookDy?: number;
    fire?: boolean;
    ads?: boolean;
    jump?: boolean;
    crouch?: boolean;
    reload?: boolean;
  }) => void;
}

export function MobileControls({ layout, onInput }: MobileControlsProps) {
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyTouchId = useRef<number | null>(null);
  const lookTouchId = useRef<number | null>(null);
  const lookLast = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [knob, setKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [adsOn, setAdsOn] = useState(false);
  const [crouchOn, setCrouchOn] = useState(false);

  const handleJoyStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (joyTouchId.current !== null) return;
    const t = e.changedTouches[0];
    joyTouchId.current = t.identifier;
    updateJoy(t.clientX, t.clientY);
  };

  const handleJoyMove = (e: React.TouchEvent) => {
    e.stopPropagation();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === joyTouchId.current) {
        updateJoy(t.clientX, t.clientY);
      }
    }
  };

  const handleJoyEnd = (e: React.TouchEvent) => {
    e.stopPropagation();
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === joyTouchId.current) {
        joyTouchId.current = null;
        setKnob({ x: 0, y: 0 });
        onInput({ moveX: 0, moveY: 0 });
      }
    }
  };

  const updateJoy = (cx: number, cy: number) => {
    const el = joyBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ox = rect.left + rect.width / 2;
    const oy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.4;
    let dx = cx - ox;
    let dy = cy - oy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });
    onInput({ moveX: dx / maxR, moveY: dy / maxR });
  };

  const handleLookStart = (e: React.TouchEvent) => {
    if (lookTouchId.current !== null) return;
    const t = e.changedTouches[0];
    lookTouchId.current = t.identifier;
    lookLast.current = { x: t.clientX, y: t.clientY };
  };

  const handleLookMove = (e: React.TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === lookTouchId.current) {
        const dx = t.clientX - lookLast.current.x;
        const dy = t.clientY - lookLast.current.y;
        lookLast.current = { x: t.clientX, y: t.clientY };
        onInput({ lookDx: dx, lookDy: dy });
      }
    }
  };

  const handleLookEnd = (e: React.TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === lookTouchId.current) {
        lookTouchId.current = null;
      }
    }
  };

  const btnStyle = (b: { x: number; y: number; scale: number }) => ({
    left: `${b.x}%`,
    top: `${b.y}%`,
    transform: `translate(-50%, -50%) scale(${b.scale})`,
    opacity: layout.opacity,
  });

  return (
    <div className="fixed inset-0 z-20 pointer-events-none touch-none">
      {/* Right half drag-to-look surface */}
      <div
        className="absolute right-0 top-14 bottom-0 w-1/2 pointer-events-auto"
        onTouchStart={handleLookStart}
        onTouchMove={handleLookMove}
        onTouchEnd={handleLookEnd}
        onTouchCancel={handleLookEnd}
      />

      {/* Virtual Joystick */}
      <div
        ref={joyBaseRef}
        onTouchStart={handleJoyStart}
        onTouchMove={handleJoyMove}
        onTouchEnd={handleJoyEnd}
        onTouchCancel={handleJoyEnd}
        style={{ opacity: layout.opacity }}
        className="absolute left-7 bottom-16 w-28 h-28 rounded-full border border-white/25 bg-[#0b0f14]/55 pointer-events-auto flex items-center justify-center"
      >
        <div
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
          className="w-11 h-11 rounded-full bg-[#e8a838]/80 border border-white/60"
        />
      </div>

      {/* Fire button */}
      <button
        type="button"
        style={btnStyle(layout.fire)}
        onTouchStart={(e) => {
          e.stopPropagation();
          onInput({ fire: true });
        }}
        onTouchEnd={(e) => {
          e.stopPropagation();
          onInput({ fire: false });
        }}
        onMouseDown={() => onInput({ fire: true })}
        onMouseUp={() => onInput({ fire: false })}
        className="absolute w-16 h-16 rounded-full bg-[#e8a838]/90 text-[#0b0f14] border-2 border-white/60 flex items-center justify-center pointer-events-auto active:scale-95"
        aria-label="Fire"
      >
        <Crosshair className="w-7 h-7" />
      </button>

      {/* ADS Toggle */}
      <button
        type="button"
        style={btnStyle(layout.ads)}
        onClick={() => {
          const next = !adsOn;
          setAdsOn(next);
          onInput({ ads: next });
        }}
        className={`absolute w-12 h-12 rounded-full border flex items-center justify-center pointer-events-auto ${
          adsOn ? 'bg-[#4da6c9] text-[#0b0f14] border-white' : 'bg-[#0b0f14]/75 text-white border-white/30'
        }`}
        aria-label="Aim"
      >
        <Target className="w-5 h-5" />
      </button>

      {/* Jump */}
      <button
        type="button"
        style={btnStyle(layout.jump)}
        onTouchStart={(e) => {
          e.stopPropagation();
          onInput({ jump: true });
        }}
        onClick={() => onInput({ jump: true })}
        className="absolute w-12 h-12 rounded-full bg-[#0b0f14]/75 text-white border border-white/30 flex items-center justify-center pointer-events-auto active:bg-white/20"
        aria-label="Jump"
      >
        <ArrowUp className="w-5 h-5" />
      </button>

      {/* Crouch Toggle */}
      <button
        type="button"
        style={btnStyle(layout.crouch)}
        onClick={() => {
          const next = !crouchOn;
          setCrouchOn(next);
          onInput({ crouch: next });
        }}
        className={`absolute w-11 h-11 rounded-full border flex items-center justify-center pointer-events-auto ${
          crouchOn ? 'bg-[#e8a838] text-[#0b0f14] border-white' : 'bg-[#0b0f14]/75 text-white border-white/30'
        }`}
        aria-label="Crouch"
      >
        <ChevronDown className="w-5 h-5" />
      </button>

      {/* Reload */}
      <button
        type="button"
        style={btnStyle(layout.reload)}
        onClick={() => onInput({ reload: true })}
        className="absolute w-11 h-11 rounded-full bg-[#0b0f14]/75 text-white border border-white/30 flex items-center justify-center pointer-events-auto active:bg-white/20"
        aria-label="Reload"
      >
        <RotateCw className="w-4 h-4" />
      </button>
    </div>
  );
}
