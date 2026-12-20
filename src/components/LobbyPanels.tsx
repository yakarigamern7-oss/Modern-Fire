import { useState } from 'react';
import {
  ACCESSORIES,
  ANIMS,
  CHARACTERS,
  HAIRS,
  MAP_LIST,
  OPTICS,
  OUTFITS,
  RANK_TIERS,
  SEASON_REWARDS,
  WEAPON_LIST,
  WEAPON_SKINS,
  levelFromXp,
} from '../game/catalog.ts';
import type {
  ChatMessage,
  GameMode,
  GameSettings,
  LeaderboardEntry,
  MapId,
  PlayerProfile,
  RoomSummary,
  TeamSize,
  WeaponId,
} from '../game/types.ts';
import {
  Check,
  Lock,
  Maximize2,
  Send,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';

export type LobbyTab = 'play' | 'operators' | 'armory' | 'social' | 'progression' | 'settings';

interface LobbyPanelProps {
  tab: LobbyTab;
  profile: PlayerProfile;
  onUpdateProfile: (next: PlayerProfile) => void;
  selectedMode: GameMode;
  selectedMap: MapId;
  selectedTeam: TeamSize;
  onSelectMode: (m: GameMode) => void;
  onSelectMap: (m: MapId) => void;
  onSelectTeam: (t: TeamSize) => void;
  connected: boolean;
  rooms: RoomSummary[];
  activeRoom: RoomSummary | null;
  roomHostId: string | null;
  selfId: string | null;
  chat: ChatMessage[];
  leaderboard: LeaderboardEntry[];
  onMatchmake: () => void;
  onCreateRoom: (name: string, isPrivate: boolean) => void;
  onJoinRoom: (roomId: string) => void;
  onJoinCode: (code: string) => void;
  onLeaveRoom: () => void;
  onStartRoomMatch: () => void;
  onSendChat: (text: string) => void;
}

export function LobbyPanels(props: LobbyPanelProps) {
  const { tab, profile, onUpdateProfile } = props;
  const [armorySlot, setArmorySlot] = useState<WeaponId>(profile.customization.primaryWeapon);
  const [roomNameInput, setRoomNameInput] = useState('');
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [friendNameInput, setFriendNameInput] = useState('');
  const [progView, setProgView] = useState<'missions' | 'season' | 'leaderboard'>('missions');

  if (tab === 'play') return null;

  const updateSettings = (patch: Partial<GameSettings>) => {
    onUpdateProfile({
      ...profile,
      settings: { ...profile.settings, ...patch },
    });
  };

  const updateCustom = (patch: Partial<PlayerProfile['customization']>) => {
    onUpdateProfile({
      ...profile,
      customization: { ...profile.customization, ...patch },
    });
  };

  const xpInfo = levelFromXp(profile.xp);
  const rankMeta = RANK_TIERS.find((r) => r.name === profile.rankTier) || RANK_TIERS[0];

  const handleToggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  return (
    <aside className="fixed right-4 top-20 bottom-24 w-[min(420px,calc(100vw-2rem))] bg-[#0d131a]/92 border border-white/12 rounded-md flex flex-col overflow-hidden z-20 pointer-events-auto">
      <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
        <h2 className="font-display text-lg font-semibold tracking-wide text-slate-100">
          {tab === 'operators'
            ? 'Operators & Appearance'
            : tab === 'armory'
            ? 'Armory & Skins'
            : tab === 'social'
            ? 'Multiplayer & Friends'
            : tab === 'progression'
            ? 'Rank, Missions & Rewards'
            : 'Settings & Optimization'}
        </h2>
        <span className="font-mono-num text-xs text-[#e8a838]">
          {profile.credits} CR
        </span>
      </div>

      <div className="flex-1 overflow-y-auto sp-scroll p-5 space-y-5 text-sm">
        {/* OPERATORS */}
        {tab === 'operators' && (
          <>
            <div>
              <div className="text-xs text-slate-400 mb-2">Operator Callsign</div>
              <input
                value={profile.username}
                onChange={(e) => onUpdateProfile({ ...profile, username: e.target.value.slice(0, 18) })}
                className="w-full px-3 py-2 rounded bg-[#141c26] border border-white/12 text-slate-100 text-sm focus:outline-none focus:border-[#e8a838]"
                placeholder="Enter callsign"
              />
            </div>

            <div>
              <div className="text-xs text-slate-400 mb-2">Select Character</div>
              <div className="grid grid-cols-2 gap-2">
                {CHARACTERS.map((c) => {
                  const active = profile.customization.characterId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => updateCustom({ characterId: c.id })}
                      className={`text-left p-2.5 rounded border transition-colors ${
                        active
                          ? 'bg-[#e8a838]/15 border-[#e8a838] text-white'
                          : 'bg-[#141c26] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div className="font-display font-semibold text-sm">{c.name}</div>
                      <div className="text-[11px] text-slate-400">{c.role}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-xs text-slate-400 mb-2">Outfit</div>
              <div className="grid grid-cols-2 gap-2">
                {OUTFITS.map((o) => {
                  const unlocked = profile.unlockedOutfits.includes(o.id);
                  const active = profile.customization.outfitId === o.id;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => {
                        if (unlocked) {
                          updateCustom({ outfitId: o.id });
                        } else if (profile.credits >= o.cost) {
                          onUpdateProfile({
                            ...profile,
                            credits: profile.credits - o.cost,
                            unlockedOutfits: [...profile.unlockedOutfits, o.id],
                            customization: { ...profile.customization, outfitId: o.id },
                          });
                        }
                      }}
                      className={`text-left p-2.5 rounded border transition-colors ${
                        active
                          ? 'bg-[#e8a838]/15 border-[#e8a838] text-white'
                          : 'bg-[#141c26] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-medium text-xs truncate">{o.name}</span>
                        {!unlocked && <Lock className="w-3 h-3 text-slate-400 shrink-0" />}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono-num">
                        {unlocked ? (active ? 'Equipped' : 'Owned') : `${o.cost} CR`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-xs text-slate-400 mb-2">Headgear & Hairstyle</div>
              <div className="grid grid-cols-2 gap-2">
                {HAIRS.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => updateCustom({ hairId: h.id })}
                    className={`px-3 py-2 rounded border text-xs text-left transition-colors ${
                      profile.customization.hairId === h.id
                        ? 'bg-[#e8a838]/15 border-[#e8a838] text-white'
                        : 'bg-[#141c26] border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {h.name}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs text-slate-400 mb-2">Tactical Accessory</div>
              <div className="grid grid-cols-2 gap-2">
                {ACCESSORIES.map((a) => {
                  const unlocked = profile.unlockedAccessories.includes(a.id);
                  const active = profile.customization.accessoryId === a.id;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => {
                        if (unlocked) {
                          updateCustom({ accessoryId: a.id });
                        } else if (profile.credits >= a.cost) {
                          onUpdateProfile({
                            ...profile,
                            credits: profile.credits - a.cost,
                            unlockedAccessories: [...profile.unlockedAccessories, a.id],
                            customization: { ...profile.customization, accessoryId: a.id },
                          });
                        }
                      }}
                      className={`px-3 py-2 rounded border text-xs text-left transition-colors ${
                        active
                          ? 'bg-[#e8a838]/15 border-[#e8a838] text-white'
                          : 'bg-[#141c26] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate">{a.name}</span>
                        {!unlocked && <span className="font-mono-num text-[10px] text-slate-400">{a.cost}</span>}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-xs text-slate-400 mb-2">Lobby Stance</div>
              <div className="flex gap-2">
                {ANIMS.map((an) => (
                  <button
                    key={an.id}
                    type="button"
                    onClick={() => updateCustom({ animId: an.id })}
                    className={`flex-1 py-2 px-2 rounded border text-xs transition-colors whitespace-nowrap ${
                      profile.customization.animId === an.id
                        ? 'bg-[#e8a838]/15 border-[#e8a838] text-white'
                        : 'bg-[#141c26] border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {an.name}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {/* ARMORY */}
        {tab === 'armory' && (
          <>
            <div className="space-y-1.5">
              <div className="text-xs text-slate-400 mb-2">Weapons Catalog</div>
              {WEAPON_LIST.map((w) => {
                const isPrimary = profile.customization.primaryWeapon === w.id;
                const isSecondary = profile.customization.secondaryWeapon === w.id;
                const selected = armorySlot === w.id;
                return (
                  <div
                    key={w.id}
                    onClick={() => setArmorySlot(w.id)}
                    className={`p-3 rounded border cursor-pointer transition-colors ${
                      selected
                        ? 'bg-[#e8a838]/12 border-[#e8a838]'
                        : 'bg-[#141c26] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-display font-semibold text-sm text-white">{w.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {w.category} · {w.fireModes.join(' / ')}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateCustom({ primaryWeapon: w.id });
                          }}
                          className={`px-2 py-1 text-[11px] rounded border whitespace-nowrap ${
                            isPrimary
                              ? 'bg-[#e8a838] text-[#0b0f14] border-[#e8a838] font-semibold'
                              : 'border-white/15 text-slate-300 hover:border-white/35'
                          }`}
                        >
                          {isPrimary ? 'Primary' : 'Set 1'}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateCustom({ secondaryWeapon: w.id });
                          }}
                          className={`px-2 py-1 text-[11px] rounded border whitespace-nowrap ${
                            isSecondary
                              ? 'bg-[#4da6c9] text-[#0b0f14] border-[#4da6c9] font-semibold'
                              : 'border-white/15 text-slate-300 hover:border-white/35'
                          }`}
                        >
                          {isSecondary ? 'Sidearm' : 'Set 2'}
                        </button>
                      </div>
                    </div>

                    <div className="mt-2.5 grid grid-cols-3 gap-2 text-[11px] text-slate-300 font-mono-num">
                      <div>DMG {w.damage}{w.pellets > 1 ? `x${w.pellets}` : ''}</div>
                      <div>RPM {w.rpm}</div>
                      <div>MAG {w.magSize}</div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div>
              <div className="text-xs text-slate-400 mb-2">Optic Attachment ({armorySlot.toUpperCase()})</div>
              <div className="grid grid-cols-2 gap-2">
                {OPTICS.map((op) => {
                  const active = profile.customization.weaponOptics[armorySlot] === op.id;
                  return (
                    <button
                      key={op.id}
                      type="button"
                      onClick={() =>
                        updateCustom({
                          weaponOptics: { ...profile.customization.weaponOptics, [armorySlot]: op.id },
                        })
                      }
                      className={`px-3 py-2 rounded border text-xs text-left ${
                        active
                          ? 'bg-[#e8a838]/15 border-[#e8a838] text-white'
                          : 'bg-[#141c26] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      {op.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-xs text-slate-400 mb-2">Cosmetic Finish</div>
              <div className="grid grid-cols-2 gap-2">
                {WEAPON_SKINS.map((sk) => {
                  const unlocked = profile.unlockedSkins.includes(sk.id);
                  const active = profile.customization.weaponSkins[armorySlot] === sk.id;
                  return (
                    <button
                      key={sk.id}
                      type="button"
                      onClick={() => {
                        if (unlocked) {
                          updateCustom({
                            weaponSkins: { ...profile.customization.weaponSkins, [armorySlot]: sk.id },
                          });
                        } else if (profile.credits >= sk.cost) {
                          onUpdateProfile({
                            ...profile,
                            credits: profile.credits - sk.cost,
                            unlockedSkins: [...profile.unlockedSkins, sk.id],
                            customization: {
                              ...profile.customization,
                              weaponSkins: { ...profile.customization.weaponSkins, [armorySlot]: sk.id },
                            },
                          });
                        }
                      }}
                      className={`px-3 py-2 rounded border text-xs text-left flex items-center justify-between ${
                        active
                          ? 'bg-[#e8a838]/15 border-[#e8a838] text-white'
                          : 'bg-[#141c26] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <span className="truncate">{sk.name}</span>
                      <span className="font-mono-num text-[10px] text-slate-400">
                        {unlocked ? (active ? <Check className="w-3.5 h-3.5 text-[#e8a838]" /> : '') : `${sk.cost}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {/* SOCIAL & MULTIPLAYER */}
        {tab === 'social' && (
          <>
            <div className="flex items-center justify-between text-xs border-b border-white/10 pb-3">
              <span className="text-slate-300">
                Cross-Platform Server: {props.connected ? 'Connected' : 'Reconnecting'}
              </span>
              <span className="text-slate-400 font-mono-num">PC · iOS · Android</span>
            </div>

            {props.activeRoom ? (
              <div className="p-3.5 rounded bg-[#141c26] border border-[#e8a838]/40 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-display font-semibold text-white">{props.activeRoom.name}</div>
                    <div className="text-xs text-slate-400 font-mono-num">
                      Code: {props.activeRoom.code} · {props.activeRoom.playerCount}/{props.activeRoom.maxPlayers} players
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={props.onLeaveRoom}
                    className="px-2.5 py-1 text-xs rounded border border-white/15 text-slate-300 hover:border-red-400 hover:text-red-300"
                  >
                    Leave
                  </button>
                </div>

                {props.roomHostId === props.selfId && (
                  <button
                    type="button"
                    onClick={props.onStartRoomMatch}
                    className="w-full py-2 rounded bg-[#e8a838] text-[#0b0f14] font-display font-semibold text-sm hover:brightness-110"
                  >
                    Deploy Squad Match
                  </button>
                )}

                <div className="border-t border-white/10 pt-2.5 space-y-2">
                  <div className="max-h-32 overflow-y-auto sp-scroll space-y-1 text-xs">
                    {props.chat.map((m) => (
                      <div key={m.id} className={m.system ? 'text-[#e8a838]/90' : 'text-slate-200'}>
                        <span className="font-semibold text-slate-400">{m.senderName}: </span>
                        {m.text}
                      </div>
                    ))}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!chatInput.trim()) return;
                      props.onSendChat(chatInput);
                      setChatInput('');
                    }}
                    className="flex gap-1.5"
                  >
                    <input
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Team chat..."
                      className="flex-1 px-2.5 py-1.5 rounded bg-[#0b0f14] border border-white/12 text-xs text-white focus:outline-none focus:border-[#e8a838]"
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1.5 rounded bg-[#1f2937] text-white hover:bg-[#374151]"
                      aria-label="Send chat"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={props.onMatchmake}
                  className="w-full py-2.5 rounded bg-[#e8a838] text-[#0b0f14] font-display font-semibold text-sm hover:brightness-110"
                >
                  Quick Matchmaking ({props.selectedMode === 'battle-royale' ? 'Battle Royale' : 'TDM'})
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={roomNameInput}
                    onChange={(e) => setRoomNameInput(e.target.value)}
                    placeholder="Room name"
                    className="px-2.5 py-2 rounded bg-[#141c26] border border-white/12 text-xs text-white focus:outline-none focus:border-[#e8a838]"
                  />
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => props.onCreateRoom(roomNameInput || 'Public Lobby', false)}
                      className="flex-1 py-2 rounded bg-[#1a2430] border border-white/12 text-xs hover:border-white/30"
                    >
                      Public
                    </button>
                    <button
                      type="button"
                      onClick={() => props.onCreateRoom(roomNameInput || 'Private Squad', true)}
                      className="flex-1 py-2 rounded bg-[#1a2430] border border-white/12 text-xs hover:border-white/30"
                    >
                      Private
                    </button>
                  </div>
                </div>

                <div className="flex gap-2">
                  <input
                    value={roomCodeInput}
                    onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                    placeholder="Join by 5-char code"
                    className="flex-1 px-2.5 py-2 rounded bg-[#141c26] border border-white/12 text-xs font-mono-num uppercase text-white focus:outline-none focus:border-[#e8a838]"
                  />
                  <button
                    type="button"
                    onClick={() => props.onJoinCode(roomCodeInput)}
                    className="px-3 py-2 rounded bg-[#4da6c9]/20 border border-[#4da6c9]/50 text-xs text-[#7dd3fc] hover:bg-[#4da6c9]/30"
                  >
                    Join
                  </button>
                </div>

                <div>
                  <div className="text-xs text-slate-400 mb-1.5">Public Rooms ({props.rooms.length})</div>
                  {props.rooms.length === 0 ? (
                    <div className="text-xs text-slate-500 py-3">No open rooms yet. Create one or queue Quick Matchmaking.</div>
                  ) : (
                    <div className="space-y-1.5">
                      {props.rooms.map((r) => (
                        <div key={r.id} className="flex items-center justify-between p-2.5 rounded bg-[#141c26] border border-white/10">
                          <div>
                            <div className="text-xs font-semibold text-white">{r.name}</div>
                            <div className="text-[11px] text-slate-400">
                              {r.mode === 'battle-royale' ? 'BR' : 'TDM'} · {r.playerCount}/{r.maxPlayers}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => props.onJoinRoom(r.id)}
                            className="px-3 py-1 rounded bg-[#e8a838] text-[#0b0f14] text-xs font-semibold"
                          >
                            Join
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="pt-2 border-t border-white/10 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" /> Friends ({profile.friends.length})
                </span>
              </div>
              <div className="space-y-1.5">
                {profile.friends.map((f) => (
                  <div key={f.id} className="flex items-center justify-between p-2 rounded bg-[#141c26] border border-white/8 text-xs">
                    <div>
                      <div className="text-slate-100 font-medium">{f.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {f.status} · {f.platform.toUpperCase()} · {f.rank}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (props.activeRoom) props.onSendChat(`Invited ${f.name} to room ${props.activeRoom.code}.`);
                        else props.onCreateRoom(`${profile.username} & ${f.name}`, true);
                      }}
                      className="px-2.5 py-1 rounded border border-white/15 text-[11px] text-slate-200 hover:border-[#e8a838]"
                    >
                      Invite
                    </button>
                  </div>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const name = friendNameInput.trim().slice(0, 18);
                  if (!name) return;
                  onUpdateProfile({
                    ...profile,
                    friends: [
                      ...profile.friends,
                      { id: `fr-${Date.now()}`, name, status: 'online', platform: 'pc', rank: 'Silver' },
                    ],
                  });
                  setFriendNameInput('');
                }}
                className="flex gap-1.5"
              >
                <input
                  value={friendNameInput}
                  onChange={(e) => setFriendNameInput(e.target.value)}
                  placeholder="Add friend callsign..."
                  className="flex-1 px-2.5 py-1.5 rounded bg-[#141c26] border border-white/12 text-xs text-white focus:outline-none focus:border-[#e8a838]"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1.5 rounded bg-[#1f2937] text-white hover:bg-[#374151]"
                  aria-label="Add friend"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          </>
        )}

        {/* PROGRESSION */}
        {tab === 'progression' && (
          <>
            <div className="p-3.5 rounded bg-[#141c26] border border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-display text-lg font-bold text-white">{profile.username}</div>
                  <div className="text-xs text-slate-400">
                    Level {xpInfo.level} · <span style={{ color: rankMeta.color }}>{profile.rankTier}</span> ({profile.rankPoints} RP)
                  </div>
                </div>
                <div className="text-right font-mono-num text-xs text-slate-300">
                  <div>{profile.wins} W / {profile.matchesPlayed} M</div>
                  <div>{profile.kills} K · {profile.deaths} D</div>
                </div>
              </div>
              <div className="h-1.5 w-full bg-white/10 rounded overflow-hidden">
                <div
                  className="h-full bg-[#e8a838]"
                  style={{ width: `${Math.min(100, (xpInfo.currentXp / xpInfo.nextLevelXp) * 100)}%` }}
                />
              </div>
              <div className="text-[11px] text-slate-400 font-mono-num">
                {xpInfo.currentXp} / {xpInfo.nextLevelXp} XP to Level {xpInfo.level + 1}
              </div>
            </div>

            <div className="flex gap-1 p-1 bg-[#141c26] rounded border border-white/10">
              {(['missions', 'season', 'leaderboard'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setProgView(v)}
                  className={`flex-1 py-1.5 rounded text-xs capitalize transition-colors ${
                    progView === v ? 'bg-[#e8a838] text-[#0b0f14] font-semibold' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>

            {progView === 'missions' && (
              <div className="space-y-2">
                {profile.missions.map((m) => {
                  const done = m.progress >= m.target;
                  return (
                    <div key={m.id} className="p-3 rounded bg-[#141c26] border border-white/10 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold text-white">{m.title}</div>
                          <div className="text-[11px] text-slate-400">{m.description}</div>
                        </div>
                        <span className="text-[10px] capitalize text-slate-400">{m.category}</span>
                      </div>
                      <div className="h-1 bg-white/10 rounded overflow-hidden">
                        <div className="h-full bg-[#4da6c9]" style={{ width: `${(m.progress / m.target) * 100}%` }} />
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-mono-num">
                        <span className="text-slate-300">{m.progress} / {m.target} · +{m.rewardXp} XP / +{m.rewardCredits} CR</span>
                        {m.claimed ? (
                          <span className="text-emerald-400">Claimed</span>
                        ) : done ? (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateProfile({
                                ...profile,
                                xp: profile.xp + m.rewardXp,
                                credits: profile.credits + m.rewardCredits,
                                missions: profile.missions.map((x) => (x.id === m.id ? { ...x, claimed: true } : x)),
                              })
                            }
                            className="px-2 py-0.5 rounded bg-[#e8a838] text-[#0b0f14] font-semibold"
                          >
                            Claim
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {progView === 'season' && (
              <div className="space-y-2">
                {SEASON_REWARDS.map((sr) => {
                  const unlocked = xpInfo.level >= sr.levelReq;
                  const claimed = profile.claimedSeasonTiers.includes(sr.tier);
                  return (
                    <div key={sr.tier} className="flex items-center justify-between p-3 rounded bg-[#141c26] border border-white/10">
                      <div>
                        <div className="text-xs font-semibold text-white">Tier {sr.tier} · {sr.label}</div>
                        <div className="text-[11px] text-slate-400">Unlocks at Level {sr.levelReq}</div>
                      </div>
                      {claimed ? (
                        <span className="text-xs text-emerald-400">Claimed</span>
                      ) : unlocked ? (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateProfile({
                              ...profile,
                              credits: profile.credits + sr.rewardCredits,
                              claimedSeasonTiers: [...profile.claimedSeasonTiers, sr.tier],
                              unlockedSkins: sr.unlockSkin && !profile.unlockedSkins.includes(sr.unlockSkin)
                                ? [...profile.unlockedSkins, sr.unlockSkin]
                                : profile.unlockedSkins,
                              unlockedOutfits: sr.unlockOutfit && !profile.unlockedOutfits.includes(sr.unlockOutfit)
                                ? [...profile.unlockedOutfits, sr.unlockOutfit]
                                : profile.unlockedOutfits,
                            })
                          }
                          className="px-3 py-1 rounded bg-[#e8a838] text-[#0b0f14] text-xs font-semibold"
                        >
                          Claim
                        </button>
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-slate-500" />
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {progView === 'leaderboard' && (
              <div className="space-y-1.5">
                {props.leaderboard.map((row, i) => (
                  <div key={row.id} className="flex items-center justify-between px-3 py-2 rounded bg-[#141c26] border border-white/8 text-xs">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono-num text-slate-400 w-4">{i + 1}</span>
                      <div>
                        <div className="font-medium text-white">{row.username}</div>
                        <div className="text-[11px] text-slate-400">{row.rankTier} · Lv {row.level}</div>
                      </div>
                    </div>
                    <div className="text-right font-mono-num text-slate-200">
                      <div>{row.rankPoints} RP</div>
                      <div className="text-[10px] text-slate-400">{row.wins}W · {row.kills}K</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* SETTINGS */}
        {tab === 'settings' && (
          <>
            <div>
              <div className="text-xs text-slate-400 mb-2">Graphics Quality</div>
              <div className="grid grid-cols-4 gap-1.5">
                {(['low', 'medium', 'high', 'ultra'] as const).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => updateSettings({ graphics: q })}
                    className={`py-2 rounded border text-xs capitalize ${
                      profile.settings.graphics === q
                        ? 'bg-[#e8a838]/15 border-[#e8a838] text-white'
                        : 'bg-[#141c26] border-white/10 text-slate-300'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-xs text-slate-400 mb-1.5">
                  <span>Resolution Scale</span>
                  <span className="font-mono-num">{Math.round(profile.settings.resolutionScale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.6}
                  max={1.0}
                  step={0.05}
                  value={profile.settings.resolutionScale}
                  onChange={(e) => updateSettings({ resolutionScale: Number(e.target.value) })}
                  className="w-full sp-slider"
                />
              </div>
              <div>
                <div className="text-xs text-slate-400 mb-1.5">FPS Target</div>
                <div className="grid grid-cols-4 gap-1">
                  {([30, 60, 90, 0] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => updateSettings({ fpsCap: f })}
                      className={`py-1 rounded border text-[11px] font-mono-num ${
                        profile.settings.fpsCap === f
                          ? 'bg-[#e8a838]/15 border-[#e8a838] text-white'
                          : 'bg-[#141c26] border-white/10 text-slate-400'
                      }`}
                    >
                      {f === 0 ? 'Max' : f}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-white/10">
              <div>
                <div className="flex justify-between text-xs text-slate-400 mb-1">
                  <span>Mouse Sensitivity</span>
                  <span className="font-mono-num">{profile.settings.mouseSensitivity.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.3}
                  max={2.6}
                  step={0.05}
                  value={profile.settings.mouseSensitivity}
                  onChange={(e) => updateSettings({ mouseSensitivity: Number(e.target.value) })}
                  className="w-full sp-slider"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-400 mb-1">
                  <span>Touch Sensitivity</span>
                  <span className="font-mono-num">{profile.settings.touchSensitivity.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={2.6}
                  step={0.05}
                  value={profile.settings.touchSensitivity}
                  onChange={(e) => updateSettings({ touchSensitivity: Number(e.target.value) })}
                  className="w-full sp-slider"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-400 mb-1">
                  <span>Field of View</span>
                  <span className="font-mono-num">{profile.settings.fov}°</span>
                </div>
                <input
                  type="range"
                  min={65}
                  max={100}
                  step={1}
                  value={profile.settings.fov}
                  onChange={(e) => updateSettings({ fov: Number(e.target.value) })}
                  className="w-full sp-slider"
                />
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">Mobile Touch Controls</span>
                <button
                  type="button"
                  onClick={() => updateSettings({ forceTouchControls: !profile.settings.forceTouchControls })}
                  className={`px-3 py-1 rounded border ${
                    profile.settings.forceTouchControls
                      ? 'bg-[#e8a838] text-[#0b0f14] border-[#e8a838] font-semibold'
                      : 'bg-[#141c26] text-slate-300 border-white/15'
                  }`}
                >
                  {profile.settings.forceTouchControls ? 'Enabled' : 'Auto / Off'}
                </button>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">Invert Y-Axis</span>
                <button
                  type="button"
                  onClick={() => updateSettings({ invertY: !profile.settings.invertY })}
                  className={`px-3 py-1 rounded border ${
                    profile.settings.invertY
                      ? 'bg-[#e8a838] text-[#0b0f14] border-[#e8a838] font-semibold'
                      : 'bg-[#141c26] text-slate-300 border-white/15'
                  }`}
                >
                  {profile.settings.invertY ? 'Inverted' : 'Normal'}
                </button>
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">Audio</span>
                <button
                  type="button"
                  onClick={() => updateSettings({ muted: !profile.settings.muted })}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded border border-white/15 text-slate-200"
                >
                  {profile.settings.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  {profile.settings.muted ? 'Muted' : 'Active'}
                </button>
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-400 mb-1">
                  <span>SFX Volume</span>
                  <span className="font-mono-num">{Math.round(profile.settings.sfxVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={profile.settings.sfxVolume}
                  onChange={(e) => updateSettings({ sfxVolume: Number(e.target.value) })}
                  className="w-full sp-slider"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-400 mb-1">
                  <span>Music & Ambience</span>
                  <span className="font-mono-num">{Math.round(profile.settings.musicVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={profile.settings.musicVolume}
                  onChange={(e) => updateSettings({ musicVolume: Number(e.target.value) })}
                  className="w-full sp-slider"
                />
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="text-xs text-slate-400">Match Rules</div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">TDM Score Limit</span>
                <div className="flex gap-1">
                  {[15, 25, 40].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => updateSettings({ tdmScoreLimit: v })}
                      className={`px-2 py-1 rounded border font-mono-num ${
                        profile.settings.tdmScoreLimit === v
                          ? 'bg-[#e8a838]/15 border-[#e8a838] text-white'
                          : 'bg-[#141c26] border-white/10 text-slate-400'
                      }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">BR Combatants</span>
                <div className="flex gap-1">
                  {[15, 23].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => updateSettings({ brBotCount: v })}
                      className={`px-2 py-1 rounded border font-mono-num ${
                        profile.settings.brBotCount === v
                          ? 'bg-[#e8a838]/15 border-[#e8a838] text-white'
                          : 'bg-[#141c26] border-white/10 text-slate-400'
                      }`}
                    >
                      {v + 1}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={handleToggleFullscreen}
                className="w-full py-2 rounded bg-[#141c26] border border-white/12 text-xs text-slate-200 flex items-center justify-center gap-2 hover:border-white/30"
              >
                <Maximize2 className="w-3.5 h-3.5" /> Toggle Fullscreen
              </button>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-white/10">
              <div className="text-xs text-slate-400">Map Selection Preview</div>
              <div className="grid grid-cols-2 gap-1.5">
                {MAP_LIST.map((mp) => (
                  <button
                    key={mp.id}
                    type="button"
                    onClick={() => props.onSelectMap(mp.id)}
                    className={`px-2 py-1.5 rounded border text-[11px] truncate ${
                      props.selectedMap === mp.id
                        ? 'bg-[#e8a838]/15 border-[#e8a838] text-white'
                        : 'bg-[#141c26] border-white/10 text-slate-400'
                    }`}
                  >
                    {mp.name}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
