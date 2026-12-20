import type {
  ChatMessage,
  GameMode,
  KillFeedEntry,
  MapId,
  NetworkPlayerState,
  PlayerCustomization,
  PlatformType,
  RoomSummary,
  TeamSize,
  WeaponId,
} from './types.ts';

export interface NetworkCallbacks {
  onStatusChange?: (connected: boolean, selfId: string | null) => void;
  onRoomsUpdate?: (rooms: RoomSummary[]) => void;
  onRoomJoined?: (payload: {
    room: RoomSummary;
    hostId: string;
    selfId: string;
    team: 'red' | 'blue' | 'solo';
    players: NetworkPlayerState[];
    chat: ChatMessage[];
    redScore: number;
    blueScore: number;
  }) => void;
  onPlayerJoined?: (player: NetworkPlayerState) => void;
  onPlayerLeft?: (id: string) => void;
  onPlayerState?: (player: NetworkPlayerState) => void;
  onPlayerShot?: (payload: {
    shooterId: string;
    weaponId: WeaponId;
    origin?: { x: number; y: number; z: number };
    hitPoint?: { x: number; y: number; z: number };
  }) => void;
  onPlayerHit?: (payload: {
    targetId: string;
    attackerId: string;
    hp: number;
    armor: number;
    headshot: boolean;
  }) => void;
  onPlayerKilled?: (payload: { kill: KillFeedEntry; redScore: number; blueScore: number }) => void;
  onMatchStarted?: (payload: {
    mode: GameMode;
    mapId: MapId;
    teamSize: TeamSize;
    players: NetworkPlayerState[];
  }) => void;
  onChatMessage?: (message: ChatMessage) => void;
  onError?: (message: string) => void;
  onHostChanged?: (hostId: string) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private callbacks: NetworkCallbacks = {};
  public connected = false;
  public selfId: string | null = null;
  private playerName = 'Operator';
  private closedByUser = false;

  setCallbacks(cb: NetworkCallbacks): void {
    this.callbacks = cb;
  }

  connect(playerName: string): void {
    this.playerName = playerName;
    this.closedByUser = false;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.connected = true;
        this.send({ type: 'hello', name: this.playerName });
        this.callbacks.onStatusChange?.(true, this.selfId);
      };

      ws.onmessage = (ev) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(ev.data));
        } catch {
          return;
        }
        const type = String(msg.type || '');
        if (type === 'welcome') {
          this.selfId = String(msg.id || '');
          this.callbacks.onStatusChange?.(true, this.selfId);
          if (Array.isArray(msg.rooms)) this.callbacks.onRoomsUpdate?.(msg.rooms as RoomSummary[]);
        } else if (type === 'rooms:list') {
          this.callbacks.onRoomsUpdate?.((msg.rooms as RoomSummary[]) || []);
        } else if (type === 'room:joined') {
          this.callbacks.onRoomJoined?.(
            msg as unknown as Parameters<NonNullable<NetworkCallbacks['onRoomJoined']>>[0]
          );
        } else if (type === 'player:joined') {
          this.callbacks.onPlayerJoined?.(msg.player as NetworkPlayerState);
        } else if (type === 'player:left') {
          this.callbacks.onPlayerLeft?.(String(msg.id));
        } else if (type === 'player:state') {
          this.callbacks.onPlayerState?.(msg.player as NetworkPlayerState);
        } else if (type === 'player:shot') {
          this.callbacks.onPlayerShot?.(
            msg as unknown as Parameters<NonNullable<NetworkCallbacks['onPlayerShot']>>[0]
          );
        } else if (type === 'player:hit') {
          this.callbacks.onPlayerHit?.(
            msg as unknown as Parameters<NonNullable<NetworkCallbacks['onPlayerHit']>>[0]
          );
        } else if (type === 'player:killed') {
          this.callbacks.onPlayerKilled?.(
            msg as unknown as Parameters<NonNullable<NetworkCallbacks['onPlayerKilled']>>[0]
          );
        } else if (type === 'match:started') {
          this.callbacks.onMatchStarted?.(
            msg as unknown as Parameters<NonNullable<NetworkCallbacks['onMatchStarted']>>[0]
          );
        } else if (type === 'chat:message') {
          this.callbacks.onChatMessage?.(msg.message as ChatMessage);
        } else if (type === 'room:host') {
          this.callbacks.onHostChanged?.(String(msg.hostId));
        } else if (type === 'error') {
          this.callbacks.onError?.(String(msg.message || 'Connection error'));
        }
      };

      ws.onclose = () => {
        this.connected = false;
        this.ws = null;
        this.callbacks.onStatusChange?.(false, this.selfId);
        if (!this.closedByUser) {
          this.reconnectTimer = window.setTimeout(() => this.connect(this.playerName), 3000);
        }
      };

      ws.onerror = () => {
        // handled in onclose
      };
    } catch {
      // ignore if WS unavailable
    }
  }

  disconnect(): void {
    this.closedByUser = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
    this.connected = false;
  }

  send(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  updateName(name: string): void {
    this.playerName = name;
    this.send({ type: 'hello', name });
  }

  private buildMeta(custom: PlayerCustomization, platform: PlatformType) {
    return {
      platform,
      weaponId: custom.primaryWeapon,
      characterId: custom.characterId,
      outfitId: custom.outfitId,
      hairId: custom.hairId,
      accessoryId: custom.accessoryId,
    };
  }

  requestRooms(): void {
    this.send({ type: 'rooms:get' });
  }

  matchmake(mode: GameMode, mapId: MapId, teamSize: TeamSize, custom: PlayerCustomization, platform: PlatformType): void {
    this.send({
      type: 'room:matchmake',
      mode,
      mapId,
      teamSize,
      meta: this.buildMeta(custom, platform),
    });
  }

  createRoom(
    name: string,
    mode: GameMode,
    mapId: MapId,
    teamSize: TeamSize,
    isPrivate: boolean,
    custom: PlayerCustomization,
    platform: PlatformType
  ): void {
    this.send({
      type: 'room:create',
      name,
      mode,
      mapId,
      teamSize,
      isPrivate,
      meta: this.buildMeta(custom, platform),
    });
  }

  joinRoomById(roomId: string, custom: PlayerCustomization, platform: PlatformType): void {
    this.send({
      type: 'room:join',
      roomId,
      meta: this.buildMeta(custom, platform),
    });
  }

  joinRoomByCode(code: string, custom: PlayerCustomization, platform: PlatformType): void {
    this.send({
      type: 'room:join',
      code: code.trim().toUpperCase(),
      meta: this.buildMeta(custom, platform),
    });
  }

  leaveRoom(): void {
    this.send({ type: 'room:leave' });
  }

  startMatch(): void {
    this.send({ type: 'match:start' });
  }

  sendChat(text: string): void {
    this.send({ type: 'chat:send', text });
  }

  sendPlayerState(state: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    crouching: boolean;
    weaponId: WeaponId;
    alive: boolean;
    hp: number;
    armor: number;
  }): void {
    this.send({ type: 'player:update', ...state });
  }

  sendShot(
    weaponId: WeaponId,
    origin: { x: number; y: number; z: number },
    hitPoint: { x: number; y: number; z: number }
  ): void {
    this.send({ type: 'player:shoot', weaponId, origin, hitPoint });
  }

  sendDamage(targetId: string, weaponId: WeaponId, damage: number, headshot: boolean): void {
    this.send({ type: 'player:damage', targetId, weaponId, damage, headshot });
  }
}

export const mpClient = new MultiplayerClient();
