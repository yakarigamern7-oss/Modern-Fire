export type GameMode = 'battle-royale' | 'team-deathmatch';
export type TeamSize = 'solo' | 'duo' | 'squad';
export type MapId = 'city' | 'base' | 'island' | 'desert' | 'forest';
export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';
export type FpsCap = 30 | 60 | 90 | 0; // 0 = uncapped
export type WeaponId = 'ak47' | 'm4a1' | 'mp5' | 'r870' | 'm24' | 'glock17';
export type FireMode = 'auto' | 'burst' | 'semi';
export type CharacterId = 'mercer' | 'kael' | 'sato' | 'vance';
export type OutfitId = 'obsidian' | 'nomad' | 'arctic' | 'ranger';
export type HairId = 'tactical-helmet' | 'short-fade' | 'recon-cap' | 'visor-helm';
export type AccessoryId = 'none' | 'goggles' | 'comms-pack' | 'shoulder-rig';
export type AnimId = 'ready' | 'alert' | 'salute';
export type SkinId = 'factory' | 'sandstorm' | 'cobalt' | 'gilded';
export type OpticId = 'iron' | 'red-dot' | 'holo' | 'acog';
export type PlatformType = 'pc' | 'mobile';

export interface PlayerCustomization {
  characterId: CharacterId;
  outfitId: OutfitId;
  hairId: HairId;
  accessoryId: AccessoryId;
  animId: AnimId;
  primaryWeapon: WeaponId;
  secondaryWeapon: WeaponId;
  weaponSkins: Record<WeaponId, SkinId>;
  weaponOptics: Record<WeaponId, OpticId>;
}

export interface HudButtonLayout {
  x: number; // % from left
  y: number; // % from top
  scale: number;
}

export interface TouchHudLayout {
  fire: HudButtonLayout;
  ads: HudButtonLayout;
  jump: HudButtonLayout;
  crouch: HudButtonLayout;
  reload: HudButtonLayout;
  opacity: number;
}

export interface GameSettings {
  graphics: GraphicsQuality;
  resolutionScale: number; // 0.6 - 1.0
  fpsCap: FpsCap;
  mouseSensitivity: number; // 0.3 - 3.0
  touchSensitivity: number; // 0.3 - 3.0
  invertY: boolean;
  fov: number; // 65 - 100
  masterVolume: number; // 0 - 1
  sfxVolume: number; // 0 - 1
  musicVolume: number; // 0 - 1
  muted: boolean;
  forceTouchControls: boolean;
  touchLayout: TouchHudLayout;
  tdmDurationSec: number; // 180, 300, 420
  tdmScoreLimit: number; // 20, 30, 50
  brBotCount: number; // 15, 23, 31 (total 16/24/32 with player)
}

export interface MissionProgress {
  id: string;
  title: string;
  description: string;
  category: 'daily' | 'weekly' | 'achievement';
  target: number;
  progress: number;
  rewardXp: number;
  rewardCredits: number;
  claimed: boolean;
  statKey: 'kills' | 'headshots' | 'matches' | 'wins' | 'damage' | 'loot';
}

export interface FriendEntry {
  id: string;
  name: string;
  status: 'online' | 'in-match' | 'offline';
  platform: PlatformType;
  rank: string;
}

export interface PlayerProfile {
  id: string;
  username: string;
  xp: number;
  level: number;
  credits: number;
  rankPoints: number;
  rankTier: string;
  matchesPlayed: number;
  wins: number;
  kills: number;
  deaths: number;
  headshots: number;
  damageDealt: number;
  lootCollected: number;
  unlockedSkins: SkinId[];
  unlockedOutfits: OutfitId[];
  unlockedAccessories: AccessoryId[];
  customization: PlayerCustomization;
  missions: MissionProgress[];
  claimedSeasonTiers: number[];
  friends: FriendEntry[];
  settings: GameSettings;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  category: 'Assault Rifle' | 'SMG' | 'Shotgun' | 'Marksman' | 'Sidearm';
  fireModes: FireMode[];
  damage: number;
  headshotMult: number;
  rpm: number;
  magSize: number;
  reserveAmmo: number;
  reloadTime: number;
  spread: number;
  adsSpread: number;
  recoilPitch: number;
  recoilYaw: number;
  range: number;
  pellets: number;
  adsFov: number;
  moveSpeedMult: number;
  barrelColor: number;
  accentColor: number;
}

export interface MapDef {
  id: MapId;
  name: string;
  tagline: string;
  biome: string;
  arenaRadius: number;
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  groundColor: string;
  accentColor: string;
}

export interface Vector3Data {
  x: number;
  y: number;
  z: number;
}

export interface ColliderBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface NetworkPlayerState {
  id: string;
  name: string;
  team: 'red' | 'blue' | 'solo';
  platform: PlatformType;
  isBot: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  alive: boolean;
  crouching: boolean;
  weaponId: WeaponId;
  kills: number;
  deaths: number;
  characterId: CharacterId;
  outfitId: OutfitId;
  hairId: HairId;
  accessoryId: AccessoryId;
  lastShotAt?: number;
}

export interface LootItemState {
  id: string;
  kind: 'weapon' | 'armor' | 'medkit' | 'ammo';
  weaponId?: WeaponId;
  x: number;
  y: number;
  z: number;
  picked: boolean;
}

export interface SafeZoneState {
  cx: number;
  cz: number;
  radius: number;
  targetCx: number;
  targetCz: number;
  targetRadius: number;
  phase: number;
  shrinkTimer: number;
  shrinking: boolean;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  team?: 'red' | 'blue' | 'solo';
  text: string;
  ts: number;
  system?: boolean;
}

export interface KillFeedEntry {
  id: string;
  killerName: string;
  victimName: string;
  weaponId: WeaponId | 'zone' | 'vehicle';
  headshot: boolean;
  killerTeam: 'red' | 'blue' | 'solo';
  victimTeam: 'red' | 'blue' | 'solo';
  ts: number;
}

export interface RoomSummary {
  id: string;
  code: string;
  name: string;
  mode: GameMode;
  teamSize: TeamSize;
  mapId: MapId;
  playerCount: number;
  maxPlayers: number;
  isPrivate: boolean;
  status: 'lobby' | 'active' | 'ended';
}

export interface MatchResultSummary {
  victory: boolean;
  mode: GameMode;
  mapId: MapId;
  kills: number;
  deaths: number;
  headshots: number;
  damage: number;
  placement: number;
  totalPlayers: number;
  redScore: number;
  blueScore: number;
  xpEarned: number;
  creditsEarned: number;
  rankDelta: number;
  durationSec: number;
}

export interface LeaderboardEntry {
  id: string;
  username: string;
  rankTier: string;
  rankPoints: number;
  level: number;
  wins: number;
  kills: number;
}
