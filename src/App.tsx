import { useCallback, useEffect, useRef, useState } from 'react';
import { LobbyPanels, type LobbyTab } from './components/LobbyPanels.tsx';
import { MatchHud } from './components/MatchHud.tsx';
import { MobileControls } from './components/MobileControls.tsx';
import { gameAudio } from './game/audio.ts';
import { MAP_LIST, MAPS } from './game/catalog.ts';
import { StrikepointEngine, type HudSnapshot } from './game/engine.ts';
import { mpClient } from './game/network.ts';
import {
  applyMatchResult,
  fetchLeaderboard,
  loadProfile,
  saveProfile,
  syncProfileToServer,
} from './game/storage.ts';
import type {
  ChatMessage,
  GameMode,
  KillFeedEntry,
  LeaderboardEntry,
  MapId,
  MatchResultSummary,
  PlayerProfile,
  RoomSummary,
  TeamSize,
} from './game/types.ts';
import { Volume2, VolumeX } from 'lucide-react';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<StrikepointEngine | null>(null);

  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const profileRef = useRef<PlayerProfile>(profile);
  profileRef.current = profile;

  const [tab, setTab] = useState<LobbyTab>('play');
  const [selectedMode, setSelectedMode] = useState<GameMode>('battle-royale');
  const [selectedMap, setSelectedMap] = useState<MapId>('city');
  const [selectedTeam, setSelectedTeam] = useState<TeamSize>('solo');

  const [inMatch, setInMatch] = useState(false);
  const [paused, setPaused] = useState(false);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [killFeed, setKillFeed] = useState<KillFeedEntry[]>([]);
  const [matchResult, setMatchResult] = useState<MatchResultSummary | null>(null);

  // Multiplayer state
  const [connected, setConnected] = useState(false);
  const [selfId, setSelfId] = useState<string | null>(null);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [activeRoom, setActiveRoom] = useState<RoomSummary | null>(null);
  const [roomHostId, setRoomHostId] = useState<string | null>(null);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const isTouchPlatform =
    typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  const platform = isTouchPlatform ? 'mobile' : 'pc';

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  }, []);

  const handleUpdateProfile = useCallback((next: PlayerProfile) => {
    setProfile(next);
    saveProfile(next);
    engineRef.current?.updateCustomization(next.customization);
    engineRef.current?.applyGraphicsSettings(next.settings);
    mpClient.updateName(next.username);
  }, []);

  const launchMatch = useCallback(
    (opts?: { mode?: GameMode; mapId?: MapId; teamSize?: TeamSize; team?: 'red' | 'blue' | 'solo' }) => {
      const eng = engineRef.current;
      if (!eng) return;
      const mode = opts?.mode ?? selectedMode;
      const mapId = opts?.mapId ?? selectedMap;
      const teamSize = opts?.teamSize ?? selectedTeam;
      setSelectedMode(mode);
      setSelectedMap(mapId);
      setSelectedTeam(teamSize);
      setKillFeed([]);
      setMatchResult(null);
      setPaused(false);
      setInMatch(true);
      eng.startMatch({ mode, mapId, teamSize, team: opts?.team });
    },
    [selectedMode, selectedMap, selectedTeam]
  );

  // Initialize Three.js engine once
  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new StrikepointEngine(
      mountRef.current,
      profileRef.current.customization,
      profileRef.current.settings,
      {
        onHudUpdate: (snap) => setHud(snap),
        onKillFeed: (entry) => setKillFeed((prev) => [...prev.slice(-6), entry]),
        onMatchEnd: (res, lootPicked) => {
          setMatchResult(res);
          setPaused(true);
          const updated = applyMatchResult(profileRef.current, res, lootPicked);
          setProfile(updated);
          syncProfileToServer(updated).then((lb) => {
            if (lb) setLeaderboard(lb);
          });
        },
      }
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Connect real WebSocket multiplayer + load leaderboard
  useEffect(() => {
    fetchLeaderboard().then(setLeaderboard);
    mpClient.setCallbacks({
      onStatusChange: (ok, id) => {
        setConnected(ok);
        if (id) setSelfId(id);
      },
      onRoomsUpdate: (list) => setRooms(list),
      onRoomJoined: (payload) => {
        setActiveRoom(payload.room);
        setRoomHostId(payload.hostId);
        setSelfId(payload.selfId);
        setChat(payload.chat);
        setSelectedMap(payload.room.mapId);
        setSelectedMode(payload.room.mode);
        setSelectedTeam(payload.room.teamSize);
        engineRef.current?.loadMap(payload.room.mapId);
        showToast(`Joined ${payload.room.name} (${payload.room.code})`);
      },
      onPlayerJoined: (p) => {
        engineRef.current?.upsertRemotePlayer(p);
        setActiveRoom((r) => (r ? { ...r, playerCount: r.playerCount + 1 } : r));
      },
      onPlayerLeft: (id) => {
        engineRef.current?.removeRemotePlayer(id);
        setActiveRoom((r) => (r ? { ...r, playerCount: Math.max(1, r.playerCount - 1) } : r));
      },
      onPlayerState: (p) => {
        engineRef.current?.upsertRemotePlayer(p);
      },
      onPlayerShot: ({ shooterId, weaponId, origin, hitPoint }) => {
        engineRef.current?.handleRemoteShot(shooterId, weaponId, origin, hitPoint);
      },
      onPlayerHit: ({ targetId, hp, armor }) => {
        if (targetId === mpClient.selfId) {
          engineRef.current?.applyIncomingHit(hp, armor);
        }
      },
      onPlayerKilled: ({ kill }) => {
        setKillFeed((prev) => [...prev.slice(-6), kill]);
      },
      onMatchStarted: (payload) => {
        const selfP = payload.players.find((p) => p.id === mpClient.selfId);
        launchMatch({
          mode: payload.mode,
          mapId: payload.mapId,
          teamSize: payload.teamSize,
          team: selfP?.team,
        });
        payload.players.forEach((p) => {
          if (p.id !== mpClient.selfId) engineRef.current?.upsertRemotePlayer(p);
        });
      },
      onChatMessage: (message) => setChat((prev) => [...prev.slice(-40), message]),
      onHostChanged: (hid) => setRoomHostId(hid),
      onError: (msg) => showToast(msg),
    });
    mpClient.connect(profileRef.current.username);
    syncProfileToServer(profileRef.current).then((lb) => {
      if (lb) setLeaderboard(lb);
    });

    return () => {
      mpClient.disconnect();
    };
  }, [launchMatch, showToast]);

  // Global keyboard shortcuts (Enter to Play in lobby, Esc to Pause in match)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.code === 'Escape' && inMatch && !matchResult) {
        e.preventDefault();
        setPaused((prev) => {
          const next = !prev;
          engineRef.current?.setPaused(next);
          return next;
        });
      } else if (e.code === 'Enter' && !inMatch && tab === 'play') {
        e.preventDefault();
        gameAudio.unlock();
        launchMatch();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inMatch, matchResult, tab, launchMatch]);

  const handleSelectMap = (m: MapId) => {
    gameAudio.unlock();
    gameAudio.playUiClick();
    setSelectedMap(m);
    engineRef.current?.loadMap(m);
  };

  const handleToggleMute = () => {
    gameAudio.unlock();
    const next = { ...profile, settings: { ...profile.settings, muted: !profile.settings.muted } };
    handleUpdateProfile(next);
  };

  const handleExitLobby = () => {
    engineRef.current?.exitToLobby();
    setInMatch(false);
    setPaused(false);
    setMatchResult(null);
  };

  const activeMapMeta = MAPS[selectedMap];
  const navTabs: { id: LobbyTab; label: string }[] = [
    { id: 'play', label: 'Lobby' },
    { id: 'operators', label: 'Operators' },
    { id: 'armory', label: 'Armory' },
    { id: 'social', label: 'Multiplayer' },
    { id: 'progression', label: 'Progression' },
    { id: 'settings', label: 'Settings' },
  ];

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0b0f14] text-slate-100">
      {/* Isolated Full-Viewport WebGL Container */}
      <div ref={mountRef} className="fixed inset-0 z-0" />

      {/* Toast Notice */}
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-1.5 rounded bg-[#0d131a]/95 border border-[#e8a838]/60 text-xs text-white pointer-events-none">
          {toast}
        </div>
      )}

      {/* LOBBY SHELL */}
      {!inMatch && (
        <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between">
          {/* Sleek Top Navigation Bar (no backdrop-blur over WebGL) */}
          <header className="w-full px-5 md:px-8 h-16 flex items-center justify-between gap-4 bg-gradient-to-b from-[#0b0f14]/90 to-transparent pointer-events-auto">
            {/* Bespoke SVG Brand Lockup */}
            <button
              type="button"
              onClick={() => setTab('play')}
              className="flex items-center gap-2.5 shrink-0 focus:outline-none"
              aria-label="Strikepoint Home"
            >
              <svg width="26" height="26" viewBox="0 0 28 28" fill="none" aria-hidden="true">
                <path d="M14 2L25 8.5V19.5L14 26L3 19.5V8.5L14 2Z" stroke="#e8a838" strokeWidth="2.2" />
                <path d="M14 7V21M7 14H21" stroke="#eef2f6" strokeWidth="1.6" />
                <circle cx="14" cy="14" r="2.6" fill="#e8a838" />
              </svg>
              <span className="font-display text-xl font-bold tracking-[0.14em] text-white whitespace-nowrap">
                STRIKEPOINT
              </span>
            </button>

            {/* Primary Nav Tabs */}
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
              {navTabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    gameAudio.unlock();
                    gameAudio.playUiClick();
                    setTab(t.id);
                  }}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                    tab === t.id
                      ? 'text-[#e8a838] border-[#e8a838]'
                      : 'text-slate-300 border-transparent hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </nav>

            {/* Profile & Audio Trigger */}
            <div className="flex items-center gap-4 shrink-0 text-xs">
              <div className="hidden sm:flex items-center gap-2 font-mono-num text-slate-300 whitespace-nowrap">
                <span>LV {profile.level}</span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="text-[#e8a838]">{profile.rankTier}</span>
              </div>
              <button
                type="button"
                onClick={handleToggleMute}
                className="w-9 h-9 rounded bg-[#141c26]/90 border border-white/15 flex items-center justify-center text-slate-200 hover:border-[#e8a838]"
                aria-label="Toggle Sound"
              >
                {profile.settings.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>
          </header>

          {/* Mobile compact tab strip */}
          <div className="md:hidden fixed top-16 left-0 right-0 px-3 py-1.5 flex gap-1 overflow-x-auto sp-scroll bg-[#0b0f14]/80 pointer-events-auto">
            {navTabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 rounded text-xs whitespace-nowrap shrink-0 ${
                  tab === t.id ? 'bg-[#e8a838] text-[#0b0f14] font-semibold' : 'text-slate-300 bg-[#141c26]/90'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Left Hero Caption on Open Lobby View */}
          {tab === 'play' && (
            <div className="hidden lg:block fixed left-8 bottom-28 max-w-sm space-y-2 pointer-events-none">
              <div className="text-xs text-[#e8a838] font-medium tracking-wider uppercase">
                {activeMapMeta.biome}
              </div>
              <h1 className="font-display text-4xl font-bold text-white tracking-tight text-balance leading-tight">
                {activeMapMeta.name}
              </h1>
              <p className="text-sm text-slate-300/90 leading-relaxed">
                {activeMapMeta.tagline}
              </p>
              <div className="pt-1 text-xs text-slate-400">
                Drag hero to rotate · Press Enter to deploy · PC &amp; Mobile cross-play
              </div>
            </div>
          )}

          {/* Side Drawer Panels for Operators, Armory, Social, Progression, Settings */}
          <LobbyPanels
            tab={tab}
            profile={profile}
            onUpdateProfile={handleUpdateProfile}
            selectedMode={selectedMode}
            selectedMap={selectedMap}
            selectedTeam={selectedTeam}
            onSelectMode={setSelectedMode}
            onSelectMap={handleSelectMap}
            onSelectTeam={setSelectedTeam}
            connected={connected}
            rooms={rooms}
            activeRoom={activeRoom}
            roomHostId={roomHostId}
            selfId={selfId}
            chat={chat}
            leaderboard={leaderboard}
            onMatchmake={() => {
              gameAudio.unlock();
              mpClient.matchmake(selectedMode, selectedMap, selectedTeam, profile.customization, platform);
            }}
            onCreateRoom={(name, isPrivate) => {
              gameAudio.unlock();
              mpClient.createRoom(name, selectedMode, selectedMap, selectedTeam, isPrivate, profile.customization, platform);
            }}
            onJoinRoom={(id) => {
              gameAudio.unlock();
              mpClient.joinRoomById(id, profile.customization, platform);
            }}
            onJoinCode={(code) => {
              gameAudio.unlock();
              if (!code.trim()) return;
              mpClient.joinRoomByCode(code, profile.customization, platform);
            }}
            onLeaveRoom={() => {
              mpClient.leaveRoom();
              setActiveRoom(null);
            }}
            onStartRoomMatch={() => {
              gameAudio.unlock();
              mpClient.startMatch();
            }}
            onSendChat={(txt) => mpClient.sendChat(txt)}
          />

          {/* Bottom Unified Match Launch Dock */}
          <footer className="w-full px-4 md:px-8 pb-5 pt-3 flex items-center justify-center pointer-events-none">
            <div className="pointer-events-auto w-full max-w-[920px] bg-[#0d131a]/92 border border-white/12 rounded-md px-3 py-2.5 flex flex-wrap md:flex-nowrap items-center justify-between gap-2.5">
              {/* Mode Selector */}
              <div className="flex items-center gap-1 p-0.5 bg-[#141c26] rounded border border-white/10 shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedMode('battle-royale')}
                  className={`px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap transition-colors ${
                    selectedMode === 'battle-royale'
                      ? 'bg-[#e8a838] text-[#0b0f14] font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Battle Royale
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedMode('team-deathmatch')}
                  className={`px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap transition-colors ${
                    selectedMode === 'team-deathmatch'
                      ? 'bg-[#e8a838] text-[#0b0f14] font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Team Deathmatch
                </button>
              </div>

              {/* Team Size Selector */}
              <div className="flex items-center gap-1 p-0.5 bg-[#141c26] rounded border border-white/10 shrink-0">
                {(['solo', 'duo', 'squad'] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setSelectedTeam(sz)}
                    className={`px-2.5 py-1.5 rounded text-xs capitalize whitespace-nowrap transition-colors ${
                      selectedTeam === sz
                        ? 'bg-[#4da6c9] text-[#0b0f14] font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>

              {/* Map Picker */}
              <select
                value={selectedMap}
                onChange={(e) => handleSelectMap(e.target.value as MapId)}
                className="flex-1 min-w-[140px] px-3 py-2 rounded bg-[#141c26] border border-white/12 text-xs text-slate-100 focus:outline-none focus:border-[#e8a838]"
                aria-label="Select Map"
              >
                {MAP_LIST.map((m) => (
                  <option key={m.id} value={m.id} className="bg-[#0d131a]">
                    {m.name}
                  </option>
                ))}
              </select>

              {/* Primary Deploy CTA */}
              <button
                type="button"
                onClick={() => {
                  gameAudio.unlock();
                  launchMatch();
                }}
                className="px-7 py-2 rounded bg-[#e8a838] text-[#0b0f14] font-display text-sm font-bold tracking-wider uppercase whitespace-nowrap shrink-0 hover:brightness-110 transition-all"
              >
                Play
              </button>
            </div>
          </footer>
        </div>
      )}

      {/* IN-MATCH HUD & TOUCH CONTROLS */}
      {inMatch && hud && (
        <>
          <MatchHud
            hud={hud}
            mode={selectedMode}
            killFeed={killFeed}
            chat={chat}
            paused={paused}
            muted={profile.settings.muted}
            result={matchResult}
            touchEnabled={profile.settings.forceTouchControls}
            onResume={() => {
              const next = !paused;
              setPaused(next);
              engineRef.current?.setPaused(next);
            }}
            onToggleMute={handleToggleMute}
            onExitLobby={handleExitLobby}
            onRematch={() => launchMatch()}
            onSendChat={(txt) => mpClient.sendChat(txt)}
            onPickupLoot={() => engineRef.current?.interactPickup()}
            onSwitchWeapon={(slot) => engineRef.current?.switchWeaponSlot(slot)}
            onCycleFireMode={() => engineRef.current?.cycleFireMode()}
          />
          {profile.settings.forceTouchControls && !paused && !matchResult && (
            <MobileControls
              layout={profile.settings.touchLayout}
              onInput={(inp) => engineRef.current?.setTouchInput(inp)}
            />
          )}
        </>
      )}
    </div>
  );
}
