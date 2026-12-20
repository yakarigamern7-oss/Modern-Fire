import type {
  AccessoryId,
  AnimId,
  CharacterId,
  GameSettings,
  HairId,
  MapDef,
  MapId,
  MissionProgress,
  OutfitId,
  PlayerCustomization,
  PlayerProfile,
  SkinId,
  WeaponDef,
  WeaponId,
  OpticId,
} from './types.ts';

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  m4a1: {
    id: 'm4a1',
    name: 'M4A1 Carbine',
    category: 'Assault Rifle',
    fireModes: ['auto', 'burst', 'semi'],
    damage: 24,
    headshotMult: 1.85,
    rpm: 700,
    magSize: 30,
    reserveAmmo: 150,
    reloadTime: 1.85,
    spread: 0.022,
    adsSpread: 0.005,
    recoilPitch: 0.015,
    recoilYaw: 0.006,
    range: 190,
    pellets: 1,
    adsFov: 52,
    moveSpeedMult: 0.96,
    barrelColor: 0x353b44,
    accentColor: 0x6e6a62,
  },
  ak47: {
    id: 'ak47',
    name: 'AK-47',
    category: 'Assault Rifle',
    fireModes: ['auto', 'semi'],
    damage: 31,
    headshotMult: 2.0,
    rpm: 560,
    magSize: 30,
    reserveAmmo: 150,
    reloadTime: 2.15,
    spread: 0.03,
    adsSpread: 0.0075,
    recoilPitch: 0.023,
    recoilYaw: 0.01,
    range: 175,
    pellets: 1,
    adsFov: 54,
    moveSpeedMult: 0.94,
    barrelColor: 0x2c3036,
    accentColor: 0x7c4b2c,
  },
  mp5: {
    id: 'mp5',
    name: 'H&K MP5',
    category: 'SMG',
    fireModes: ['auto', 'burst'],
    damage: 18,
    headshotMult: 1.65,
    rpm: 820,
    magSize: 30,
    reserveAmmo: 180,
    reloadTime: 1.55,
    spread: 0.032,
    adsSpread: 0.01,
    recoilPitch: 0.011,
    recoilYaw: 0.008,
    range: 95,
    pellets: 1,
    adsFov: 58,
    moveSpeedMult: 1.06,
    barrelColor: 0x2a2f36,
    accentColor: 0x4b5563,
  },
  r870: {
    id: 'r870',
    name: 'Remington 870',
    category: 'Shotgun',
    fireModes: ['semi'],
    damage: 16,
    headshotMult: 1.5,
    rpm: 78,
    magSize: 8,
    reserveAmmo: 40,
    reloadTime: 2.35,
    spread: 0.082,
    adsSpread: 0.052,
    recoilPitch: 0.058,
    recoilYaw: 0.016,
    range: 46,
    pellets: 7,
    adsFov: 60,
    moveSpeedMult: 0.97,
    barrelColor: 0x303338,
    accentColor: 0x784829,
  },
  m24: {
    id: 'm24',
    name: 'M24 SWS',
    category: 'Marksman',
    fireModes: ['semi'],
    damage: 82,
    headshotMult: 2.2,
    rpm: 48,
    magSize: 5,
    reserveAmmo: 35,
    reloadTime: 2.55,
    spread: 0.055,
    adsSpread: 0.001,
    recoilPitch: 0.072,
    recoilYaw: 0.012,
    range: 270,
    pellets: 1,
    adsFov: 24,
    moveSpeedMult: 0.89,
    barrelColor: 0x2d332f,
    accentColor: 0x5c6654,
  },
  glock17: {
    id: 'glock17',
    name: 'Glock 17',
    category: 'Sidearm',
    fireModes: ['semi'],
    damage: 25,
    headshotMult: 1.85,
    rpm: 400,
    magSize: 17,
    reserveAmmo: 85,
    reloadTime: 1.25,
    spread: 0.026,
    adsSpread: 0.0075,
    recoilPitch: 0.019,
    recoilYaw: 0.006,
    range: 85,
    pellets: 1,
    adsFov: 62,
    moveSpeedMult: 1.08,
    barrelColor: 0x343940,
    accentColor: 0x1d2024,
  },
};

export const WEAPON_LIST: WeaponDef[] = [
  WEAPONS.m4a1,
  WEAPONS.ak47,
  WEAPONS.mp5,
  WEAPONS.r870,
  WEAPONS.m24,
  WEAPONS.glock17,
];

