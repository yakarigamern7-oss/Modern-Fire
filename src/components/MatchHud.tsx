import { useState } from 'react';
import { WEAPONS } from '../game/catalog.ts';
import type { HudSnapshot } from '../game/engine.ts';
import type {
  ChatMessage,
  GameMode,
  KillFeedEntry,
  MatchResultSummary,
} from '../game/types.ts';
import { MessageSquare, Pause, Play, Send, Volume2, VolumeX, RotateCcw } from 'lucide-react';
import { MiniRadar } from './MiniRadar.tsx';

interface MatchHudProps {
  hud: HudSnapshot;
  mode: GameMode;
  killFeed: KillFeedEntry[];
  chat: ChatMessage[];
  paused: boolean;
  muted: boolean;
  result: MatchResultSummary | null;
  touchEnabled: boolean;
  onResume: () => void;
  onToggleMute: () => void;
  onExitLobby: () => void;
  onRematch: () => void;
  onSendChat: (text: string) => void;
  onPickupLoot: () => void;
  onSwitchWeapon: (slot: number) => void;
  onCycleFireMode: () => void;
}

export function MatchHud(props: MatchHudProps) {
  const { hud, mode, killFeed, paused, result } = props;
  const [chatOpen, setChatOpen] = useState(false);
  const [chatText, setChatText] = useState('');

  const weapon = WEAPONS[hud.weaponId];
  const mins = Math.floor(hud.timerSec / 60);
  const secs = String(hud.timerSec % 60).padStart(2, '0');
  const spread = Math.max(6, Math.min(28, hud.spreadPx));

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* Damage Flash */}
      {hud.damageFlash > 0.02 && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `radial-gradient(circle, transparent 52%, rgba(220,38,38,${Math.min(0.55, hud.damageFlash)}) 100%)`,
          }}
        />
      )}

      {/* Sniper / ADS subtle reticle frame */}
      {hud.ads && hud.weaponId === 'm24' && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-72 h-72 rounded-full border-2 border-black/80 shadow-[0_0_0_9999px_rgba(5,8,12,0.88)] relative">
            <div className="absolute left-0 right-0 top-1/2 h-px bg-[#e8a838]/75" />
            <div className="absolute top-0 bottom-0 left-1/2 w-px bg-[#e8a838]/75" />
          </div>
        </div>
      )}

      {/* Dynamic Crosshair */}
      {!paused && !result && (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
          <div className="relative w-16 h-16 flex items-center justify-center">
            <div className="w-1 h-1 rounded-full bg-white/95 shadow-[0_0_2px_#000]" />
            <span className="absolute w-0.5 h-2.5 bg-white/90" style={{ transform: `translateY(-${spread}px)` }} />
            <span className="absolute w-0.5 h-2.5 bg-white/90" style={{ transform: `translateY(${spread}px)` }} />
            <span className="absolute h-0.5 w-2.5 bg-white/90" style={{ transform: `translateX(-${spread}px)` }} />
            <span className="absolute h-0.5 w-2.5 bg-white/90" style={{ transform: `translateX(${spread}px)` }} />

            {hud.hitmarker !== 'none' && (
              <svg viewBox="0 0 28 28" className="w-7 h-7 absolute">
                <path
                  d="M4 4l6 6m14-6l-6 6M4 24l6-6m14 6l-6-6"
                  stroke={hud.hitmarker === 'headshot' ? '#e8a838' : '#ffffff'}
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              </svg>
            )}
          </div>
        </div>
      )}

      {/* Top Center Match Status Bar */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-4 px-4 py-1.5 rounded bg-[#0b0f14]/80 border border-white/12 text-xs font-mono-num">
        {mode === 'team-deathmatch' ? (
          <>
            <span className="text-[#4da6c9] font-semibold">BLU {hud.blueScore}</span>
            <span className="text-slate-300">{mins}:{secs}</span>
            <span className="text-[#e05a47] font-semibold">RED {hud.redScore}</span>
          </>
        ) : (
          <>
            <span className="text-[#e8a838] font-semibold">ALIVE {hud.aliveCount}/{hud.totalCount}</span>
            <span className="text-slate-400">|</span>
            <span className={hud.outsideZone ? 'text-red-400 font-semibold' : 'text-sky-300'}>
              {hud.outsideZone ? 'OUTSIDE ZONE' : hud.zoneShrinking ? `ZONE ${hud.zoneTimer}s` : `NEXT ${hud.zoneTimer}s`}
            </span>
          </>
        )}
        <span className="text-slate-400">|</span>
        <span className="text-slate-200">K {hud.kills}</span>
      </div>

      {/* Top Left Kill Feed & Controls */}
      <div className="absolute top-3 left-3 flex flex-col gap-1.5 max-w-[260px]">
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            onClick={props.onResume}
            className="w-8 h-8 rounded bg-[#0b0f14]/80 border border-white/15 flex items-center justify-center text-slate-200 hover:border-[#e8a838]"
            aria-label="Pause"
          >
            <Pause className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={props.onToggleMute}
            className="w-8 h-8 rounded bg-[#0b0f14]/80 border border-white/15 flex items-center justify-center text-slate-200 hover:border-[#e8a838]"
            aria-label="Mute"
          >
            {props.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setChatOpen((o) => !o)}
            className="w-8 h-8 rounded bg-[#0b0f14]/80 border border-white/15 flex items-center justify-center text-slate-200 hover:border-[#e8a838]"
            aria-label="Chat"
          >
            <MessageSquare className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="space-y-1">
          {killFeed.slice(-4).map((kf) => (
            <div key={kf.id} className="px-2.5 py-1 rounded bg-[#0b0f14]/72 border border-white/8 text-[11px] flex items-center gap-1.5">
              <span className={kf.killerTeam === 'red' ? 'text-[#f87171]' : kf.killerTeam === 'blue' ? 'text-[#7dd3fc]' : 'text-[#e8a838]'}>
                {kf.killerName}
              </span>
              <span className="text-slate-500">
                [{kf.weaponId === 'zone' ? 'ZONE' : kf.weaponId === 'vehicle' ? 'VEHICLE' : kf.headshot ? 'HS' : kf.weaponId.toUpperCase()}]
              </span>
              <span className="text-slate-200 truncate">{kf.victimName}</span>
            </div>
          ))}
        </div>

        {chatOpen && (
          <div className="mt-1 p-2 rounded bg-[#0b0f14]/90 border border-white/15 pointer-events-auto space-y-1.5">
            <div className="max-h-24 overflow-y-auto sp-scroll space-y-0.5 text-[11px]">
              {props.chat.slice(-10).map((m) => (
                <div key={m.id} className="text-slate-200">
                  <span className="text-slate-400">{m.senderName}: </span>
                  {m.text}
                </div>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!chatText.trim()) return;
                props.onSendChat(chatText);
                setChatText('');
              }}
              className="flex gap-1"
            >
              <input
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Message..."
                className="flex-1 px-2 py-1 rounded bg-[#141c26] border border-white/12 text-[11px] text-white focus:outline-none"
              />
              <button type="submit" className="px-2 py-1 rounded bg-[#e8a838] text-[#0b0f14]" aria-label="Send">
                <Send className="w-3 h-3" />
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Top Right Minimap Radar */}
      <div className="absolute top-3 right-3">
        <MiniRadar hud={hud} mode={mode} />
      </div>

      {/* Nearby Loot Prompt */}
      {hud.nearbyLoot && !paused && !result && (
        <button
          type="button"
          onClick={props.onPickupLoot}
          className="absolute left-1/2 bottom-28 -translate-x-1/2 px-4 py-1.5 rounded bg-[#0b0f14]/88 border border-[#e8a838] text-xs text-white font-medium pointer-events-auto"
        >
          Pick up {hud.nearbyLoot} {props.touchEnabled ? '' : '(E)'}
        </button>
      )}

      {/* Bottom Left Health & Armor */}
      {!props.touchEnabled && (
        <div className="absolute bottom-5 left-5 px-4 py-3 rounded bg-[#0b0f14]/80 border border-white/12 w-56 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-mono-num">
            <span className="text-sky-300">ARMOR</span>
            <span className="text-slate-200">{hud.armor}</span>
          </div>
          <div className="h-1.5 bg-white/12 rounded overflow-hidden">
            <div className="h-full bg-[#4da6c9] transition-all duration-100" style={{ width: `${(hud.armor / hud.maxArmor) * 100}%` }} />
          </div>
          <div className="flex items-center justify-between text-xs font-mono-num pt-0.5">
            <span className="text-slate-300">HP</span>
            <span className={hud.hp < 30 ? 'text-red-400 font-bold' : 'text-white font-bold'}>{hud.hp}</span>
          </div>
          <div className="h-2 bg-white/12 rounded overflow-hidden">
            <div
              className={`h-full transition-all duration-100 ${hud.hp < 30 ? 'bg-red-500' : 'bg-[#e8a838]'}`}
              style={{ width: `${(hud.hp / hud.maxHp) * 100}%` }}
            />
          </div>
        </div>
      )}

      {/* Bottom Right Weapon & Ammo */}
      <div className={`absolute ${props.touchEnabled ? 'bottom-3 left-1/2 -translate-x-1/2' : 'bottom-5 right-5'} px-4 py-2.5 rounded bg-[#0b0f14]/80 border border-white/12 min-w-[190px] pointer-events-auto`}>
        <div className="flex items-baseline justify-between gap-4">
          <div>
            <div className="font-display text-sm font-semibold text-white">{weapon.name}</div>
            <button
              type="button"
              onClick={props.onCycleFireMode}
              className="text-[10px] uppercase tracking-wider text-slate-400 hover:text-[#e8a838]"
            >
              {hud.fireMode} {props.touchEnabled ? '' : '(B)'}
            </button>
          </div>
          <div className="font-mono-num text-right">
            <span className={`text-xl font-bold ${hud.ammo === 0 ? 'text-red-400' : 'text-white'}`}>{hud.ammo}</span>
            <span className="text-xs text-slate-400"> / {hud.reserve}</span>
          </div>
        </div>
        {hud.reloading && (
          <div className="mt-1.5 h-1 bg-white/12 rounded overflow-hidden">
            <div className="h-full bg-[#e8a838]" style={{ width: `${hud.reloadProgress * 100}%` }} />
          </div>
        )}
        <div className="mt-1.5 flex gap-1.5">
          {[0, 1].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => props.onSwitchWeapon(s)}
              className="px-2 py-0.5 text-[10px] rounded border border-white/15 text-slate-300 hover:border-[#e8a838]"
            >
              Slot {s + 1}
            </button>
          ))}
        </div>
      </div>

      {/* Subtle Compact Mobile HP Strip */}
      {props.touchEnabled && (
        <div className="absolute top-14 left-3 px-3 py-1 rounded bg-[#0b0f14]/78 border border-white/12 text-[11px] font-mono-num flex gap-3">
          <span className="text-[#e8a838]">HP {hud.hp}</span>
          <span className="text-sky-300">AR {hud.armor}</span>
        </div>
      )}

      {/* Subtle desktop control hint when not pointer-locked */}
      {!props.touchEnabled && !hud.pointerLocked && !paused && !result && (
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 px-3 py-1 rounded bg-[#0b0f14]/82 border border-white/15 text-[11px] text-slate-300">
          Click viewport to lock aim · WASD Move · LMB Fire · RMB ADS · C Crouch · R Reload · Esc Pause
        </div>
      )}

      {/* Pause Modal */}
      {paused && !result && (
        <div className="fixed inset-0 bg-[#070a0e]/75 flex items-center justify-center z-30 pointer-events-auto">
          <div className="w-[320px] p-6 rounded-md bg-[#0f151d] border border-white/15 space-y-4 text-center">
            <h3 className="font-display text-2xl font-bold tracking-wide text-white">Match Paused</h3>
            <p className="text-xs text-slate-400">
              WASD Move · Mouse Aim · LMB Fire · RMB Scope · Space Jump · Shift Sprint · C Crouch · R Reload
            </p>
            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={props.onResume}
                className="w-full py-2.5 rounded bg-[#e8a838] text-[#0b0f14] font-display font-semibold flex items-center justify-center gap-2 hover:brightness-110"
              >
                <Play className="w-4 h-4" /> Resume Match
              </button>
              <button
                type="button"
                onClick={props.onExitLobby}
                className="w-full py-2.5 rounded bg-[#18212c] border border-white/15 text-slate-200 font-medium text-sm hover:border-white/35"
              >
                Return to Lobby
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory / Match Summary Modal */}
      {result && (
        <div className="fixed inset-0 bg-[#070a0e]/82 flex items-center justify-center z-30 pointer-events-auto p-4">
          <div className="w-full max-w-md p-6 rounded-md bg-[#0f151d] border border-white/15 space-y-5">
            <div className="text-center space-y-1">
              <div className={`font-display text-3xl font-bold tracking-wider ${result.victory ? 'text-[#e8a838]' : 'text-red-400'}`}>
                {result.victory ? 'VICTORY' : 'ELIMINATED'}
              </div>
              <div className="text-xs text-slate-400">
                {result.mode === 'battle-royale'
                  ? `Placement #${result.placement} of ${result.totalPlayers}`
                  : `Final Score BLU ${result.blueScore} — RED ${result.redScore}`}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center font-mono-num">
              <div className="p-2.5 rounded bg-[#141c26] border border-white/10">
                <div className="text-lg font-bold text-white">{result.kills}</div>
                <div className="text-[10px] text-slate-400">Kills</div>
              </div>
              <div className="p-2.5 rounded bg-[#141c26] border border-white/10">
                <div className="text-lg font-bold text-white">{result.headshots}</div>
                <div className="text-[10px] text-slate-400">Headshots</div>
              </div>
              <div className="p-2.5 rounded bg-[#141c26] border border-white/10">
                <div className="text-lg font-bold text-white">{result.damage}</div>
                <div className="text-[10px] text-slate-400">Damage</div>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs font-mono-num px-3 py-2 rounded bg-[#141c26] border border-white/10">
              <span className="text-[#e8a838]">+{result.xpEarned} XP</span>
              <span className="text-slate-200">+{result.creditsEarned} CR</span>
              <span className={result.rankDelta >= 0 ? 'text-emerald-400' : 'text-red-400'}>
                {result.rankDelta >= 0 ? `+${result.rankDelta}` : result.rankDelta} RP
              </span>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={props.onRematch}
                className="flex-1 py-2.5 rounded bg-[#e8a838] text-[#0b0f14] font-display font-semibold flex items-center justify-center gap-2 hover:brightness-110"
              >
                <RotateCcw className="w-4 h-4" /> Play Again
              </button>
              <button
                type="button"
                onClick={props.onExitLobby}
                className="flex-1 py-2.5 rounded bg-[#18212c] border border-white/15 text-slate-200 font-medium text-sm hover:border-white/35"
              >
                Lobby
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
