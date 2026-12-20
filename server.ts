import http from 'http';
import fs from 'fs';
import path from 'path';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { WEAPONS, MAPS, computeRankTier } from './src/game/catalog.ts';
import type {
  ChatMessage,
  GameMode,
  KillFeedEntry,
  LeaderboardEntry,
  MapId,
  NetworkPlayerState,
  RoomSummary,
  TeamSize,
  WeaponId,
} from './src/game/types.ts';

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), 'server');
const DATA_FILE = path.join(DATA_DIR, 'data.json');

interface PersistedData {
  leaderboard: LeaderboardEntry[];
}

interface ServerClient {
  id: string;
  name: string;
  ws: WebSocket;
  roomId: string | null;
  lastShotTs: number;
  lastChatTs: number;
}

interface ServerRoom {
  id: string;
  code: string;
  name: string;
  hostId: string;
  mode: GameMode;
  teamSize: TeamSize;
  mapId: MapId;
  maxPlayers: number;
  isPrivate: boolean;
  status: 'lobby' | 'active' | 'ended';
  players: Map<string, NetworkPlayerState>;
  clients: Set<ServerClient>;
  chat: ChatMessage[];
  redScore: number;
  blueScore: number;
  createdAt: number;
}

function safeStr(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, maxLen);
}

function genCode(len = 5): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function loadStore(): PersistedData {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      if (Array.isArray(raw.leaderboard)) {
        return { leaderboard: raw.leaderboard };
      }
    }
  } catch {
    // start fresh on corrupt file
  }
  return {
    leaderboard: [
      { id: 'lb-1', username: 'Kovacs', rankTier: 'Platinum', rankPoints: 1840, level: 12, wins: 29, kills: 318 },
      { id: 'lb-2', username: 'Reyes-04', rankTier: 'Gold', rankPoints: 1290, level: 9, wins: 19, kills: 244 },
      { id: 'lb-3', username: 'SatoNine', rankTier: 'Gold', rankPoints: 1050, level: 7, wins: 14, kills: 192 },
      { id: 'lb-4', username: 'Tanakaj', rankTier: 'Silver', rankPoints: 720, level: 5, wins: 9, kills: 131 },
      { id: 'lb-5', username: 'Voss', rankTier: 'Silver', rankPoints: 510, level: 4, wins: 5, kills: 86 },
    ],
  };
}

function saveStore(data: PersistedData): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmp = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, DATA_FILE);
  } catch {
    // ignore read-only disk environments gracefully
  }
}

const store = loadStore();
const rooms = new Map<string, ServerRoom>();
const clients = new Map<string, ServerClient>();

function toRoomSummary(r: ServerRoom): RoomSummary {
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    mode: r.mode,
    teamSize: r.teamSize,
    mapId: r.mapId,
    playerCount: r.clients.size,
    maxPlayers: r.maxPlayers,
    isPrivate: r.isPrivate,
    status: r.status,
  };
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room: ServerRoom, payload: Record<string, unknown>, excludeId?: string): void {
  const encoded = JSON.stringify(payload);
  for (const c of room.clients) {
    if (excludeId && c.id === excludeId) continue;
    if (c.ws.readyState === WebSocket.OPEN) {
      c.ws.send(encoded);
    }
  }
}

function broadcastRoomList(): void {
  const list = Array.from(rooms.values())
    .filter((r) => !r.isPrivate)
    .map(toRoomSummary);
  const msg = JSON.stringify({ type: 'rooms:list', rooms: list });
  for (const c of clients.values()) {
    if (c.ws.readyState === WebSocket.OPEN) {
      c.ws.send(msg);
    }
  }
}

function assignTeam(room: ServerRoom): 'red' | 'blue' | 'solo' {
  if (room.mode === 'battle-royale') return 'solo';
  let red = 0;
  let blue = 0;
  for (const p of room.players.values()) {
    if (p.team === 'red') red++;
    else if (p.team === 'blue') blue++;
  }
  return red <= blue ? 'red' : 'blue';
}