export const MAPS: Record<MapId, MapDef> = {
  city: {
    id: 'city',
    name: 'Modern City',
    tagline: 'High-rise avenue grid with crossfire plazas and transit cover',
    biome: 'Urban Overcast',
    arenaRadius: 72,
    skyTop: '#2c415c',
    skyHorizon: '#b9cadb',
    fogColor: '#a8b9c9',
    fogDensity: 0.0075,
    sunColor: '#ffe7c4',
    sunIntensity: 2.3,
    sunPos: [55, 80, 42],
    hemiSky: '#a8c8f0',
    hemiGround: '#40454d',
    hemiIntensity: 0.95,
    groundColor: '#3a3f46',
    accentColor: '#e8a838',
  },
  base: {
    id: 'base',
    name: 'Abandoned Military Base',
    tagline: 'Tarmac hangars, radar tower, bunker lines, and supply containers',
    biome: 'Industrial Dusk',
    arenaRadius: 76,
    skyTop: '#3a4654',
    skyHorizon: '#d6baa0',
    fogColor: '#b8a593',
    fogDensity: 0.0072,
    sunColor: '#ffcf91',
    sunIntensity: 2.5,
    sunPos: [-65, 52, 48],
    hemiSky: '#98afc7',
    hemiGround: '#544a3f',
    hemiIntensity: 0.9,
    groundColor: '#5c5851',
    accentColor: '#d97736',
  },
  island: {
    id: 'island',
    name: 'Tropical Island',
    tagline: 'Coastal sandbars, palm groves, stilt huts, and turquoise shallows',
    biome: 'Maritime Noon',
    arenaRadius: 70,
    skyTop: '#2b77b8',
    skyHorizon: '#c9e8f5',
    fogColor: '#b6dfed',
    fogDensity: 0.0068,
    sunColor: '#fff3d4',
    sunIntensity: 2.65,
    sunPos: [48, 92, -36],
    hemiSky: '#8ed3f5',
    hemiGround: '#99825c',
    hemiIntensity: 1.05,
    groundColor: '#c7ae81',
    accentColor: '#38bdf8',
  },
  desert: {
    id: 'desert',
    name: 'Desert Town',
    tagline: 'Sandstone alleys, adobe rooftops, market canopies, and canyon ridges',
    biome: 'Arid Midday',
    arenaRadius: 74,
    skyTop: '#4c7fb0',
    skyHorizon: '#ead2b0',
    fogColor: '#dcc29e',
    fogDensity: 0.0078,
    sunColor: '#ffdfb0',
    sunIntensity: 2.8,
    sunPos: [70, 72, -30],
    hemiSky: '#a8cdf0',
    hemiGround: '#8c6945',
    hemiIntensity: 0.95,
    groundColor: '#bf9b6d',
    accentColor: '#f59e0b',
  },
  forest: {
    id: 'forest',
    name: 'Forest Village',
    tagline: 'Timber cottages, pine ridges, dirt crossroads, and misty clearings',
    biome: 'Alpine Morning',
    arenaRadius: 72,
    skyTop: '#3e5e6e',
    skyHorizon: '#c7d9d3',
    fogColor: '#b4c9c2',
    fogDensity: 0.0088,
    sunColor: '#fff0cc',
    sunIntensity: 2.25,
    sunPos: [-50, 68, -45],
    hemiSky: '#b7d4cc',
    hemiGround: '#3d4f38',
    hemiIntensity: 1.0,
    groundColor: '#48593f',
    accentColor: '#6fbf73',
  },
};

export const MAP_LIST: MapDef[] = [
  MAPS.city,
  MAPS.base,
  MAPS.island,
  MAPS.desert,
  MAPS.forest,
];

export const CHARACTERS: { id: CharacterId; name: string; role: string; skinColor: number; bio: string }[] = [
  { id: 'mercer', name: 'Mercer', role: 'Assault Lead', skinColor: 0xc99c78, bio: 'Veteran point-man balanced for rapid room clearing.' },
  { id: 'kael', name: 'Kael', role: 'Recon Specialist', skinColor: 0x8f6244, bio: 'High-mobility scout favoring elevated sightlines.' },
  { id: 'sato', name: 'Sato', role: 'Tactical Marksman', skinColor: 0xd9b392, bio: 'Precision operator specialized in long-range control.' },
  { id: 'vance', name: 'Vance', role: 'Heavy Breacher', skinColor: 0xb88663, bio: 'Close-quarters specialist built for holding objectives.' },
];

export const OUTFITS: { id: OutfitId; name: string; primary: number; secondary: number; accent: number; cost: number }[] = [
  { id: 'obsidian', name: 'Obsidian Ops', primary: 0x242a33, secondary: 0x3a4350, accent: 0xe8a838, cost: 0 },
  { id: 'nomad', name: 'Dune Nomad', primary: 0x8b7455, secondary: 0x5c4b36, accent: 0xd99b43, cost: 400 },
  { id: 'arctic', name: 'Alpine Ghost', primary: 0xbfc8d1, secondary: 0x5e6d7a, accent: 0x4da6c9, cost: 650 },
  { id: 'ranger', name: 'Pine Ranger', primary: 0x3e4d3a, secondary: 0x2a3327, accent: 0xc9a653, cost: 800 },
];

