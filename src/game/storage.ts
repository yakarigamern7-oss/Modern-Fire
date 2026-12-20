import {
  computeRankTier,
  createDefaultProfile,
  defaultCustomization,
  defaultMissions,
  defaultSettings,
  levelFromXp,
} from './catalog.ts';
import type { LeaderboardEntry, MatchResultSummary, PlayerProfile } from './types.ts';

const STORAGE_KEY = 'strikepoint_profile_v1';

export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const created = createDefaultProfile('Operator');
      saveProfile(created);
      return created;
    }
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    const base = createDefaultProfile(parsed.username || 'Operator');
    const defCustom = defaultCustomization();
    const loadedPrimary = parsed.customization?.primaryWeapon;
    const loadedSecondary = parsed.customization?.secondaryWeapon;
    const migrateWeapon = (w: unknown, fallback: typeof defCustom.primaryWeapon) => {
      if (w === 'mk14') return 'm4a1';
      if (w === 'vex9') return 'mp5';
      if (w === 'breacher12') return 'r870';
      if (w === 'longshot7') return 'm24';
      if (w === 'sidearm45') return 'glock17';
      if (typeof w === 'string' && w in defCustom.weaponSkins) return w as typeof defCustom.primaryWeapon;
      return fallback;
    };
    const merged: PlayerProfile = {
      ...base,
      ...parsed,
      customization: {
        ...defCustom,
        ...(parsed.customization || {}),
        primaryWeapon: migrateWeapon(loadedPrimary, defCustom.primaryWeapon),
        secondaryWeapon: migrateWeapon(loadedSecondary, defCustom.secondaryWeapon),
        weaponSkins: {
          ...defCustom.weaponSkins,
          ...(parsed.customization?.weaponSkins || {}),
        },
        weaponOptics: {
          ...defCustom.weaponOptics,
          ...(parsed.customization?.weaponOptics || {}),
        },
      },
      settings: {
        ...defaultSettings(),
        ...(parsed.settings || {}),
        touchLayout: {
          ...defaultSettings().touchLayout,
          ...(parsed.settings?.touchLayout || {}),
        },
      },
      missions: Array.isArray(parsed.missions) && parsed.missions.length > 0 ? parsed.missions : defaultMissions(),
    };
    merged.level = levelFromXp(merged.xp).level;
    merged.rankTier = computeRankTier(merged.rankPoints);
    return merged;
  } catch {
    return createDefaultProfile('Operator');
  }
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // quota or private browsing
  }
}

export function applyMatchResult(
  profile: PlayerProfile,
  result: MatchResultSummary,
  lootPicked: number
): PlayerProfile {
  const nextXp = profile.xp + result.xpEarned;
  const nextRp = Math.max(0, profile.rankPoints + result.rankDelta);
  const { level } = levelFromXp(nextXp);

  const missions = profile.missions.map((m) => {
    if (m.claimed) return m;
    let add = 0;
    if (m.statKey === 'kills') add = result.kills;
    else if (m.statKey === 'headshots') add = result.headshots;
    else if (m.statKey === 'matches') add = 1;
    else if (m.statKey === 'wins') add = result.victory ? 1 : 0;
    else if (m.statKey === 'damage') add = Math.round(result.damage);
    else if (m.statKey === 'loot') add = lootPicked;
    return {
      ...m,
      progress: Math.min(m.target, m.progress + add),
    };
  });

  const updated: PlayerProfile = {
    ...profile,
    xp: nextXp,
    level,
    credits: profile.credits + result.creditsEarned,
    rankPoints: nextRp,
    rankTier: computeRankTier(nextRp),
    matchesPlayed: profile.matchesPlayed + 1,
    wins: profile.wins + (result.victory ? 1 : 0),
    kills: profile.kills + result.kills,
    deaths: profile.deaths + result.deaths,
    headshots: profile.headshots + result.headshots,
    damageDealt: profile.damageDealt + Math.round(result.damage),
    lootCollected: profile.lootCollected + lootPicked,
    missions,
  };
  saveProfile(updated);
  return updated;
}

export async function syncProfileToServer(profile: PlayerProfile): Promise<LeaderboardEntry[] | null> {
  try {
    const res = await fetch('/api/profile/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: profile.id,
        username: profile.username,
        rankPoints: profile.rankPoints,
        level: profile.level,
        wins: profile.wins,
        kills: profile.kills,
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data.leaderboard) ? data.leaderboard : null;
  } catch {
    return null;
  }
}

export async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
  try {
    const res = await fetch('/api/leaderboard');
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.leaderboard) ? data.leaderboard : [];
  } catch {
    return [];
  }
}