function createRoom(
  host: ServerClient,
  opts: {
    name?: string;
    mode?: GameMode;
    teamSize?: TeamSize;
    mapId?: MapId;
    isPrivate?: boolean;
  }
): ServerRoom {
  const mode: GameMode = opts.mode === 'team-deathmatch' ? 'team-deathmatch' : 'battle-royale';
  const teamSize: TeamSize =
    opts.teamSize === 'duo' || opts.teamSize === 'squad' ? opts.teamSize : 'solo';
  const validMap: MapId = opts.mapId && opts.mapId in MAPS ? opts.mapId : 'city';
  const id = `rm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const code = genCode(5);
  const room: ServerRoom = {
    id,
    code,
    name: safeStr(opts.name, 32, `${host.name}'s Match`),
    hostId: host.id,
    mode,
    teamSize,
    mapId: validMap,
    maxPlayers: mode === 'battle-royale' ? 32 : 16,
    isPrivate: Boolean(opts.isPrivate),
    status: 'lobby',
    players: new Map(),
    clients: new Set(),
    chat: [
      {
        id: `sys-${Date.now()}`,
        senderId: 'system',
        senderName: 'Match Host',
        text: `Room ${code} ready on ${MAPS[validMap].name}.`,
        ts: Date.now(),
        system: true,
      },
    ],
    redScore: 0,
    blueScore: 0,
    createdAt: Date.now(),
  };
  rooms.set(id, room);
  return room;
}

function leaveCurrentRoom(client: ServerClient): void {
  if (!client.roomId) return;
  const room = rooms.get(client.roomId);
  client.roomId = null;
  if (!room) return;

  room.clients.delete(client);
  room.players.delete(client.id);
  broadcastRoom(room, { type: 'player:left', id: client.id });

  if (room.clients.size === 0) {
    rooms.delete(room.id);
  } else if (room.hostId === client.id) {
    const next = room.clients.values().next().value;
    if (next) {
      room.hostId = next.id;
      broadcastRoom(room, { type: 'room:host', hostId: next.id });
    }
  }
  broadcastRoomList();
}