export const HAIRS: { id: HairId; name: string }[] = [
  { id: 'tactical-helmet', name: 'Ballistic Helmet' },
  { id: 'visor-helm', name: 'Sealed Visor Helm' },
  { id: 'recon-cap', name: 'Recon Cap' },
  { id: 'short-fade', name: 'Field Cut' },
];

export const ACCESSORIES: { id: AccessoryId; name: string; cost: number }[] = [
  { id: 'none', name: 'Standard Issue', cost: 0 },
  { id: 'goggles', name: 'Tactical Goggles', cost: 250 },
  { id: 'comms-pack', name: 'Signal Backpack', cost: 350 },
  { id: 'shoulder-rig', name: 'Heavy Pauldrons', cost: 500 },
];

export const ANIMS: { id: AnimId; name: string }[] = [
  { id: 'ready', name: 'Ready Stance' },
  { id: 'alert', name: 'Alert Scan' },
  { id: 'salute', name: 'Tactical Salute' },
];

export const WEAPON_SKINS: { id: SkinId; name: string; color: number; metalness: number; roughness: number; cost: number }[] = [
  { id: 'factory', name: 'Factory Matte', color: 0x3b424c, metalness: 0.45, roughness: 0.58, cost: 0 },
  { id: 'sandstorm', name: 'Sandstorm FDE', color: 0xa68963, metalness: 0.25, roughness: 0.68, cost: 300 },
  { id: 'cobalt', name: 'Steel Cobalt', color: 0x385e82, metalness: 0.72, roughness: 0.34, cost: 500 },
  { id: 'gilded', name: 'Brass Meridian', color: 0xc99c3c, metalness: 0.88, roughness: 0.22, cost: 900 },
];

export const OPTICS: { id: OpticId; name: string; fovBonus: number }[] = [
  { id: 'iron', name: 'Iron Sights', fovBonus: 0 },
  { id: 'red-dot', name: 'Red Dot Reflex', fovBonus: 4 },
  { id: 'holo', name: 'Holo Sight', fovBonus: 7 },
  { id: 'acog', name: '4x Tactical Scope', fovBonus: 14 },
];

export const SEASON_REWARDS: { tier: number; levelReq: number; label: string; rewardCredits: number; unlockSkin?: SkinId; unlockOutfit?: OutfitId }[] = [
  { tier: 1, levelReq: 1, label: '300 Credits', rewardCredits: 300 },
  { tier: 2, levelReq: 2, label: 'Sandstorm Finish', rewardCredits: 150, unlockSkin: 'sandstorm' },
  { tier: 3, levelReq: 3, label: '500 Credits', rewardCredits: 500 },
  { tier: 4, levelReq: 4, label: 'Dune Nomad Outfit', rewardCredits: 200, unlockOutfit: 'nomad' },
  { tier: 5, levelReq: 6, label: 'Steel Cobalt Finish', rewardCredits: 350, unlockSkin: 'cobalt' },
  { tier: 6, levelReq: 8, label: 'Brass Meridian Finish', rewardCredits: 750, unlockSkin: 'gilded' },
];

export const RANK_TIERS = [
  { name: 'Bronze', minRp: 0, color: '#b47b4e' },
  { name: 'Silver', minRp: 400, color: '#b5c0cc' },
  { name: 'Gold', minRp: 900, color: '#e8a838' },
  { name: 'Platinum', minRp: 1500, color: '#58b4c9' },
  { name: 'Diamond', minRp: 2200, color: '#7ea2f0' },
  { name: 'Apex', minRp: 3000, color: '#f06449' },
];

export function computeRankTier(rp: number): string {
  let tier = RANK_TIERS[0].name;
  for (const r of RANK_TIERS) {
    if (rp >= r.minRp) tier = r.name;
  }
  return tier;
}

export function xpForLevel(level: number): number {
  return 600 + (level - 1) * 350;
}

export function levelFromXp(xp: number): { level: number; currentXp: number; nextLevelXp: number } {
  let lvl = 1;
  let rem = Math.max(0, Math.floor(xp));
  while (rem >= xpForLevel(lvl)) {
    rem -= xpForLevel(lvl);
    lvl++;
  }
  return { level: lvl, currentXp: rem, nextLevelXp: xpForLevel(lvl) };
}

