import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MAPS, OPTICS, WEAPONS } from './catalog.ts';
import { gameAudio } from './audio.ts';
import { buildMapScene, type BuiltMap } from './maps.ts';
import {
  animateCharacterPose,
  animateCivilianPose,
  buildCharacterModel,
  buildCivilianModel,
  buildLootCrateMesh,
  buildTrafficVehicleMesh,
  buildWeaponMesh,
  type CharacterModelRefs,
  type CivilianModelRefs,
  type TrafficVehicleRefs,
} from './models.ts';
import { mpClient } from './network.ts';
import { createProceduralTextures, type TexturePack } from './textures.ts';
import type {
  ColliderBox,
  FireMode,
  GameMode,
  GameSettings,
  KillFeedEntry,
  LootItemState,
  MapId,
  MatchResultSummary,
  NetworkPlayerState,
  PlayerCustomization,
  SafeZoneState,
  TeamSize,
  WeaponId,
} from './types.ts';

export interface HudSnapshot {
  sceneMode: 'lobby' | 'match';
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  weaponId: WeaponId;
  fireMode: FireMode;
  ammo: number;
  reserve: number;
  reloading: boolean;
  reloadProgress: number;
  ads: boolean;
  spreadPx: number;
  hitmarker: 'none' | 'normal' | 'headshot';
  kills: number;
  deaths: number;
  aliveCount: number;
  totalCount: number;
  redScore: number;
  blueScore: number;
  timerSec: number;
  outsideZone: boolean;
  zonePhase: number;
  zoneShrinking: boolean;
  zoneTimer: number;
  nearbyLoot: string | null;
  pointerLocked: boolean;
  damageFlash: number;
  yaw: number;
  playerX: number;
  playerZ: number;
  playerTeam: 'red' | 'blue' | 'solo';
  zone: SafeZoneState;
  radarUnits: { x: number; z: number; team: 'red' | 'blue' | 'solo'; self?: boolean }[];
}

interface BotActor {
  id: string;
  name: string;
  team: 'red' | 'blue' | 'solo';
  model: CharacterModelRefs;
  pos: THREE.Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  armor: number;
  alive: boolean;
  respawnTimer: number;
  weaponId: WeaponId;
  fireCooldown: number;
  strafeDir: number;
  strafeTimer: number;
  targetPos: THREE.Vector3;
  kills: number;
  deaths: number;
  hitFlashTimer: number;
}

interface RemoteActor {
  id: string;
  state: NetworkPlayerState;
  model: CharacterModelRefs;
  targetPos: THREE.Vector3;
  targetYaw: number;
  lastMovePos: THREE.Vector3;
}

interface TracerEffect {
  line: THREE.Line;
  life: number;
  maxLife: number;
}

interface ParticleEffect {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface TrafficVehicleActor {
  id: string;
  model: TrafficVehicleRefs;
  points: [number, number][];
  segIndex: number;
  segT: number;
  loop: boolean;
  speed: number;
  pos: THREE.Vector3;
  yaw: number;
  hornCooldown: number;
  hitCooldowns: Map<string, number>;
}

interface CivilianActor {
  id: string;
  model: CivilianModelRefs;
  route: [number, number][];
  wpIndex: number;
  pos: THREE.Vector3;
  yaw: number;
  pauseTimer: number;
  panicTimer: number;
  panicDir: THREE.Vector3;
  baseSpeed: number;
}

const _vec3 = new THREE.Vector3();
const _vec3b = new THREE.Vector3();
const _rayDir = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class StrikepointEngine {
  private container: HTMLElement;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: TexturePack;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;

  private mapGroup: THREE.Group | null = null;
  private builtMap: BuiltMap | null = null;
  private currentMapId: MapId = 'city';
  private colliders: ColliderBox[] = [];

  // Lobby showcase hero
  private lobbyGroup = new THREE.Group();
  private lobbyHero: CharacterModelRefs | null = null;
  private lobbyOrbitAngle = 0.5;
  private lobbyOrbitDragging = false;
  private lobbyLastDragX = 0;

  // Match state
  private sceneMode: 'lobby' | 'match' = 'lobby';
  private paused = false;
  private matchMode: GameMode = 'battle-royale';
  private teamSize: TeamSize = 'solo';
  private playerTeam: 'red' | 'blue' | 'solo' = 'solo';
  private matchElapsed = 0;
  private matchDuration = 240;
  private scoreLimit = 25;
  private matchEnded = false;
  private redScore = 0;
  private blueScore = 0;
  private matchStartTime = 0;
  private lootPickedCount = 0;
  private damageDealt = 0;
  private headshotsCount = 0;

  // Player state
  private customization: PlayerCustomization;
  private settings: GameSettings;
  private playerPos = new THREE.Vector3(0, 0, 26);
  private playerVel = new THREE.Vector3();
  private yaw = 0;
  private pitch = 0;
  private eyeHeight = 1.66;
  private grounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private crouching = false;
  private hp = 100;
  private maxHp = 100;
  private armor = 50;
  private maxArmor = 100;
  private alive = true;
  private kills = 0;
  private deaths = 0;
  private stepAccum = 0;
  private damageFlash = 0;
  private hitstopTimer = 0;
  private shakeIntensity = 0;

  // Weapons & viewmodel
  private viewModelRoot = new THREE.Group();
  private weaponMesh: THREE.Group | null = null;
  private muzzleLight = new THREE.PointLight(0xffb84d, 0, 7);
  private muzzleMesh: THREE.Mesh;
  private muzzleTimer = 0;
  private inventory: WeaponId[] = ['m4a1', 'glock17'];
  private activeSlot = 0;
  private fireModes: Record<WeaponId, FireMode> = {
    m4a1: 'auto',
    ak47: 'auto',
    mp5: 'auto',
    r870: 'semi',
    m24: 'semi',
    glock17: 'semi',
  };
  private ammoMap: Record<WeaponId, number> = {
    m4a1: 30,
    ak47: 30,
    mp5: 30,
    r870: 8,
    m24: 5,
    glock17: 17,
  };
  private reserveMap: Record<WeaponId, number> = {
    m4a1: 150,
    ak47: 150,
    mp5: 180,
    r870: 40,
    m24: 35,
    glock17: 85,
  };
  private fireCooldown = 0;
  private reloading = false;
  private reloadTimer = 0;
  private recoilPitchOffset = 0;
  private recoilYawOffset = 0;
  private weaponKick = 0;
  private currentSpread = 0.02;
  private ads = false;
  private hitmarker: 'none' | 'normal' | 'headshot' = 'none';
  private hitmarkerTimer = 0;
  private fireJustPressed = false;
  private burstRemaining = 0;
  private burstTimer = 0;

  // Entities
  private bots: BotActor[] = [];
  private remotes = new Map<string, RemoteActor>();
  private lootItems: (LootItemState & { mesh: THREE.Group })[] = [];
  private worldLifeGroup = new THREE.Group();
  private vehicles: TrafficVehicleActor[] = [];
  private civilians: CivilianActor[] = [];
  private matchGroup = new THREE.Group();
  private zoneMesh: THREE.Mesh;
  private zone: SafeZoneState = {
    cx: 0,
    cz: 0,
    radius: 75,
    targetCx: 0,
    targetCz: 0,
    targetRadius: 42,
    phase: 1,
    shrinkTimer: 22,
    shrinking: false,
  };

  // Pooled FX
  private tracers: TracerEffect[] = [];
  private particles: ParticleEffect[] = [];
  private particleGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
  private raycaster = new THREE.Raycaster();

  // Input state
  private keys = new Set<string>();
  private mouseDown = false;
  private rightMouseDown = false;
  private dragLookActive = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerLocked = false;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchFire = false;
  private touchAds = false;
  private touchCrouch = false;

  // Loop & callbacks
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private lastRenderTs = 0;
  private hudEmitAccum = 0;
  private netEmitAccum = 0;
  private onHudUpdate: (snap: HudSnapshot) => void;
  private onKillFeed: (entry: KillFeedEntry) => void;
  private onMatchEnd: (res: MatchResultSummary, lootPicked: number) => void;

  private boundResize: () => void;
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundBlur: () => void;
  private boundMouseMove: (e: MouseEvent) => void;
  private boundMouseDown: (e: MouseEvent) => void;
  private boundMouseUp: (e: MouseEvent) => void;
  private boundContextMenu: (e: MouseEvent) => void;
  private boundPointerLockChange: () => void;
  private boundWheel: (e: WheelEvent) => void;
  private boundContextLost: (e: Event) => void;

  constructor(
    container: HTMLElement,
    customization: PlayerCustomization,
    settings: GameSettings,
    callbacks: {
      onHudUpdate: (snap: HudSnapshot) => void;
      onKillFeed: (entry: KillFeedEntry) => void;
      onMatchEnd: (res: MatchResultSummary, lootPicked: number) => void;
    }
  ) {
    this.container = container;
    this.customization = customization;
    this.settings = settings;
    this.onHudUpdate = callbacks.onHudUpdate;
    this.onKillFeed = callbacks.onKillFeed;
    this.onMatchEnd = callbacks.onMatchEnd;

    this.isSoftwareGl = detectSoftwareGl();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.backgroundColor = '#000000';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      settings.fov,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.08,
      400
    );
    this.scene.add(this.camera);

    // Mandatory studio environment map for PBR reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 3-point warm/cool lighting rig
    this.hemiLight = new THREE.HemisphereLight(0xa8c8f0, 0x40454d, 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe7c4, 2.3);
    this.sunLight.position.set(55, 80, 42);
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    const d = 58;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 210;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0x7ca7d9, 0.65);
    this.rimLight.position.set(-45, 30, -50);
    this.scene.add(this.rimLight);