function joinRoom(client: ServerClient, room: ServerRoom, playerMeta?: Partial<NetworkPlayerState>): void {
  leaveCurrentRoom(client);
  if (room.clients.size >= room.maxPlayers) {
    sendJson(client.ws, { type: 'error', message: 'Room is full.' });
    return;
  }

  client.roomId = room.id;
  room.clients.add(client);

  const team = assignTeam(room);
  const state: NetworkPlayerState = {
    id: client.id,
    name: client.name,
    team,
    platform: playerMeta?.platform === 'mobile' ? 'mobile' : 'pc',
    isBot: false,
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    pitch: 0,
    hp: 100,
    maxHp: 100,
    armor: 50,
    maxArmor: 100,
    alive: true,
    crouching: false,
    weaponId: playerMeta?.weaponId && playerMeta.weaponId in WEAPONS ? playerMeta.weaponId : 'm4a1',
    kills: 0,
    deaths: 0,
    characterId: playerMeta?.characterId || 'mercer',
    outfitId: playerMeta?.outfitId || 'obsidian',
    hairId: playerMeta?.hairId || 'tactical-helmet',
    accessoryId: playerMeta?.accessoryId || 'none',
  };
  room.players.set(client.id, state);

  sendJson(client.ws, {
    type: 'room:joined',
    room: toRoomSummary(room),
    hostId: room.hostId,
    selfId: client.id,
    team,
    players: Array.from(room.players.values()),
    chat: room.chat.slice(-40),
    redScore: room.redScore,
    blueScore: room.blueScore,
  });

  broadcastRoom(room, { type: 'player:joined', player: state }, client.id);
  broadcastRoomList();
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      activeRooms: rooms.size,
      connectedPlayers: clients.size,
    });
  });

  app.get('/api/rooms', (_req, res) => {
    const list = Array.from(rooms.values())
      .filter((r) => !r.isPrivate)
      .map(toRoomSummary);
    res.json({ rooms: list });
  });

  app.get('/api/leaderboard', (_req, res) => {
    const sorted = [...store.leaderboard]
      .sort((a, b) => b.rankPoints - a.rankPoints || b.kills - a.kills)
      .slice(0, 20);
    res.json({ leaderboard: sorted });
  });

  app.post('/api/profile/sync', (req, res) => {
    const body = req.body || {};
    const id = safeStr(body.id, 40);
    const username = safeStr(body.username, 20, 'Operator');
    if (!id) {
      res.status(400).json({ error: 'Missing profile id' });
      return;
    }
    const rankPoints = Math.max(0, Math.min(20000, Math.floor(Number(body.rankPoints) || 0)));
    const level = Math.max(1, Math.min(500, Math.floor(Number(body.level) || 1)));
    const wins = Math.max(0, Math.min(50000, Math.floor(Number(body.wins) || 0)));
    const kills = Math.max(0, Math.min(250000, Math.floor(Number(body.kills) || 0)));

    const entry: LeaderboardEntry = {
      id,
      username,
      rankTier: computeRankTier(rankPoints),
      rankPoints,
      level,
      wins,
      kills,
    };
    const idx = store.leaderboard.findIndex((e) => e.id === id);
    if (idx >= 0) store.leaderboard[idx] = entry;
    else store.leaderboard.push(entry);

    store.leaderboard.sort((a, b) => b.rankPoints - a.rankPoints || b.kills - a.kills);
    store.leaderboard = store.leaderboard.slice(0, 50);
    saveStore(store);

    res.json({ ok: true, entry, leaderboard: store.leaderboard.slice(0, 20) });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const clientId = `p-${Math.random().toString(36).slice(2, 10)}`;
    const client: ServerClient = {
      id: clientId,
      name: `Operator-${clientId.slice(-4).toUpperCase()}`,
      ws,
      roomId: null,
      lastShotTs: 0,
      lastChatTs: 0,
    };
    clients.set(clientId, client);

    sendJson(ws, {
      type: 'welcome',
      id: clientId,
      onlineCount: clients.size,
      rooms: Array.from(rooms.values())
        .filter((r) => !r.isPrivate)
        .map(toRoomSummary),
    });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }
      const type = String(msg.type || '');

      if (type === 'hello') {
        client.name = safeStr(msg.name, 20, client.name);
        if (client.roomId) {
          const room = rooms.get(client.roomId);
          const p = room?.players.get(client.id);
          if (p) p.name = client.name;
        }
        return;
      }

      if (type === 'rooms:get') {
        sendJson(ws, {
          type: 'rooms:list',
          rooms: Array.from(rooms.values())
            .filter((r) => !r.isPrivate)
            .map(toRoomSummary),
        });
        return;
      }

      if (type === 'room:create') {
        const room = createRoom(client, {
          name: msg.name as string | undefined,
          mode: msg.mode as GameMode | undefined,
          teamSize: msg.teamSize as TeamSize | undefined,
          mapId: msg.mapId as MapId | undefined,
          isPrivate: Boolean(msg.isPrivate),
        });
        joinRoom(client, room, msg.meta as Partial<NetworkPlayerState> | undefined);
        return;
      }

      if (type === 'room:join') {
        const targetId = safeStr(msg.roomId, 64);
        const targetCode = safeStr(msg.code, 10).toUpperCase();
        let found: ServerRoom | undefined;
        if (targetId && rooms.has(targetId)) {
          found = rooms.get(targetId);
        } else if (targetCode) {
          found = Array.from(rooms.values()).find((r) => r.code === targetCode);
        }
        if (!found) {
          sendJson(ws, { type: 'error', message: 'Room not found.' });
          return;
        }
        joinRoom(client, found, msg.meta as Partial<NetworkPlayerState> | undefined);
        return;
      }

      if (type === 'room:matchmake') {
        const mode: GameMode = msg.mode === 'team-deathmatch' ? 'team-deathmatch' : 'battle-royale';
        const mapId: MapId = (msg.mapId as MapId) in MAPS ? (msg.mapId as MapId) : 'city';
        const teamSize: TeamSize =
          msg.teamSize === 'duo' || msg.teamSize === 'squad' ? msg.teamSize : 'solo';

        const open = Array.from(rooms.values()).find(
          (r) =>
            !r.isPrivate &&
            r.mode === mode &&
            r.mapId === mapId &&
            r.clients.size < r.maxPlayers
        );
        const room =
          open ||
          createRoom(client, {
            name: `${MAPS[mapId].name} Public`,
            mode,
            teamSize,
            mapId,
            isPrivate: false,
          });
        joinRoom(client, room, msg.meta as Partial<NetworkPlayerState> | undefined);
        return;
      }

      if (type === 'room:leave') {
        leaveCurrentRoom(client);
        return;
      }

      const room = client.roomId ? rooms.get(client.roomId) : undefined;
      if (!room) return;

      if (type === 'match:start') {
        if (room.hostId !== client.id && room.status !== 'lobby') return;
        room.status = 'active';
        room.redScore = 0;
        room.blueScore = 0;
        for (const p of room.players.values()) {
          p.hp = p.maxHp;
          p.armor = 50;
          p.alive = true;
          p.kills = 0;
          p.deaths = 0;
        }
        broadcastRoom(room, {
          type: 'match:started',
          mode: room.mode,
          mapId: room.mapId,
          teamSize: room.teamSize,
          players: Array.from(room.players.values()),
        });
        broadcastRoomList();
        return;
      }

      if (type === 'player:update') {
        const p = room.players.get(client.id);
        if (!p) return;
        const nx = Number(msg.x);
        const ny = Number(msg.y);
        const nz = Number(msg.z);
        if (Number.isFinite(nx) && Number.isFinite(ny) && Number.isFinite(nz)) {
          // Server sanity bound check against map radius
          const maxR = MAPS[room.mapId].arenaRadius + 40;
          p.x = Math.max(-maxR, Math.min(maxR, nx));
          p.y = Math.max(-5, Math.min(45, ny));
          p.z = Math.max(-maxR, Math.min(maxR, nz));
        }
        if (Number.isFinite(Number(msg.yaw))) p.yaw = Number(msg.yaw);
        if (Number.isFinite(Number(msg.pitch))) p.pitch = Math.max(-1.55, Math.min(1.55, Number(msg.pitch)));
        p.crouching = Boolean(msg.crouching);
        if (typeof msg.weaponId === 'string' && msg.weaponId in WEAPONS) {
          p.weaponId = msg.weaponId as WeaponId;
        }
        if (typeof msg.alive === 'boolean') p.alive = msg.alive;
        if (Number.isFinite(Number(msg.hp))) p.hp = Math.max(0, Math.min(100, Number(msg.hp)));
        if (Number.isFinite(Number(msg.armor))) p.armor = Math.max(0, Math.min(100, Number(msg.armor)));

        broadcastRoom(room, { type: 'player:state', player: p }, client.id);
        return;
      }

      if (type === 'player:shoot') {
        const now = Date.now();
        const wid = typeof msg.weaponId === 'string' && msg.weaponId in WEAPONS ? (msg.weaponId as WeaponId) : 'm4a1';
        const minInterval = Math.max(55, Math.floor(60000 / WEAPONS[wid].rpm) - 25);
        if (now - client.lastShotTs < minInterval) return;
        client.lastShotTs = now;

        const shooter = room.players.get(client.id);
        if (shooter) shooter.lastShotAt = now;

        broadcastRoom(
          room,
          {
            type: 'player:shot',
            shooterId: client.id,
            weaponId: wid,
            origin: msg.origin,
            dir: msg.dir,
            hitPoint: msg.hitPoint,
          },
          client.id
        );
        return;
      }

      if (type === 'player:damage') {
        const targetId = safeStr(msg.targetId, 40);
        const wid = typeof msg.weaponId === 'string' && msg.weaponId in WEAPONS ? (msg.weaponId as WeaponId) : 'm4a1';
        const w = WEAPONS[wid];
        const headshot = Boolean(msg.headshot);
        const rawDmg = Number(msg.damage);
        const maxAllowed = Math.ceil(w.damage * w.pellets * w.headshotMult + 5);
        if (!Number.isFinite(rawDmg) || rawDmg <= 0 || rawDmg > maxAllowed) return;

        const target = room.players.get(targetId);
        const attacker = room.players.get(client.id);
        if (!target || !attacker || !target.alive) return;
        if (room.mode === 'team-deathmatch' && target.team === attacker.team) return;

        // Absorb 40% into armor
        let dmg = Math.round(rawDmg);
        if (target.armor > 0) {
          const absorbed = Math.min(target.armor, Math.round(dmg * 0.45));
          target.armor -= absorbed;
          dmg -= absorbed;
        }
        target.hp = Math.max(0, target.hp - dmg);

        broadcastRoom(room, {
          type: 'player:hit',
          targetId,
          attackerId: client.id,
          hp: target.hp,
          armor: target.armor,
          headshot,
        });

        if (target.hp <= 0) {
          target.alive = false;
          target.deaths += 1;
          attacker.kills += 1;
          if (room.mode === 'team-deathmatch') {
            if (attacker.team === 'red') room.redScore += 1;
            else if (attacker.team === 'blue') room.blueScore += 1;
          }
          const entry: KillFeedEntry = {
            id: `kf-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            killerName: attacker.name,
            victimName: target.name,
            weaponId: wid,
            headshot,
            killerTeam: attacker.team,
            victimTeam: target.team,
            ts: Date.now(),
          };
          broadcastRoom(room, {
            type: 'player:killed',
            kill: entry,
            redScore: room.redScore,
            blueScore: room.blueScore,
          });
        }
        return;
      }

      if (type === 'chat:send') {
        const now = Date.now();
        if (now - client.lastChatTs < 350) return;
        client.lastChatTs = now;
        const text = safeStr(msg.text, 220);
        if (!text) return;
        const p = room.players.get(client.id);
        const chatMsg: ChatMessage = {
          id: `c-${now}-${Math.random().toString(36).slice(2, 6)}`,
          senderId: client.id,
          senderName: client.name,
          team: p?.team,
          text,
          ts: now,
        };
        room.chat.push(chatMsg);
        if (room.chat.length > 80) room.chat.shift();
        broadcastRoom(room, { type: 'chat:message', message: chatMsg });
        return;
      }

      if (type === 'webrtc:signal') {
        const toId = safeStr(msg.toId, 40);
        for (const c of room.clients) {
          if (c.id === toId) {
            sendJson(c.ws, {
              type: 'webrtc:signal',
              fromId: client.id,
              signal: msg.signal,
            });
            break;
          }
        }
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(client);
      clients.delete(clientId);
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Strikepoint server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