export function defaultSettings(): GameSettings {
  const isTouch = typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  return {
    graphics: isTouch ? 'medium' : 'high',
    resolutionScale: isTouch ? 0.85 : 1.0,
    fpsCap: 60,
    mouseSensitivity: 1.0,
    touchSensitivity: 1.15,
    invertY: false,
    fov: 76,
    masterVolume: 0.8,
    sfxVolume: 0.9,
    musicVolume: 0.25,
    muted: false,
    forceTouchControls: isTouch,
    touchLayout: {
      fire: { x: 86, y: 68, scale: 1.15 },
      ads: { x: 75, y: 54, scale: 0.95 },
      jump: { x: 89, y: 46, scale: 0.92 },
      crouch: { x: 76, y: 80, scale: 0.9 },
      reload: { x: 66, y: 78, scale: 0.85 },
      opacity: 0.78,
    },
    tdmDurationSec: 240,
    tdmScoreLimit: 25,
    brBotCount: 15,
  };
}

export function defaultCustomization(): PlayerCustomization {
  return {
    characterId: 'mercer',
    outfitId: 'obsidian',
    hairId: 'tactical-helmet',
    accessoryId: 'none',
    animId: 'ready',
    primaryWeapon: 'm4a1',
    secondaryWeapon: 'glock17',
    weaponSkins: {
      m4a1: 'factory',
      ak47: 'factory',
      mp5: 'factory',
      r870: 'factory',
      m24: 'factory',
      glock17: 'factory',
    },
    weaponOptics: {
      m4a1: 'red-dot',
      ak47: 'iron',
      mp5: 'holo',
      r870: 'iron',
      m24: 'acog',
      glock17: 'iron',
    },
  };
}

export function defaultMissions(): MissionProgress[] {
  return [
    {
      id: 'd-kills',
      title: 'First Contact',
      description: 'Eliminate 5 opponents across any mode',
      category: 'daily',
      target: 5,
      progress: 0,
      rewardXp: 300,
      rewardCredits: 200,
      claimed: false,
      statKey: 'kills',
    },
    {
      id: 'd-headshots',
      title: 'Precision Marksman',
      description: 'Land 3 headshots in matches',
      category: 'daily',
      target: 3,
      progress: 0,
      rewardXp: 350,
      rewardCredits: 250,
      claimed: false,
      statKey: 'headshots',
    },
    {
      id: 'w-matches',
      title: 'Field Deployment',
      description: 'Complete 4 Battle Royale or TDM matches',
      category: 'weekly',
      target: 4,
      progress: 0,
      rewardXp: 800,
      rewardCredits: 500,
      claimed: false,
      statKey: 'matches',
    },
    {
      id: 'w-damage',
      title: 'Suppressing Fire',
      description: 'Deal 1,500 total combat damage',
      category: 'weekly',
      target: 1500,
      progress: 0,
      rewardXp: 900,
      rewardCredits: 600,
      claimed: false,
      statKey: 'damage',
    },
    {
      id: 'a-win',
      title: 'Zero Hour Victory',
      description: 'Win a match in Battle Royale or TDM',
      category: 'achievement',
      target: 1,
      progress: 0,
      rewardXp: 1200,
      rewardCredits: 750,
      claimed: false,
      statKey: 'wins',
    },
    {
      id: 'a-loot',
      title: 'Quartermaster',
      description: 'Collect 10 supply items on the field',
      category: 'achievement',
      target: 10,
      progress: 0,
      rewardXp: 600,
      rewardCredits: 400,
      claimed: false,
      statKey: 'loot',
    },
  ];
}

export function createDefaultProfile(username = 'Operator'): PlayerProfile {
  const id = `op-${Math.random().toString(36).slice(2, 10)}`;
  return {
    id,
    username,
    xp: 0,
    level: 1,
    credits: 650,
    rankPoints: 180,
    rankTier: computeRankTier(180),
    matchesPlayed: 0,
    wins: 0,
    kills: 0,
    deaths: 0,
    headshots: 0,
    damageDealt: 0,
    lootCollected: 0,
    unlockedSkins: ['factory'],
    unlockedOutfits: ['obsidian'],
    unlockedAccessories: ['none'],
    customization: defaultCustomization(),
    missions: defaultMissions(),
    claimedSeasonTiers: [],
    friends: [
      { id: 'fr-1', name: 'Reyes-04', status: 'online', platform: 'pc', rank: 'Gold' },
      { id: 'fr-2', name: 'Kovacs', status: 'in-match', platform: 'mobile', rank: 'Platinum' },
      { id: 'fr-3', name: 'Tanakaj', status: 'offline', platform: 'pc', rank: 'Silver' },
    ],
    settings: defaultSettings(),
  };
}