    // Procedural textures
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());

    // Viewmodel setup attached to camera
    this.camera.add(this.viewModelRoot);
    this.muzzleMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 0),
      new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.92 })
    );
    this.muzzleMesh.visible = false;
    this.viewModelRoot.add(this.muzzleLight, this.muzzleMesh);
    this.viewModelRoot.visible = false;

    // Safe zone cylinder ring for BR
    this.zoneMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 56, 48, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x3b82f6,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.zoneMesh.visible = false;
    this.scene.add(this.zoneMesh);

    this.scene.add(this.lobbyGroup);
    this.scene.add(this.worldLifeGroup);
    this.scene.add(this.matchGroup);

    this.applyGraphicsSettings();
    this.loadMap('city');
    this.rebuildLobbyHero();
    this.rebuildViewModel();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    this.boundResize = () => this.handleResize();
    this.boundKeyDown = (e) => this.handleKeyDown(e);
    this.boundKeyUp = (e) => this.handleKeyUp(e);
    this.boundBlur = () => {
      this.keys.clear();
      this.mouseDown = false;
      this.rightMouseDown = false;
    };
    this.boundMouseMove = (e) => this.handleMouseMove(e);
    this.boundMouseDown = (e) => this.handleMouseDown(e);
    this.boundMouseUp = (e) => this.handleMouseUp(e);
    this.boundContextMenu = (e) => {
      if (this.sceneMode === 'match') e.preventDefault();
    };
    this.boundPointerLockChange = () => {
      this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    };
    this.boundWheel = (e) => {
      if (this.sceneMode !== 'match' || this.paused) return;
      if (Math.abs(e.deltaY) > 10) {
        this.switchWeaponSlot((this.activeSlot + (e.deltaY > 0 ? 1 : this.inventory.length - 1)) % this.inventory.length);
      }
    };
    this.boundContextLost = (e) => {
      e.preventDefault();
    };

    window.addEventListener('resize', this.boundResize);
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('blur', this.boundBlur);
    window.addEventListener('mousemove', this.boundMouseMove);
    this.renderer.domElement.addEventListener('mousedown', this.boundMouseDown);
    window.addEventListener('mouseup', this.boundMouseUp);
    this.renderer.domElement.addEventListener('contextmenu', this.boundContextMenu);
    document.addEventListener('pointerlockchange', this.boundPointerLockChange);
    window.addEventListener('wheel', this.boundWheel, { passive: true });
    this.renderer.domElement.addEventListener('webglcontextlost', this.boundContextLost);

    this.handleResize();
    this.lastTime = performance.now();
    this.tick();
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.applyGraphicsSettings();
  }

  public applyGraphicsSettings(next?: GameSettings): void {
    if (next) this.settings = next;
    const q = this.settings.graphics;
    const scale = this.settings.resolutionScale || 1;
    const maxDpr = q === 'low' ? 1 : q === 'medium' ? 1.25 : q === 'high' ? 1.6 : 2;
    const dpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, maxDpr) * scale;
    this.renderer.setPixelRatio(Math.max(0.6, dpr));

    const shadowsOn = !this.isSoftwareGl && q !== 'low';
    this.renderer.shadowMap.enabled = shadowsOn;
    this.sunLight.castShadow = shadowsOn;
    const shSize = q === 'ultra' ? 2048 : q === 'high' ? 1024 : 512;
    if (this.sunLight.shadow.mapSize.x !== shSize) {
      this.sunLight.shadow.mapSize.set(shSize, shSize);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }

    const mapDef = MAPS[this.currentMapId];
    const fogMult = q === 'low' ? 1.35 : q === 'medium' ? 1.15 : 1.0;
    this.scene.fog = new THREE.FogExp2(mapDef.fogColor, mapDef.fogDensity * fogMult);
    this.scene.background = new THREE.Color(mapDef.fogColor);
    gameAudio.configure({
      master: this.settings.masterVolume,
      sfx: this.settings.sfxVolume,
      music: this.settings.musicVolume,
      muted: this.settings.muted,
    });
  }

  public updateCustomization(custom: PlayerCustomization): void {
    this.customization = custom;
    this.rebuildLobbyHero();
    if (this.sceneMode === 'lobby') {
      this.inventory[0] = custom.primaryWeapon;
      this.inventory[1] = custom.secondaryWeapon;
      this.rebuildViewModel();
    }
  }

  public loadMap(mapId: MapId): void {
    if (this.mapGroup) {
      this.scene.remove(this.mapGroup);
      this.mapGroup.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (m.material) {
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material.dispose();
        }
      });
    }
    this.currentMapId = mapId;
    const def = MAPS[mapId];
    this.hemiLight.color.set(def.hemiSky);
    this.hemiLight.groundColor.set(def.hemiGround);
    this.hemiLight.intensity = def.hemiIntensity;
    this.sunLight.color.set(def.sunColor);
    this.sunLight.intensity = def.sunIntensity;
    this.sunLight.position.set(...def.sunPos);
    this.scene.fog = new THREE.FogExp2(def.fogColor, def.fogDensity);
    this.scene.background = new THREE.Color(def.fogColor);

    this.builtMap = buildMapScene(mapId, this.textures, this.settings.graphics);
    this.mapGroup = this.builtMap.group;
    this.colliders = this.builtMap.colliders;
    this.scene.add(this.mapGroup);
    this.spawnWorldLife();
  }

  private spawnWorldLife(): void {
    while (this.worldLifeGroup.children.length > 0) {
      this.worldLifeGroup.remove(this.worldLifeGroup.children[0]);
    }
    this.vehicles = [];
    this.civilians = [];
    if (!this.builtMap) return;

    const variants: ('sedan' | 'suv' | 'van' | 'truck')[] = ['sedan', 'suv', 'van', 'truck'];
    const colors = [0x8c2d2d, 0x2f4f6f, 0xd4d9df, 0x455a45, 0xc28f3d, 0x3b3f46, 0x6b4c38];

    // Spawn vehicles moving along road lanes
    let vIdx = 0;
    this.builtMap.roadLanes.forEach((lane, lIdx) => {
      if (lane.points.length < 2) return;
      const perLane = 2;
      for (let i = 0; i < perLane; i++) {
        const variant = variants[(vIdx + lIdx) % variants.length];
        const color = colors[(vIdx * 3 + lIdx) % colors.length];
        const model = buildTrafficVehicleMesh(variant, color);
        const segIndex = (i * Math.max(1, Math.floor(lane.points.length / perLane))) % lane.points.length;
        const p0 = lane.points[segIndex];
        const p1 = lane.points[(segIndex + 1) % lane.points.length];
        const t = i % 2 === 0 ? 0.15 : 0.65;
        const x = THREE.MathUtils.lerp(p0[0], p1[0], t);
        const z = THREE.MathUtils.lerp(p0[1], p1[1], t);
        const yaw = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]);
        model.root.position.set(x, 0, z);
        model.root.rotation.y = yaw;
        this.worldLifeGroup.add(model.root);

        this.vehicles.push({
          id: `veh-${vIdx++}`,
          model,
          points: lane.points,
          segIndex,
          segT: t,
          loop: lane.loop,
          speed: lane.speed + (i % 2 === 0 ? 0.8 : -0.9),
          pos: new THREE.Vector3(x, 0, z),
          yaw,
          hornCooldown: 0,
          hitCooldowns: new Map(),
        });
      }
    });

    // Spawn everyday civilians living their daily lives
    let cIdx = 0;
    this.builtMap.civilianRoutes.forEach((route) => {
      if (route.length < 2) return;
      for (let k = 0; k < 3; k++) {
        const wpIndex = k % route.length;
        const pt = route[wpIndex];
        const model = buildCivilianModel(cIdx * 7 + k, this.textures.contactShadow);
        const x = pt[0] + (Math.random() - 0.5) * 1.4;
        const z = pt[1] + (Math.random() - 0.5) * 1.4;
        model.root.position.set(x, 0, z);
        this.worldLifeGroup.add(model.root);

        this.civilians.push({
          id: `civ-${cIdx++}`,
          model,
          route,
          wpIndex: (wpIndex + 1) % route.length,
          pos: new THREE.Vector3(x, 0, z),
          yaw: Math.random() * Math.PI * 2,
          pauseTimer: Math.random() * 2.5,
          panicTimer: 0,
          panicDir: new THREE.Vector3(),
          baseSpeed: 1.55 + Math.random() * 0.65,
        });
      }
    });
  }

  private rebuildLobbyHero(): void {
    while (this.lobbyGroup.children.length > 0) {
      this.lobbyGroup.remove(this.lobbyGroup.children[0]);
    }
    // Tactical showcase pad seated flush at y=0 in the open map plaza
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(1.85, 2.1, 0.14, 24),
      new THREE.MeshStandardMaterial({ color: 0x1c242e, roughness: 0.42, metalness: 0.65 })
    );
    pad.position.set(0, 0.07, 14);
    pad.receiveShadow = true;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.72, 1.82, 32),
      new THREE.MeshBasicMaterial({ color: 0xe8a838, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.15, 14);
    this.lobbyGroup.add(pad, ring);

    this.lobbyHero = buildCharacterModel({
      characterId: this.customization.characterId,
      outfitId: this.customization.outfitId,
      hairId: this.customization.hairId,
      accessoryId: this.customization.accessoryId,
      weaponId: this.customization.primaryWeapon,
      contactShadowTex: this.textures.contactShadow,
    });
    this.lobbyHero.root.position.set(0, 0.14, 14);
    this.lobbyGroup.add(this.lobbyHero.root);
  }

  private activeWeaponId(): WeaponId {
    return this.inventory[this.activeSlot] || 'm4a1';
  }

  private rebuildViewModel(): void {
    if (this.weaponMesh) {
      this.viewModelRoot.remove(this.weaponMesh);
      this.weaponMesh = null;
    }
    const wid = this.activeWeaponId();
    const skin = this.customization.weaponSkins[wid] || 'factory';
    const optic = this.customization.weaponOptics[wid] || 'iron';
    this.weaponMesh = buildWeaponMesh(wid, skin, optic);
    this.weaponMesh.position.set(0.24, -0.22, -0.45);
    this.viewModelRoot.add(this.weaponMesh);
    this.muzzleMesh.position.set(0.24, -0.18, -1.08);
    this.muzzleLight.position.set(0.24, -0.15, -1.12);
  }

  public startMatch(opts: {
    mode: GameMode;
    teamSize: TeamSize;
    mapId: MapId;
    team?: 'red' | 'blue' | 'solo';
    remotePlayers?: NetworkPlayerState[];
  }): void {
    gameAudio.unlock();
    gameAudio.stopLobbyMusic();
    gameAudio.startAmbience(opts.mapId);

    this.sceneMode = 'match';
    this.paused = false;
    this.matchEnded = false;
    this.matchMode = opts.mode;
    this.teamSize = opts.teamSize;
    this.playerTeam = opts.mode === 'battle-royale' ? 'solo' : opts.team || 'blue';
    this.loadMap(opts.mapId);

    this.lobbyGroup.visible = false;
    this.viewModelRoot.visible = true;
    this.clearMatchEntities();

    this.matchElapsed = 0;
    this.matchStartTime = performance.now();
    this.matchDuration = opts.mode === 'team-deathmatch' ? this.settings.tdmDurationSec : 360;
    this.scoreLimit = this.settings.tdmScoreLimit;
    this.redScore = 0;
    this.blueScore = 0;
    this.kills = 0;
    this.deaths = 0;
    this.damageDealt = 0;
    this.headshotsCount = 0;
    this.lootPickedCount = 0;

    // Weapons reset
    this.inventory = [this.customization.primaryWeapon, this.customization.secondaryWeapon];
    this.activeSlot = 0;
    for (const wid of Object.keys(WEAPONS) as WeaponId[]) {
      this.ammoMap[wid] = WEAPONS[wid].magSize;
      this.reserveMap[wid] = WEAPONS[wid].reserveAmmo;
    }
    this.reloading = false;
    this.reloadTimer = 0;
    this.rebuildViewModel();

    // Reset player spawn
    const sp = this.pickSpawnPoint();
    this.playerPos.copy(sp);
    this.playerVel.set(0, 0, 0);
    this.yaw = Math.atan2(-sp.x, -sp.z);
    this.pitch = 0;
    this.hp = 100;
    this.armor = 50;
    this.alive = true;
    this.damageFlash = 0;

    // Safe zone setup for Battle Royale
    const r = MAPS[opts.mapId].arenaRadius;
    this.zone = {
      cx: 0,
      cz: 0,
      radius: r * 1.05,
      targetCx: (Math.random() - 0.5) * 18,
      targetCz: (Math.random() - 0.5) * 18,
      targetRadius: r * 0.52,
      phase: 1,
      shrinkTimer: 18,
      shrinking: false,
    };
    this.zoneMesh.visible = opts.mode === 'battle-royale';
    this.updateZoneMesh();

    // Spawn loot crates
    this.spawnLootCrates();

    // Spawn bots to guarantee lively crossfire in BR and TDM
    this.spawnMatchBots();

    // Spawn any real remote players already in room
    if (opts.remotePlayers) {
      for (const rp of opts.remotePlayers) {
        if (rp.id !== mpClient.selfId) this.upsertRemotePlayer(rp);
      }
    }

    this.requestPointerLock();
    this.emitHud();
  }

  public exitToLobby(): void {
    this.sceneMode = 'lobby';
    this.paused = false;
    this.matchEnded = true;
    this.keys.clear();
    this.mouseDown = false;
    this.rightMouseDown = false;
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }
    this.clearMatchEntities();
    this.lobbyGroup.visible = true;
    this.viewModelRoot.visible = false;
    this.zoneMesh.visible = false;
    gameAudio.stopAmbience();
    this.emitHud();
  }

  public setPaused(p: boolean): void {
    if (this.sceneMode !== 'match') return;
    this.paused = p;
    if (p) {
      this.keys.clear();
      this.mouseDown = false;
      this.rightMouseDown = false;
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock();
      }
    } else {
      this.requestPointerLock();
    }
  }

  public requestPointerLock(): void {
    if (this.settings.forceTouchControls) return;
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // iframe fallback uses drag-look smoothly
    }
  }

  public setTouchInput(input: {
    moveX?: number;
    moveY?: number;
    lookDx?: number;
    lookDy?: number;
    fire?: boolean;
    ads?: boolean;
    jump?: boolean;
    crouch?: boolean;
    reload?: boolean;
  }): void {
    if (input.moveX !== undefined) this.touchMoveX = input.moveX;
    if (input.moveY !== undefined) this.touchMoveY = input.moveY;
    if (input.lookDx || input.lookDy) {
      const s = 0.0045 * this.settings.touchSensitivity;
      this.yaw -= (input.lookDx || 0) * s;
      const dy = (input.lookDy || 0) * s * (this.settings.invertY ? -1 : 1);
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy, -1.35, 1.35);
    }
    if (input.fire !== undefined) {
      if (input.fire && !this.touchFire) this.fireJustPressed = true;
      this.touchFire = input.fire;
    }
    if (input.ads !== undefined) this.touchAds = input.ads;
    if (input.crouch !== undefined) this.touchCrouch = input.crouch;
    if (input.jump) this.jumpBufferTimer = 0.14;
    if (input.reload) this.triggerReload();
  }

  public switchWeaponSlot(slot: number): void {
    if (slot < 0 || slot >= this.inventory.length || slot === this.activeSlot) return;
    this.activeSlot = slot;
    this.reloading = false;
    this.reloadTimer = 0;
    this.burstRemaining = 0;
    this.rebuildViewModel();
  }

  public cycleFireMode(): void {
    const wid = this.activeWeaponId();
    const modes = WEAPONS[wid].fireModes;
    if (modes.length <= 1) return;
    const idx = modes.indexOf(this.fireModes[wid]);
    this.fireModes[wid] = modes[(idx + 1) % modes.length];
  }

  public triggerReload(): void {
    const wid = this.activeWeaponId();
    const def = WEAPONS[wid];
    if (this.reloading || this.ammoMap[wid] >= def.magSize || this.reserveMap[wid] <= 0) return;
    this.reloading = true;
    this.reloadTimer = def.reloadTime;
    gameAudio.playReload();
  }

  public interactPickup(): void {
    const item = this.findNearestLoot();
    if (!item || item.picked) return;
    item.picked = true;
    item.mesh.visible = false;
    this.lootPickedCount++;
    gameAudio.playPickup();

    if (item.kind === 'armor') {
      this.armor = Math.min(this.maxArmor, this.armor + 45);
    } else if (item.kind === 'medkit') {
      this.hp = Math.min(this.maxHp, this.hp + 55);
    } else if (item.kind === 'ammo') {
      const wid = this.activeWeaponId();
      this.reserveMap[wid] += WEAPONS[wid].magSize * 2;
    } else if (item.kind === 'weapon' && item.weaponId) {
      if (!this.inventory.includes(item.weaponId)) {
        if (this.inventory.length < 3) {
          this.inventory.push(item.weaponId);
          this.activeSlot = this.inventory.length - 1;
        } else {
          this.inventory[this.activeSlot] = item.weaponId;
        }
        this.rebuildViewModel();
      }
      this.ammoMap[item.weaponId] = WEAPONS[item.weaponId].magSize;
      this.reserveMap[item.weaponId] += WEAPONS[item.weaponId].magSize * 2;
    }
  }

  // Real multiplayer hooks
  public upsertRemotePlayer(state: NetworkPlayerState): void {
    if (this.sceneMode !== 'match' || state.id === mpClient.selfId) return;
    const existing = this.remotes.get(state.id);
    if (existing) {
      existing.state = state;
      existing.targetPos.set(state.x, state.y, state.z);
      existing.targetYaw = state.yaw;
      existing.model.root.visible = state.alive;
      return;
    }
    const model = buildCharacterModel({
      characterId: state.characterId,
      outfitId: state.outfitId,
      hairId: state.hairId,
      accessoryId: state.accessoryId,
      weaponId: state.weaponId,
      team: state.team,
      contactShadowTex: this.textures.contactShadow,
      ownerId: state.id,
    });
    model.root.position.set(state.x, state.y, state.z);
    this.matchGroup.add(model.root);
    this.remotes.set(state.id, {
      id: state.id,
      state,
      model,
      targetPos: new THREE.Vector3(state.x, state.y, state.z),
      targetYaw: state.yaw,
      lastMovePos: new THREE.Vector3(state.x, state.y, state.z),
    });
  }

  public removeRemotePlayer(id: string): void {
    const r = this.remotes.get(id);
    if (!r) return;
    this.matchGroup.remove(r.model.root);
    this.remotes.delete(id);
  }

  public handleRemoteShot(shooterId: string, weaponId: WeaponId, origin?: { x: number; y: number; z: number }, hitPoint?: { x: number; y: number; z: number }): void {
    const r = this.remotes.get(shooterId);
    const pos = origin || (r ? { x: r.model.root.position.x, y: r.model.root.position.y + 1.5, z: r.model.root.position.z } : undefined);
    if (pos) {
      gameAudio.playShot(weaponId, pos);
      if (hitPoint) {
        this.spawnTracer(
          new THREE.Vector3(pos.x, pos.y, pos.z),
          new THREE.Vector3(hitPoint.x, hitPoint.y, hitPoint.z),
          0xffd27a
        );
      }
    }
  }

  public applyIncomingHit(hp: number, armor: number): void {
    this.hp = hp;
    this.armor = armor;
    this.damageFlash = 0.65;
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.22);
    if (this.hp <= 0 && this.alive) {
      this.handleLocalDeath();
    }
  }

  private clearMatchEntities(): void {
    while (this.matchGroup.children.length > 0) {
      this.matchGroup.remove(this.matchGroup.children[0]);
    }
    this.bots = [];
    this.remotes.clear();
    this.lootItems = [];
    this.tracers = [];
    this.particles = [];
  }

  private pickSpawnPoint(): THREE.Vector3 {
    const list = this.builtMap?.spawnPoints || [new THREE.Vector3(0, 0, 26)];
    const chosen = list[Math.floor(Math.random() * list.length)].clone();
    chosen.x += (Math.random() - 0.5) * 4;
    chosen.z += (Math.random() - 0.5) * 4;
    return chosen;
  }

  private spawnLootCrates(): void {
    const spawns = this.builtMap?.lootSpawns || [];
    const poolWeapons: WeaponId[] = ['m4a1', 'ak47', 'mp5', 'r870', 'm24'];
    spawns.forEach((pt, idx) => {
      const kind: LootItemState['kind'] =
        idx % 4 === 0 ? 'weapon' : idx % 4 === 1 ? 'armor' : idx % 4 === 2 ? 'medkit' : 'ammo';
      const weaponId = kind === 'weapon' ? poolWeapons[idx % poolWeapons.length] : undefined;
      const mesh = buildLootCrateMesh(kind);
      mesh.position.set(pt.x, 0, pt.z);
      this.matchGroup.add(mesh);
      this.lootItems.push({
        id: `loot-${idx}`,
        kind,
        weaponId,
        x: pt.x,
        y: 0,
        z: pt.z,
        picked: false,
        mesh,
      });
    });
  }

  private spawnMatchBots(): void {
    const names = [
      'Kovacs', 'Reyes', 'Voss', 'Tanakaj', 'Mendez', 'Okafor', 'Lindqvist', 'Novak',
      'Haddad', 'Park', 'Moreau', 'Sokolov', 'Bauer', 'Kerr', 'Chen', 'Silva',
      'Alvarez', 'Hsu', 'Becker', 'Ito', 'Costa', 'Meyer', 'Ndiaye', 'Ward',
    ];
    const wPool: WeaponId[] = ['m4a1', 'ak47', 'mp5', 'r870', 'm24'];
    const totalBots =
      this.matchMode === 'battle-royale'
        ? Math.min(23, Math.max(7, this.settings.brBotCount))
        : 9; // 5v5 feel with player

    for (let i = 0; i < totalBots; i++) {
      const team: 'red' | 'blue' | 'solo' =
        this.matchMode === 'battle-royale'
          ? 'solo'
          : i < 4
          ? this.playerTeam
          : this.playerTeam === 'blue'
          ? 'red'
          : 'blue';
      const sp = this.pickSpawnPoint();
      const wid = wPool[i % wPool.length];
      const model = buildCharacterModel({
        characterId: (['mercer', 'kael', 'sato', 'vance'] as const)[i % 4],
        outfitId:
          team === 'red' ? 'nomad' : team === 'blue' ? 'arctic' : (['obsidian', 'nomad', 'ranger', 'arctic'] as const)[i % 4],
        hairId: (['tactical-helmet', 'visor-helm', 'recon-cap', 'short-fade'] as const)[i % 4],
        accessoryId: (['none', 'goggles', 'comms-pack', 'shoulder-rig'] as const)[i % 4],
        weaponId: wid,
        team,
        contactShadowTex: this.textures.contactShadow,
        ownerId: `bot-${i}`,
      });
      model.root.position.copy(sp);
      this.matchGroup.add(model.root);

      this.bots.push({
        id: `bot-${i}`,
        name: names[i % names.length],
        team,
        model,
        pos: sp,
        yaw: Math.random() * Math.PI * 2,
        hp: 100,
        maxHp: 100,
        armor: 25,
        alive: true,
        respawnTimer: 0,
        weaponId: wid,
        fireCooldown: 0.6 + Math.random() * 0.8,
        strafeDir: Math.random() > 0.5 ? 1 : -1,
        strafeTimer: 1.2 + Math.random() * 2,
        targetPos: this.pickSpawnPoint(),
        kills: 0,
        deaths: 0,
        hitFlashTimer: 0,
      });
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    this.keys.add(e.code);
    if (this.sceneMode !== 'match') return;

    if (e.code === 'Space') {
      e.preventDefault();
      this.jumpBufferTimer = 0.14;
    } else if (e.code === 'KeyR') {
      this.triggerReload();
    } else if (e.code === 'KeyB') {
      this.cycleFireMode();
    } else if (e.code === 'KeyE') {
      this.interactPickup();
    } else if (e.code === 'Digit1') {
      this.switchWeaponSlot(0);
    } else if (e.code === 'Digit2') {
      this.switchWeaponSlot(1);
    } else if (e.code === 'Digit3') {
      this.switchWeaponSlot(2);
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private handleMouseMove(e: MouseEvent): void {
    if (this.sceneMode === 'lobby') {
      if (this.lobbyOrbitDragging) {
        const dx = e.clientX - this.lobbyLastDragX;
        this.lobbyLastDragX = e.clientX;
        this.lobbyOrbitAngle -= dx * 0.008;
      }
      return;
    }
    if (this.paused || !this.alive) return;
    if (this.pointerLocked) {
      const s = 0.0022 * this.settings.mouseSensitivity;
      this.yaw -= e.movementX * s;
      const dy = e.movementY * s * (this.settings.invertY ? -1 : 1);
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy, -1.35, 1.35);
    } else if (this.dragLookActive) {
      const dx = e.clientX - this.lastPointerX;
      const dyRaw = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      const s = 0.0038 * this.settings.mouseSensitivity;
      this.yaw -= dx * s;
      const dy = dyRaw * s * (this.settings.invertY ? -1 : 1);
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy, -1.35, 1.35);
    }
  }

  private handleMouseDown(e: MouseEvent): void {
    gameAudio.unlock();
    if (this.sceneMode === 'lobby') {
      this.lobbyOrbitDragging = true;
      this.lobbyLastDragX = e.clientX;
      return;
    }
    if (this.paused || !this.alive) return;
    if (e.button === 0) {
      if (!this.pointerLocked && !this.settings.forceTouchControls) {
        this.requestPointerLock();
        this.dragLookActive = true;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
      }
      this.mouseDown = true;
      this.fireJustPressed = true;
    } else if (e.button === 2) {
      this.rightMouseDown = true;
    }
  }

  private handleMouseUp(e: MouseEvent): void {
    this.lobbyOrbitDragging = false;
    if (e.button === 0) {
      this.mouseDown = false;
      this.dragLookActive = false;
    } else if (e.button === 2) {
      this.rightMouseDown = false;
    }
  }

  private resolveCollisions(pos: THREE.Vector3, radius = 0.42): void {
    const mapR = MAPS[this.currentMapId].arenaRadius;
    const dist = Math.hypot(pos.x, pos.z);
    if (dist > mapR) {
      pos.x = (pos.x / dist) * mapR;
      pos.z = (pos.z / dist) * mapR;
    }
    for (const box of this.colliders) {
      if (pos.y > box.maxY) continue;
      if (pos.x + radius > box.minX && pos.x - radius < box.maxX && pos.z + radius > box.minZ && pos.z - radius < box.maxZ) {
        const dxL = pos.x + radius - box.minX;
        const dxR = box.maxX - (pos.x - radius);
        const dzT = pos.z + radius - box.minZ;
        const dzB = box.maxZ - (pos.z - radius);
        const minPen = Math.min(dxL, dxR, dzT, dzB);
        if (minPen === dxL) pos.x = box.minX - radius;
        else if (minPen === dxR) pos.x = box.maxX + radius;
        else if (minPen === dzT) pos.z = box.minZ - radius;
        else pos.z = box.maxZ + radius;
      }
    }
  }

  private fireShot(): void {
    const wid = this.activeWeaponId();
    const def = WEAPONS[wid];
    if (this.reloading || this.fireCooldown > 0) return;
    if (this.ammoMap[wid] <= 0) {
      this.triggerReload();
      return;
    }

    this.ammoMap[wid] -= 1;
    this.fireCooldown = 60 / def.rpm;
    this.muzzleTimer = 0.055;
    this.muzzleLight.intensity = 5.5;
    this.muzzleMesh.visible = true;
    this.muzzleMesh.rotation.z = Math.random() * Math.PI;
    this.weaponKick = Math.min(0.14, this.weaponKick + (wid === 'r870' ? 0.12 : wid === 'm24' ? 0.13 : 0.055));
    this.shakeIntensity = Math.max(this.shakeIntensity, wid === 'r870' || wid === 'm24' ? 0.25 : 0.09);

    this.recoilPitchOffset += def.recoilPitch * (this.ads ? 0.65 : 1.0);
    this.recoilYawOffset += (Math.random() - 0.5) * def.recoilYaw;
    this.currentSpread = Math.min(0.12, this.currentSpread + def.spread * 0.65);

    gameAudio.playShot(wid);
    // Nearby civilians panic-jog away from gunfire
    for (const civ of this.civilians) {
      const dx = civ.pos.x - this.playerPos.x;
      const dz = civ.pos.z - this.playerPos.z;
      const d = Math.hypot(dx, dz);
      if (d < 30 && d > 0.1) {
        civ.panicTimer = 4.2 + Math.random() * 2;
        civ.panicDir.set(dx / d, 0, dz / d);
        civ.pauseTimer = 0;
      }
    }

    const targets: THREE.Object3D[] = [];
    for (const bot of this.bots) {
      if (!bot.alive) continue;
      if (this.matchMode === 'team-deathmatch' && bot.team === this.playerTeam) continue;
      targets.push(...bot.model.hitMeshes);
    }
    for (const rem of this.remotes.values()) {
      if (!rem.state.alive) continue;
      if (this.matchMode === 'team-deathmatch' && rem.state.team === this.playerTeam) continue;
      targets.push(...rem.model.hitMeshes);
    }

    const origin = this.camera.position.clone();
    const baseSpread = this.ads ? def.adsSpread : this.currentSpread;
    let firstHitPoint = origin.clone().add(this.camera.getWorldDirection(_vec3).multiplyScalar(75));

    for (let p = 0; p < def.pellets; p++) {
      _rayDir.set((Math.random() - 0.5) * baseSpread * 2, (Math.random() - 0.5) * baseSpread * 2, -1).normalize();
      _rayDir.applyQuaternion(this.camera.quaternion).normalize();
      this.raycaster.set(origin, _rayDir);
      this.raycaster.far = def.range;

      const hits = this.raycaster.intersectObjects(targets, false);
      let hitPt = origin.clone().addScaledVector(_rayDir, Math.min(def.range, 90));

      // Check map obstacle blocking closer than enemy
      let blockedDist = Infinity;
      for (const box of this.colliders) {
        const hitDist = this.rayIntersectsAabb(origin, _rayDir, box);
        if (hitDist !== null && hitDist < blockedDist) blockedDist = hitDist;
      }

      if (hits.length > 0 && hits[0].distance < blockedDist) {
        const h = hits[0];
        hitPt = h.point.clone();
        const ownerId = String(h.object.userData.ownerId || '');
        const isHead = h.object.userData.hitZone === 'head';
        const distFalloff = Math.max(0.55, 1 - h.distance / (def.range * 1.4));
        const dmg = Math.round(def.damage * distFalloff * (isHead ? def.headshotMult : 1));

        this.spawnImpactParticles(hitPt, isHead ? 0xfacc15 : 0xef4444, isHead ? 7 : 4);
        this.hitmarker = isHead ? 'headshot' : 'normal';
        this.hitmarkerTimer = 0.16;
        this.damageDealt += dmg;
        gameAudio.playHitmarker(isHead);

        const bot = this.bots.find((b) => b.id === ownerId);
        if (bot && bot.alive) {
          this.damageBot(bot, dmg, isHead, wid);
        } else if (this.remotes.has(ownerId)) {
          mpClient.sendDamage(ownerId, wid, dmg, isHead);
        }
      } else if (blockedDist < def.range) {
        hitPt = origin.clone().addScaledVector(_rayDir, blockedDist);
        this.spawnImpactParticles(hitPt, 0xc7c2b8, 4);
      }

      if (p === 0) firstHitPoint = hitPt;
      this.spawnTracer(
        origin.clone().addScaledVector(_rayDir, 1.2).add(new THREE.Vector3(0, -0.1, 0)),
        hitPt,
        0xffe4a0
      );
    }

    mpClient.sendShot(
      wid,
      { x: origin.x, y: origin.y, z: origin.z },
      { x: firstHitPoint.x, y: firstHitPoint.y, z: firstHitPoint.z }
    );

    if (this.ammoMap[wid] === 0 && this.reserveMap[wid] > 0) {
      this.triggerReload();
    }
  }

  private rayIntersectsAabb(o: THREE.Vector3, d: THREE.Vector3, b: ColliderBox): number | null {
    let tmin = -Infinity;
    let tmax = Infinity;
    const axes: [number, number, number, number][] = [
      [o.x, d.x, b.minX, b.maxX],
      [o.y, d.y, b.minY, b.maxY],
      [o.z, d.z, b.minZ, b.maxZ],
    ];
    for (const [orig, dir, min, max] of axes) {
      if (Math.abs(dir) < 1e-6) {
        if (orig < min || orig > max) return null;
      } else {
        let t1 = (min - orig) / dir;
        let t2 = (max - orig) / dir;
        if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax || tmax < 0) return null;
      }
    }
    return tmin >= 0 ? tmin : tmax;
  }

  private damageBot(bot: BotActor, rawDmg: number, isHead: boolean, wid: WeaponId): void {
    let dmg = rawDmg;
    if (bot.armor > 0) {
      const abs = Math.min(bot.armor, Math.round(dmg * 0.45));
      bot.armor -= abs;
      dmg -= abs;
    }
    bot.hp -= dmg;
    bot.hitFlashTimer = 0.08;
    bot.targetPos.copy(this.playerPos);

    if (bot.hp <= 0 && bot.alive) {
      bot.alive = false;
      bot.hp = 0;
      bot.deaths += 1;
      bot.respawnTimer = 4.2;
      bot.model.root.visible = false;
      this.kills += 1;
      if (isHead) {
        this.headshotsCount += 1;
        this.hitstopTimer = 0.04;
      }
      if (this.matchMode === 'team-deathmatch') {
        if (this.playerTeam === 'red') this.redScore += 1;
        else this.blueScore += 1;
      }
      gameAudio.playKillConfirm();
      this.onKillFeed({
        id: `kf-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        killerName: 'You',
        victimName: bot.name,
        weaponId: wid,
        headshot: isHead,
        killerTeam: this.playerTeam,
        victimTeam: bot.team,
        ts: Date.now(),
      });
      this.checkMatchEnd();
    }
  }

  private handleLocalDeath(): void {
    this.alive = false;
    this.deaths += 1;
    if (this.matchMode === 'battle-royale') {
      this.finishMatch(false);
    } else {
      // Respawn in TDM after 2.4s
      window.setTimeout(() => {
        if (this.sceneMode !== 'match' || this.matchEnded) return;
        const sp = this.pickSpawnPoint();
        this.playerPos.copy(sp);
        this.hp = 100;
        this.armor = 50;
        this.alive = true;
        this.ammoMap[this.activeWeaponId()] = WEAPONS[this.activeWeaponId()].magSize;
      }, 2400);
    }
  }

  private spawnTracer(from: THREE.Vector3, to: THREE.Vector3, color: number): void {
    const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.78 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.08, maxLife: 0.08 });
  }

  private spawnImpactParticles(pt: THREE.Vector3, color: number, count: number): void {
    const budget = this.settings.graphics === 'low' ? 18 : 48;
    if (this.particles.length > budget) return;
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.particleGeo, mat);
      m.position.copy(pt);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3((Math.random() - 0.5) * 6, 1.5 + Math.random() * 4, (Math.random() - 0.5) * 6),
        life: 0.25 + Math.random() * 0.2,
        maxLife: 0.45,
      });
    }
  }

  private findNearestLoot(): (LootItemState & { mesh: THREE.Group }) | null {
    let best: (LootItemState & { mesh: THREE.Group }) | null = null;
    let bestD = 3.2;
    for (const it of this.lootItems) {
      if (it.picked) continue;
      const d = Math.hypot(this.playerPos.x - it.x, this.playerPos.z - it.z);
      if (d < bestD) {
        bestD = d;
        best = it;
      }
    }
    return best;
  }

  private updateBots(dt: number, elapsedSec: number): void {
    for (const bot of this.bots) {
      if (!bot.alive) {
        if (this.matchMode === 'team-deathmatch') {
          bot.respawnTimer -= dt;
          if (bot.respawnTimer <= 0) {
            const sp = this.pickSpawnPoint();
            bot.pos.copy(sp);
            bot.hp = 100;
            bot.armor = 25;
            bot.alive = true;
            bot.model.root.position.copy(sp);
            bot.model.root.visible = true;
          }
        }
        continue;
      }

      if (bot.hitFlashTimer > 0) {
        bot.hitFlashTimer -= dt;
      }

      // Battle Royale zone pressure
      if (this.matchMode === 'battle-royale') {
        const dz = Math.hypot(bot.pos.x - this.zone.cx, bot.pos.z - this.zone.cz);
        if (dz > this.zone.radius) {
          bot.hp -= 5.5 * dt;
          bot.targetPos.set(this.zone.cx, 0, this.zone.cz);
          if (bot.hp <= 0) {
            bot.alive = false;
            bot.model.root.visible = false;
            this.onKillFeed({
              id: `kf-${Date.now()}-${bot.id}`,
              killerName: 'Storm Zone',
              victimName: bot.name,
              weaponId: 'zone',
              headshot: false,
              killerTeam: 'solo',
              victimTeam: bot.team,
              ts: Date.now(),
            });
            this.checkMatchEnd();
            continue;
          }
        }
      }

      // Find nearest visible enemy (player or opposing bot)
      let targetDist = Infinity;
      let targetPoint: THREE.Vector3 | null = null;
      let targetIsPlayer = false;
      let targetBot: BotActor | null = null;

      if (this.alive && (this.matchMode === 'battle-royale' || bot.team !== this.playerTeam)) {
        const d = bot.pos.distanceTo(this.playerPos);
        if (d < 52 && d < targetDist) {
          targetDist = d;
          targetPoint = this.playerPos;
          targetIsPlayer = true;
        }
      }
      for (const other of this.bots) {
        if (other === bot || !other.alive) continue;
        if (this.matchMode === 'team-deathmatch' && other.team === bot.team) continue;
        const d = bot.pos.distanceTo(other.pos);
        if (d < 46 && d < targetDist) {
          targetDist = d;
          targetPoint = other.pos;
          targetIsPlayer = false;
          targetBot = other;
        }
      }

      bot.strafeTimer -= dt;
      if (bot.strafeTimer <= 0) {
        bot.strafeDir *= -1;
        bot.strafeTimer = 1.4 + Math.random() * 2.1;
      }

      let moveSpeed = 0;
      if (targetPoint && targetDist < 42) {
        const dx = targetPoint.x - bot.pos.x;
        const dz = targetPoint.z - bot.pos.z;
        bot.yaw = Math.atan2(dx, dz);

        // Tactical strafe & range control
        const fwdX = Math.sin(bot.yaw);
        const fwdZ = Math.cos(bot.yaw);
        const rightX = Math.cos(bot.yaw);
        const rightZ = -Math.sin(bot.yaw);
        const approach = targetDist > 18 ? 0.65 : targetDist < 9 ? -0.45 : 0;
        const mx = fwdX * approach + rightX * bot.strafeDir * 0.7;
        const mz = fwdZ * approach + rightZ * bot.strafeDir * 0.7;
        bot.pos.x += mx * 4.3 * dt;
        bot.pos.z += mz * 4.3 * dt;
        moveSpeed = 4.3;

        // Fire check with line-of-sight obstacle test
        bot.fireCooldown -= dt;
        if (bot.fireCooldown <= 0) {
          const from = _vec3.set(bot.pos.x, 1.45, bot.pos.z);
          const to = _vec3b.set(targetPoint.x, 1.35, targetPoint.z);
          const dir = to.clone().sub(from);
          const dist = dir.length();
          dir.normalize();
          let blocked = false;
          for (const box of this.colliders) {
            const hit = this.rayIntersectsAabb(from, dir, box);
            if (hit !== null && hit < dist) {
              blocked = true;
              break;
            }
          }
          if (!blocked) {
            const w = WEAPONS[bot.weaponId];
            bot.fireCooldown = Math.max(0.5, 60 / w.rpm * 2.6) + Math.random() * 0.35;
            gameAudio.playShot(bot.weaponId, { x: bot.pos.x, y: 1.4, z: bot.pos.z });
            for (const civ of this.civilians) {
              const cdx = civ.pos.x - bot.pos.x;
              const cdz = civ.pos.z - bot.pos.z;
              const cd = Math.hypot(cdx, cdz);
              if (cd < 22 && cd > 0.1) {
                civ.panicTimer = 3.5 + Math.random() * 1.5;
                civ.panicDir.set(cdx / cd, 0, cdz / cd);
                civ.pauseTimer = 0;
              }
            }
            const endPt = to.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 1.4));
            this.spawnTracer(from.clone(), endPt, 0xffa86b);

            const hitChance = THREE.MathUtils.clamp(0.46 - dist * 0.006, 0.14, 0.45);
            if (Math.random() < hitChance) {
              const dmg = Math.round(w.damage * 0.42);
              if (targetIsPlayer && this.alive) {
                this.applyIncomingHit(
                  Math.max(0, this.hp - Math.round(dmg * (this.armor > 0 ? 0.55 : 1))),
                  Math.max(0, this.armor - Math.round(dmg * 0.45))
                );
                if (this.hp <= 0) {
                  this.onKillFeed({
                    id: `kf-${Date.now()}-${bot.id}`,
                    killerName: bot.name,
                    victimName: 'You',
                    weaponId: bot.weaponId,
                    headshot: false,
                    killerTeam: bot.team,
                    victimTeam: this.playerTeam,
                    ts: Date.now(),
                  });
                }
              } else if (targetBot && targetBot.alive) {
                targetBot.hp -= dmg;
                if (targetBot.hp <= 0) {
                  targetBot.alive = false;
                  targetBot.deaths++;
                  targetBot.respawnTimer = 4.2;
                  targetBot.model.root.visible = false;
                  bot.kills++;
                  if (this.matchMode === 'team-deathmatch') {
                    if (bot.team === 'red') this.redScore++;
                    else this.blueScore++;
                  }
                  this.onKillFeed({
                    id: `kf-${Date.now()}-${bot.id}-${targetBot.id}`,
                    killerName: bot.name,
                    victimName: targetBot.name,
                    weaponId: bot.weaponId,
                    headshot: false,
                    killerTeam: bot.team,
                    victimTeam: targetBot.team,
                    ts: Date.now(),
                  });
                  this.checkMatchEnd();
                }
              }
            }
          }
        }
      } else {
        const dx = bot.targetPos.x - bot.pos.x;
        const dz = bot.targetPos.z - bot.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 3.2) {
          bot.targetPos.copy(this.pickSpawnPoint());
        } else {
          bot.yaw = Math.atan2(dx, dz);
          bot.pos.x += (dx / d) * 4.8 * dt;
          bot.pos.z += (dz / d) * 4.8 * dt;
          moveSpeed = 4.8;
        }
      }

      this.resolveCollisions(bot.pos, 0.48);
      bot.model.root.position.set(bot.pos.x, 0, bot.pos.z);
      bot.model.root.rotation.y = bot.yaw;
      animateCharacterPose(bot.model, elapsedSec + bot.pos.x * 0.1, moveSpeed, false, 'ready');
    }
  }

  private updateZone(dt: number): void {
    if (this.matchMode !== 'battle-royale') return;
    this.zone.shrinkTimer -= dt;
    if (!this.zone.shrinking && this.zone.shrinkTimer <= 0) {
      this.zone.shrinking = true;
      this.zone.shrinkTimer = 18;
    } else if (this.zone.shrinking) {
      const rate = 0.08 * dt;
      this.zone.radius = THREE.MathUtils.damp(this.zone.radius, this.zone.targetRadius, 0.35, dt);
      this.zone.cx = THREE.MathUtils.lerp(this.zone.cx, this.zone.targetCx, rate);
      this.zone.cz = THREE.MathUtils.lerp(this.zone.cz, this.zone.targetCz, rate);
      if (this.zone.shrinkTimer <= 0) {
        this.zone.shrinking = false;
        this.zone.phase += 1;
        this.zone.targetRadius = Math.max(8, this.zone.radius * 0.52);
        this.zone.shrinkTimer = 16;
      }
    }
    this.updateZoneMesh();

    if (this.alive) {
      const d = Math.hypot(this.playerPos.x - this.zone.cx, this.playerPos.z - this.zone.cz);
      if (d > this.zone.radius) {
        this.hp = Math.max(0, this.hp - (3.5 + this.zone.phase) * dt);
        this.damageFlash = Math.max(this.damageFlash, 0.25);
        if (this.hp <= 0) {
          this.handleLocalDeath();
        }
      }
    }
  }

  private updateZoneMesh(): void {
    this.zoneMesh.position.set(this.zone.cx, 26, this.zone.cz);
    this.zoneMesh.scale.set(this.zone.radius, 1, this.zone.radius);
  }

  private getAliveCount(): { alive: number; total: number } {
    const botAlive = this.bots.filter((b) => b.alive).length;
    const remAlive = Array.from(this.remotes.values()).filter((r) => r.state.alive).length;
    return {
      alive: (this.alive ? 1 : 0) + botAlive + remAlive,
      total: 1 + this.bots.length + this.remotes.size,
    };
  }

  private checkMatchEnd(): void {
    if (this.matchEnded) return;
    if (this.matchMode === 'battle-royale') {
      const { alive } = this.getAliveCount();
      if (this.alive && alive <= 1) {
        this.finishMatch(true);
      }
    } else {
      if (this.redScore >= this.scoreLimit || this.blueScore >= this.scoreLimit) {
        const won = this.playerTeam === 'red' ? this.redScore >= this.blueScore : this.blueScore >= this.redScore;
        this.finishMatch(won);
      }
    }
  }

  private finishMatch(victory: boolean): void {
    if (this.matchEnded) return;
    this.matchEnded = true;
    this.paused = true;
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }
    const { alive, total } = this.getAliveCount();
    const xpEarned = (victory ? 320 : 120) + this.kills * 55 + this.headshotsCount * 35;
    const creditsEarned = (victory ? 180 : 65) + this.kills * 25;
    const rankDelta = victory ? 48 + this.kills * 4 : this.kills >= 3 ? 12 : -14;

    this.onMatchEnd(
      {
        victory,
        mode: this.matchMode,
        mapId: this.currentMapId,
        kills: this.kills,
        deaths: this.deaths,
        headshots: this.headshotsCount,
        damage: Math.round(this.damageDealt),
        placement: victory ? 1 : Math.max(2, alive + 1),
        totalPlayers: total,
        redScore: this.redScore,
        blueScore: this.blueScore,
        xpEarned,
        creditsEarned,
        rankDelta,
        durationSec: Math.round((performance.now() - this.matchStartTime) / 1000),
      },
      this.lootPickedCount
    );
  }

  private emitHud(): void {
    const wid = this.activeWeaponId();
    const def = WEAPONS[wid];
    const { alive, total } = this.getAliveCount();
    const nearby = this.findNearestLoot();
    const outsideZone =
      this.matchMode === 'battle-royale' &&
      Math.hypot(this.playerPos.x - this.zone.cx, this.playerPos.z - this.zone.cz) > this.zone.radius;

    const radarUnits: HudSnapshot['radarUnits'] = [
      { x: this.playerPos.x, z: this.playerPos.z, team: this.playerTeam, self: true },
    ];
    for (const b of this.bots) {
      if (b.alive) radarUnits.push({ x: b.pos.x, z: b.pos.z, team: b.team });
    }
    for (const r of this.remotes.values()) {
      if (r.state.alive) radarUnits.push({ x: r.model.root.position.x, z: r.model.root.position.z, team: r.state.team });
    }

    this.onHudUpdate({
      sceneMode: this.sceneMode,
      hp: Math.ceil(this.hp),
      maxHp: this.maxHp,
      armor: Math.ceil(this.armor),
      maxArmor: this.maxArmor,
      weaponId: wid,
      fireMode: this.fireModes[wid],
      ammo: this.ammoMap[wid],
      reserve: this.reserveMap[wid],
      reloading: this.reloading,
      reloadProgress: this.reloading ? 1 - this.reloadTimer / def.reloadTime : 0,
      ads: this.ads,
      spreadPx: Math.round((this.ads ? def.adsSpread : this.currentSpread) * 420),
      hitmarker: this.hitmarker,
      kills: this.kills,
      deaths: this.deaths,
      aliveCount: alive,
      totalCount: total,
      redScore: this.redScore,
      blueScore: this.blueScore,
      timerSec: Math.max(0, Math.ceil(this.matchDuration - this.matchElapsed)),
      outsideZone,
      zonePhase: this.zone.phase,
      zoneShrinking: this.zone.shrinking,
      zoneTimer: Math.max(0, Math.ceil(this.zone.shrinkTimer)),
      nearbyLoot: nearby
        ? nearby.kind === 'weapon' && nearby.weaponId
          ? WEAPONS[nearby.weaponId].name
          : nearby.kind === 'armor'
          ? 'Armor Plate'
          : nearby.kind === 'medkit'
          ? 'Field Medkit'
          : 'Ammo Pack'
        : null,
      pointerLocked: this.pointerLocked,
      damageFlash: this.damageFlash,
      yaw: this.yaw,
      playerX: this.playerPos.x,
      playerZ: this.playerPos.z,
      playerTeam: this.playerTeam,
      zone: { ...this.zone },
      radarUnits,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    // Optional FPS cap on real GPUs
    if (!this.isSoftwareGl && this.settings.fpsCap > 0) {
      const minGap = 1000 / this.settings.fpsCap;
      if (now - this.lastRenderTs < minGap - 1) {
        this.frameId = requestAnimationFrame(this.tick);
        return;
      }
    }
    this.lastRenderTs = now;

    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    const elapsedSec = now * 0.001;

    // Animated environment props
    if (this.builtMap?.radarProp) {
      this.builtMap.radarProp.rotation.y += dt * 0.55;
    }
    if (this.builtMap?.waterMesh) {
      this.builtMap.waterMesh.position.y = 0.12 + Math.sin(elapsedSec * 1.4) * 0.06;
    }

    // Always animate living civilians & moving road traffic (in both Lobby backdrop & active Match)
    if (!this.paused || this.sceneMode === 'lobby') {
      this.updateCivilians(dt, elapsedSec);
      this.updateVehicles(dt);
    }

    if (this.sceneMode === 'lobby') {
      if (!this.lobbyOrbitDragging) {
        this.lobbyOrbitAngle += dt * 0.16;
      }
      const dist = 4.6;
      this.camera.position.set(
        Math.sin(this.lobbyOrbitAngle) * dist,
        1.95,
        14 + Math.cos(this.lobbyOrbitAngle) * dist
      );
      this.camera.lookAt(0, 1.15, 14);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 46, 5, dt);
      this.camera.updateProjectionMatrix();

      if (this.lobbyHero) {
        animateCharacterPose(this.lobbyHero, elapsedSec, 0, false, this.customization.animId);
      }
    } else {
      // Match simulation
      if (!this.paused && !this.matchEnded) {
        if (this.hitstopTimer > 0) {
          this.hitstopTimer -= dt;
        } else {
          this.matchElapsed += dt;
          if (this.matchMode === 'team-deathmatch' && this.matchElapsed >= this.matchDuration) {
            const won =
              this.playerTeam === 'red' ? this.redScore >= this.blueScore : this.blueScore >= this.redScore;
            this.finishMatch(won);
          }

          this.updatePlayer(dt, elapsedSec);
          this.updateBots(dt, elapsedSec);
          this.updateZone(dt);
        }
      }

      // Interpolate remote multiplayer players
      for (const rem of this.remotes.values()) {
        rem.model.root.position.lerp(rem.targetPos, Math.min(1, dt * 10));
        rem.model.root.rotation.y = THREE.MathUtils.damp(rem.model.root.rotation.y, rem.targetYaw, 10, dt);
        const spd = rem.model.root.position.distanceTo(rem.lastMovePos) / Math.max(dt, 0.01);
        rem.lastMovePos.copy(rem.model.root.position);
        animateCharacterPose(rem.model, elapsedSec, spd, rem.state.crouching);
      }

      // Spin loot crates subtly
      for (const it of this.lootItems) {
        if (!it.picked) it.mesh.rotation.y += dt * 0.9;
      }

      // Update tracers & particles
      for (let i = this.tracers.length - 1; i >= 0; i--) {
        const tr = this.tracers[i];
        tr.life -= dt;
        (tr.line.material as THREE.LineBasicMaterial).opacity = Math.max(0, tr.life / tr.maxLife);
        if (tr.life <= 0) {
          this.scene.remove(tr.line);
          tr.line.geometry.dispose();
          (tr.line.material as THREE.Material).dispose();
          this.tracers.splice(i, 1);
        }
      }
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        p.vel.y -= 14 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.scale.setScalar(Math.max(0.01, p.life / p.maxLife));
        if (p.life <= 0) {
          this.scene.remove(p.mesh);
          this.particles.splice(i, 1);
        }
      }

      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.075) {
        this.hudEmitAccum = 0;
        this.emitHud();
      }

      this.netEmitAccum += dt;
      if (this.netEmitAccum >= 0.08 && mpClient.connected) {
        this.netEmitAccum = 0;
        mpClient.sendPlayerState({
          x: this.playerPos.x,
          y: this.playerPos.y,
          z: this.playerPos.z,
          yaw: this.yaw,
          pitch: this.pitch,
          crouching: this.crouching,
          weaponId: this.activeWeaponId(),
          alive: this.alive,
          hp: this.hp,
          armor: this.armor,
        });
      }
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) this.afterDraw(this.tick);
    else this.frameId = requestAnimationFrame(this.tick);
  };

  private updateCivilians(dt: number, elapsedSec: number): void {
    for (const civ of this.civilians) {
      let spd = 0;
      if (civ.panicTimer > 0) {
        civ.panicTimer -= dt;
        spd = 4.6;
        civ.pos.x += civ.panicDir.x * spd * dt;
        civ.pos.z += civ.panicDir.z * spd * dt;
        civ.yaw = Math.atan2(civ.panicDir.x, civ.panicDir.z);
        this.resolveCollisions(civ.pos, 0.36);
      } else if (civ.pauseTimer > 0) {
        civ.pauseTimer -= dt;
      } else {
        const target = civ.route[civ.wpIndex];
        const dx = target[0] - civ.pos.x;
        const dz = target[1] - civ.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 1.1) {
          civ.wpIndex = (civ.wpIndex + 1) % civ.route.length;
          if (Math.random() < 0.45) civ.pauseTimer = 1.4 + Math.random() * 2.8;
        } else {
          spd = civ.baseSpeed;
          civ.pos.x += (dx / dist) * spd * dt;
          civ.pos.z += (dz / dist) * spd * dt;
          civ.yaw = Math.atan2(dx, dz);
        }
      }
      civ.model.root.position.set(civ.pos.x, 0, civ.pos.z);
      civ.model.root.rotation.y = THREE.MathUtils.damp(civ.model.root.rotation.y, civ.yaw, 9, dt);
      animateCivilianPose(civ.model, elapsedSec + civ.pos.z * 0.12, spd, civ.panicTimer > 0);
    }
  }

  private updateVehicles(dt: number): void {
    for (const v of this.vehicles) {
      const p0 = v.points[v.segIndex];
      const nextIdx = v.loop
        ? (v.segIndex + 1) % v.points.length
        : Math.min(v.points.length - 1, v.segIndex + 1);
      const p1 = v.points[nextIdx];
      const segDx = p1[0] - p0[0];
      const segDz = p1[1] - p0[1];
      const segLen = Math.max(0.01, Math.hypot(segDx, segDz));

      v.segT += (v.speed * dt) / segLen;
      if (v.segT >= 1) {
        v.segT -= 1;
        if (v.loop) {
          v.segIndex = (v.segIndex + 1) % v.points.length;
        } else {
          if (v.segIndex + 1 >= v.points.length - 1) v.segIndex = 0;
          else v.segIndex += 1;
        }
      }

      const cp0 = v.points[v.segIndex];
      const cp1 = v.points[v.loop ? (v.segIndex + 1) % v.points.length : Math.min(v.points.length - 1, v.segIndex + 1)];
      const nx = THREE.MathUtils.lerp(cp0[0], cp1[0], v.segT);
      const nz = THREE.MathUtils.lerp(cp0[1], cp1[1], v.segT);
      const moveX = nx - v.pos.x;
      const moveZ = nz - v.pos.z;
      v.pos.set(nx, 0, nz);
      const targetYaw = Math.atan2(cp1[0] - cp0[0], cp1[1] - cp0[1]);
      v.yaw = THREE.MathUtils.damp(v.yaw, targetYaw, 10, dt);

      v.model.root.position.set(v.pos.x, 0, v.pos.z);
      v.model.root.rotation.y = v.yaw;
      const spin = v.speed * dt * 2.4;
      for (const w of v.model.wheels) {
        w.rotation.x += spin;
      }

      // Tick down hit cooldowns
      v.hornCooldown = Math.max(0, v.hornCooldown - dt);
      for (const [key, cd] of v.hitCooldowns.entries()) {
        if (cd - dt <= 0) v.hitCooldowns.delete(key);
        else v.hitCooldowns.set(key, cd - dt);
      }

      if (this.sceneMode !== 'match' || this.matchEnded) continue;

      const sinY = Math.sin(v.yaw);
      const cosY = Math.cos(v.yaw);
      const checkHit = (tx: number, tz: number, extraR: number) => {
        const rx = tx - v.pos.x;
        const rz = tz - v.pos.z;
        const localZ = rx * sinY + rz * cosY;
        const localX = rx * cosY - rz * sinY;
        return Math.abs(localX) < v.model.halfWidth + extraR && Math.abs(localZ) < v.model.halfLength + extraR;
      };

      // Vehicle hits fighting bots
      for (const bot of this.bots) {
        if (!bot.alive || v.hitCooldowns.has(bot.id)) continue;
        if (checkHit(bot.pos.x, bot.pos.z, 0.45)) {
          v.hitCooldowns.set(bot.id, 0.85);
          const dmg = Math.round(58 + v.speed * 4.2);
          bot.hp -= dmg;
          bot.armor = Math.max(0, bot.armor - 20);
          // Knockback perpendicular + forward
          bot.pos.x += sinY * 3.8 + (Math.random() > 0.5 ? cosY : -cosY) * 2.2;
          bot.pos.z += cosY * 3.8 + (Math.random() > 0.5 ? -sinY : sinY) * 2.2;
          this.resolveCollisions(bot.pos, 0.48);
          this.spawnImpactParticles(new THREE.Vector3(bot.pos.x, 1.0, bot.pos.z), 0xef4444, 8);
          gameAudio.playVehicleImpact({ x: v.pos.x, y: 1.0, z: v.pos.z });
          if (bot.hp <= 0) {
            bot.alive = false;
            bot.hp = 0;
            bot.deaths += 1;
            bot.respawnTimer = 4.2;
            bot.model.root.visible = false;
            this.onKillFeed({
              id: `kf-${Date.now()}-${v.id}-${bot.id}`,
              killerName: 'Traffic',
              victimName: bot.name,
              weaponId: 'vehicle',
              headshot: false,
              killerTeam: 'solo',
              victimTeam: bot.team,
              ts: Date.now(),
            });
            this.checkMatchEnd();
          }
        }
      }

      // Honk warning if player is right ahead on the road
      if (this.alive && v.hornCooldown <= 0) {
        const rx = this.playerPos.x - v.pos.x;
        const rz = this.playerPos.z - v.pos.z;
        const localZ = rx * sinY + rz * cosY;
        const localX = rx * cosY - rz * sinY;
        if (localZ > v.model.halfLength && localZ < v.model.halfLength + 9 && Math.abs(localX) < v.model.halfWidth + 1.4) {
          gameAudio.playCarHorn({ x: v.pos.x, y: 1.0, z: v.pos.z });
          v.hornCooldown = 2.6;
        }
      }

      // Vehicle hits the player
      if (this.alive && !v.hitCooldowns.has('player') && checkHit(this.playerPos.x, this.playerPos.z, 0.42)) {
        v.hitCooldowns.set('player', 0.9);
        const rawDmg = Math.round(32 + v.speed * 2.6);
        const nextArmor = Math.max(0, this.armor - Math.round(rawDmg * 0.4));
        const nextHp = Math.max(0, this.hp - Math.round(rawDmg * (this.armor > 0 ? 0.65 : 1)));
        // Knock player aside
        const side = Math.sin(Math.atan2(this.playerPos.x - v.pos.x, this.playerPos.z - v.pos.z) - v.yaw) >= 0 ? 1 : -1;
        this.playerPos.x += (sinY * 2.6 + cosY * side * 3.0) + moveX * 0.4;
        this.playerPos.z += (cosY * 2.6 - sinY * side * 3.0) + moveZ * 0.4;
        this.playerVel.y = 4.6;
        this.grounded = false;
        this.resolveCollisions(this.playerPos, 0.42);
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.45);
        gameAudio.playVehicleImpact({ x: this.playerPos.x, y: 1.0, z: this.playerPos.z });
        this.applyIncomingHit(nextHp, nextArmor);
        if (nextHp <= 0) {
          this.onKillFeed({
            id: `kf-${Date.now()}-${v.id}-player`,
            killerName: 'Traffic',
            victimName: 'You',
            weaponId: 'vehicle',
            headshot: false,
            killerTeam: 'solo',
            victimTeam: this.playerTeam,
            ts: Date.now(),
          });
        }
      }
    }
  }

  private updatePlayer(dt: number, elapsedSec: number): void {
    const wid = this.activeWeaponId();
    const def = WEAPONS[wid];

    this.damageFlash = Math.max(0, this.damageFlash - dt * 1.8);
    this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 12, dt);
    if (this.hitmarkerTimer > 0) {
      this.hitmarkerTimer -= dt;
      if (this.hitmarkerTimer <= 0) this.hitmarker = 'none';
    }
    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this.muzzleTimer <= 0) {
        this.muzzleMesh.visible = false;
        this.muzzleLight.intensity = 0;
      }
    }

    // Input movement vector
    let ix = this.touchMoveX;
    let iz = this.touchMoveY;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iz += 1;

    const len = Math.hypot(ix, iz);
    if (len > 1) {
      ix /= len;
      iz /= len;
    }

    this.crouching = this.keys.has('KeyC') || this.keys.has('ControlLeft') || this.touchCrouch;
    this.ads = this.rightMouseDown || this.touchAds;
    const sprinting = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && iz < -0.1 && !this.crouching && !this.ads;

    const baseSpeed = this.crouching ? 4.2 : sprinting ? 9.4 : 6.6;
    const speed = baseSpeed * def.moveSpeedMult * (this.ads ? 0.72 : 1);

    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const moveX = (-sinY * -iz + cosY * ix) * speed;
    const moveZ = (-cosY * -iz - sinY * ix) * speed;

    this.playerPos.x += moveX * dt;
    this.playerPos.z += moveZ * dt;

    // Jump buffering & coyote time
    if (this.grounded) this.coyoteTimer = 0.12;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);

    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
      if (this.coyoteTimer > 0) {
        this.playerVel.y = 7.4;
        this.grounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
      }
    }

    this.playerVel.y -= 21 * dt;
    this.playerPos.y += this.playerVel.y * dt;
    if (this.playerPos.y <= 0) {
      this.playerPos.y = 0;
      this.playerVel.y = 0;
      this.grounded = true;
    }

    this.resolveCollisions(this.playerPos, 0.42);

    // Smooth eye height & FOV ADS zoom
    const targetEye = this.crouching ? 1.08 : 1.66;
    this.eyeHeight = THREE.MathUtils.damp(this.eyeHeight, targetEye, 12, dt);

    const opticId = this.customization.weaponOptics[wid] || 'iron';
    const opticBonus = OPTICS.find((o) => o.id === opticId)?.fovBonus || 0;
    const targetFov = this.ads
      ? Math.max(20, def.adsFov - opticBonus * 0.6)
      : sprinting
      ? this.settings.fov + 5
      : this.settings.fov;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 11, dt);
    this.camera.updateProjectionMatrix();

    // Footstep cadence
    const horizSpeed = Math.hypot(moveX, moveZ);
    if (this.grounded && horizSpeed > 1.2) {
      this.stepAccum += horizSpeed * dt;
      if (this.stepAccum > (sprinting ? 2.5 : 2.9)) {
        this.stepAccum = 0;
        gameAudio.playFootstep(sprinting);
      }
    }

    // Recoil recovery & spread decay
    this.recoilPitchOffset = THREE.MathUtils.damp(this.recoilPitchOffset, 0, 10, dt);
    this.recoilYawOffset = THREE.MathUtils.damp(this.recoilYawOffset, 0, 10, dt);
    this.weaponKick = THREE.MathUtils.damp(this.weaponKick, 0, 14, dt);
    this.currentSpread = THREE.MathUtils.damp(
      this.currentSpread,
      def.spread + (horizSpeed > 1 ? 0.015 : 0),
      8,
      dt
    );

    const shakeX = (Math.random() - 0.5) * this.shakeIntensity * 0.06;
    const shakeY = (Math.random() - 0.5) * this.shakeIntensity * 0.06;
    this.camera.position.set(this.playerPos.x + shakeX, this.playerPos.y + this.eyeHeight + shakeY, this.playerPos.z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw + this.recoilYawOffset;
    this.camera.rotation.x = THREE.MathUtils.clamp(this.pitch + this.recoilPitchOffset, -1.45, 1.45);
    this.camera.rotation.z = 0;

    gameAudio.updateListener(this.playerPos.x, this.eyeHeight, this.playerPos.z, -sinY, -cosY);

    // Reload handling
    if (this.reloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        const needed = def.magSize - this.ammoMap[wid];
        const take = Math.min(needed, this.reserveMap[wid]);
        this.ammoMap[wid] += take;
        this.reserveMap[wid] -= take;
        this.reloading = false;
      }
    }

    // Firing modes
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    const triggerHeld = this.mouseDown || this.touchFire;
    const mode = this.fireModes[wid];

    if (this.alive) {
      if (mode === 'auto' && triggerHeld) {
        this.fireShot();
      } else if (mode === 'semi' && this.fireJustPressed) {
        this.fireShot();
      } else if (mode === 'burst') {
        if (this.fireJustPressed && this.burstRemaining === 0 && this.fireCooldown <= 0) {
          this.burstRemaining = 3;
          this.burstTimer = 0;
        }
        if (this.burstRemaining > 0) {
          this.burstTimer -= dt;
          if (this.burstTimer <= 0) {
            this.fireShot();
            this.burstRemaining--;
            this.burstTimer = 0.075;
          }
        }
      }
    }
    this.fireJustPressed = false;

    // Viewmodel sway, ADS positioning & reload tilt
    if (this.weaponMesh) {
      const bobX = Math.sin(elapsedSec * (sprinting ? 11 : 7)) * (horizSpeed > 0.5 ? 0.01 : 0.002);
      const bobY = Math.abs(Math.cos(elapsedSec * (sprinting ? 11 : 7))) * (horizSpeed > 0.5 ? 0.012 : 0.002);
      const targetX = this.ads ? 0 : 0.24 + bobX;
      const targetY = this.ads ? -0.138 : -0.22 - bobY - (this.reloading ? 0.1 : 0);
      const targetZ = (this.ads ? -0.34 : -0.45) + this.weaponKick;
      this.weaponMesh.position.x = THREE.MathUtils.damp(this.weaponMesh.position.x, targetX, 16, dt);
      this.weaponMesh.position.y = THREE.MathUtils.damp(this.weaponMesh.position.y, targetY, 16, dt);
      this.weaponMesh.position.z = THREE.MathUtils.damp(this.weaponMesh.position.z, targetZ, 20, dt);
      const reloadTilt = this.reloading ? -0.55 : 0;
      this.weaponMesh.rotation.x = THREE.MathUtils.damp(this.weaponMesh.rotation.x, reloadTilt + this.weaponKick * 0.65, 14, dt);
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.boundResize);
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('blur', this.boundBlur);
    window.removeEventListener('mousemove', this.boundMouseMove);
    this.renderer.domElement.removeEventListener('mousedown', this.boundMouseDown);
    window.removeEventListener('mouseup', this.boundMouseUp);
    this.renderer.domElement.removeEventListener('contextmenu', this.boundContextMenu);
    document.removeEventListener('pointerlockchange', this.boundPointerLockChange);
    window.removeEventListener('wheel', this.boundWheel);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.boundContextLost);

    gameAudio.stopAmbience();
    gameAudio.stopLobbyMusic();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
