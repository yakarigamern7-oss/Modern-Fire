import * as THREE from 'three';
import { MAPS } from './catalog.ts';
import { buildVehicleMesh } from './models.ts';
import type { TexturePack } from './textures.ts';
import type { ColliderBox, GraphicsQuality, MapId } from './types.ts';

export interface RoadLane {
  points: [number, number][]; // [x, z] closed loop or straight path
  speed: number;
  loop: boolean;
}

export interface BuiltMap {
  group: THREE.Group;
  colliders: ColliderBox[];
  spawnPoints: THREE.Vector3[];
  lootSpawns: THREE.Vector3[];
  roadLanes: RoadLane[];
  civilianRoutes: [number, number][][];
  waterMesh?: THREE.Mesh;
  radarProp?: THREE.Object3D;
}

function createSkyDome(topHex: string, horizonHex: string): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(topHex) },
      horizonColor: { value: new THREE.Color(horizonHex) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      varying vec3 vWorldPos;
      void main() {
        float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
        vec3 col = mix(horizonColor, topColor, pow(h, 0.58));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(280, 24, 16), mat);
}

function pushBoxCollider(
  colliders: ColliderBox[],
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number
): void {
  colliders.push({
    minX: x - w / 2,
    maxX: x + w / 2,
    minY: y,
    maxY: y + h,
    minZ: z - d / 2,
    maxZ: z + d / 2,
  });
}

function addBlock(
  group: THREE.Group,
  colliders: ColliderBox[],
  x: number,
  z: number,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  y = 0,
  collide = true
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y + h / 2, z);
  m.castShadow = true;
  m.receiveShadow = true;
  group.add(m);
  if (collide) pushBoxCollider(colliders, x, y, z, w, h, d);
  return m;
}

function addTreePine(group: THREE.Group, x: number, z: number, scale = 1): void {
  const t = new THREE.Group();
  t.position.set(x, 0, z);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3829, roughness: 0.92 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2d4a31, roughness: 0.85 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x38593c, roughness: 0.82 });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 3.2, 8), trunkMat);
  trunk.position.y = 1.6;
  const c1 = new THREE.Mesh(new THREE.ConeGeometry(2.2, 4.2, 8), leafMat);
  c1.position.y = 4.2;
  const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.7, 3.6, 8), leafMat2);
  c2.position.y = 6.2;
  const c3 = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.8, 8), leafMat);
  c3.position.y = 8.0;
  t.add(trunk, c1, c2, c3);
  t.scale.setScalar(scale);
  t.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  group.add(t);
}

function addPalmTree(group: THREE.Group, x: number, z: number, scale = 1): void {
  const t = new THREE.Group();
  t.position.set(x, 0, z);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6e543a, roughness: 0.9 });
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x3b6e3c, roughness: 0.76, side: THREE.DoubleSide });

  const segs = 5;
  let py = 0;
  let px = 0;
  for (let i = 0; i < segs; i++) {
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24 - i * 0.025, 0.28 - i * 0.025, 1.35, 8),
      trunkMat
    );
    seg.position.set(px, py + 0.65, 0);
    seg.rotation.z = -0.07;
    t.add(seg);
    py += 1.28;
    px += 0.1;
  }
  const crown = new THREE.Group();
  crown.position.set(px, py, 0);
  for (let f = 0; f < 6; f++) {
    const frond = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 3.2), frondMat);
    frond.position.set(0, 0, 1.35);
    frond.rotation.x = 0.35;
    const pivot = new THREE.Group();
    pivot.rotation.y = (f / 6) * Math.PI * 2;
    pivot.add(frond);
    crown.add(pivot);
  }
  t.add(crown);
  t.scale.setScalar(scale);
  t.rotation.y = Math.random() * Math.PI * 2;
  t.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  group.add(t);
}

function addNaturalPerimeterRidges(
  group: THREE.Group,
  radius: number,
  color: number,
  count = 24,
  heightScale = 1
): void {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.94, metalness: 0.04 });
  const geo = new THREE.DodecahedronGeometry(1, 0);
  const inst = new THREE.InstancedMesh(geo, mat, count);
  const dummy = new THREE.Object3D();
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.12;
    const dist = radius + 24 + Math.random() * 28;
    dummy.position.set(Math.cos(ang) * dist, -2, Math.sin(ang) * dist);
    dummy.scale.set(16 + Math.random() * 14, (14 + Math.random() * 22) * heightScale, 12 + Math.random() * 12);
    dummy.rotation.set(0, ang + Math.random(), 0);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    c.setHex(color).offsetHSL(0, 0, (Math.random() - 0.5) * 0.06);
    inst.setColorAt(i, c);
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.computeBoundingSphere();
  group.add(inst);
}

export function buildMapScene(
  mapId: MapId,
  textures: TexturePack,
  quality: GraphicsQuality
): BuiltMap {
  const def = MAPS[mapId];
  const group = new THREE.Group();
  const colliders: ColliderBox[] = [];
  const spawnPoints: THREE.Vector3[] = [];
  const lootSpawns: THREE.Vector3[] = [];
  const roadLanes: RoadLane[] = [];
  const civilianRoutes: [number, number][][] = [];

  // Sky dome
  group.add(createSkyDome(def.skyTop, def.skyHorizon));

  // Distant ground plane extending smoothly into fog
  const groundTex =
    mapId === 'city'
      ? textures.asphalt
      : mapId === 'base'
      ? textures.concrete
      : mapId === 'forest'
      ? textures.grass
      : textures.sand;

  const groundMat = new THREE.MeshStandardMaterial({
    color: mapId === 'city' ? 0xcad0d8 : 0xffffff,
    map: groundTex,
    roughness: 0.9,
    metalness: 0.04,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(460, 460), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  const concreteMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    roughness: 0.85,
    metalness: 0.08,
  });
  const glassFacadeMat = new THREE.MeshStandardMaterial({
    map: textures.buildingGlass,
    roughness: 0.35,
    metalness: 0.55,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    map: textures.metalCorrugated,
    color: 0x627382,
    roughness: 0.45,
    metalness: 0.62,
  });
  const metalOliveMat = new THREE.MeshStandardMaterial({
    map: textures.metalCorrugated,
    color: 0x5c664e,
    roughness: 0.52,
    metalness: 0.5,
  });
  const metalRustMat = new THREE.MeshStandardMaterial({
    map: textures.metalCorrugated,
    color: 0x87543e,
    roughness: 0.7,
    metalness: 0.42,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.wood,
    roughness: 0.86,
    metalness: 0.04,
  });
  const adobeMat = new THREE.MeshStandardMaterial({
    map: textures.adobe,
    roughness: 0.92,
    metalness: 0.02,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x262c34,
    roughness: 0.48,
    metalness: 0.6,
  });

  let waterMesh: THREE.Mesh | undefined;
  let radarProp: THREE.Object3D | undefined;

  const extraProps = quality === 'low' ? 0.6 : quality === 'ultra' ? 1.2 : 1.0;

  if (mapId === 'city') {
    // Raised crosswalk plaza + roads
    const roadLineMat = new THREE.MeshBasicMaterial({ color: 0xd6d9de, polygonOffset: true, polygonOffsetFactor: -1 });
    for (let i = -5; i <= 5; i++) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 5.2), roadLineMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(0, 0.02, i * 11);
      group.add(dash);
      const dashX = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 0.45), roadLineMat);
      dashX.rotation.x = -Math.PI / 2;
      dashX.position.set(i * 11, 0.02, 0);
      group.add(dashX);
    }

    // Active traffic loops along Modern City boulevards (clear of buildings & curbs)
    roadLanes.push(
      { points: [[-6.5, -39], [-6.5, 39], [6.5, 39], [6.5, -39]], speed: 12.2, loop: true },
      { points: [[39, -6.5], [-39, -6.5], [-39, 6.5], [39, 6.5]], speed: 11.4, loop: true }
    );
    // Sidewalk pedestrian loops around city blocks
    civilianRoutes.push(
      [[-15, -36], [-15, -13], [-36, -13], [-36, -36]],
      [[15, -36], [36, -36], [36, -13], [15, -13]],
      [[-15, 12], [-36, 12], [-36, 36], [-15, 36]],
      [[15, 12], [15, 36], [36, 36], [36, 12]]
    );

    // Center median monument / fountain cover
    addBlock(group, colliders, 0, 0, 5.5, 1.3, 5.5, concreteMat);
    addBlock(group, colliders, 0, 0, 2.2, 4.2, 2.2, darkTrimMat, 1.3);

    // High-rise blocks forming crossfire avenues
    const buildings: [number, number, number, number, number][] = [
      [-26, -24, 16, 30, 16],
      [26, -24, 18, 36, 15],
      [-28, 22, 17, 26, 16],
      [28, 22, 15, 32, 17],
      [-52, 0, 14, 24, 22],
      [52, 0, 14, 28, 22],
      [0, -52, 26, 34, 14],
      [0, 52, 24, 22, 14],
    ];
    for (const [bx, bz, bw, bh, bd] of buildings) {
      addBlock(group, colliders, bx, bz, bw, bh, bd, glassFacadeMat);
      addBlock(group, colliders, bx, bz, bw + 0.6, 0.9, bd + 0.6, concreteMat, bh, false);
      // Rooftop HVAC box
      addBlock(group, colliders, bx - 2.5, bz + 1, 3.2, 1.8, 2.6, darkTrimMat, bh + 0.9, false);
    }

    // Jersey barriers & tactical cover placed neatly along curbs/shoulders
    const barriers: [number, number, number, number][] = [
      [-12.5, -11, 1.1, 5.2],
      [12.5, 11, 1.1, 5.2],
      [-12.5, 16, 5.2, 1.1],
      [12.5, -16, 5.2, 1.1],
      [-18, 12, 1.2, 4.5],
      [18, -12, 1.2, 4.5],
      [-15, -33, 5.0, 1.1],
      [15, 33, 5.0, 1.1],
    ];
    for (const [x, z, w, d] of barriers) {
      addBlock(group, colliders, x, z, w, 1.35, d, concreteMat);
    }

    // Parked vehicles along curb bays
    const cars: [number, number, number, number][] = [
      [-14, 19, 0, 0x3b4958],
      [14, -19, 0, 0x7b3c32],
      [-23, -12, Math.PI / 2, 0x4b5563],
      [23, 12, -Math.PI / 2, 0x5c6670],
    ];
    for (const [cx, cz, rot, col] of cars) {
      const car = buildVehicleMesh(col);
      car.position.set(cx, 0, cz);
      car.rotation.y = rot;
      group.add(car);
      pushBoxCollider(colliders, cx, 0, cz, 3.2, 1.9, 3.2);
    }

    // Streetlights
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xffe4b5 });
    const lampCoords: [number, number][] = [
      [-12, -20], [12, -20], [-12, 20], [12, 20],
    ];
    for (const [lx, lz] of lampCoords) {
      addBlock(group, colliders, lx, lz, 0.3, 7.2, 0.3, darkTrimMat, 0, false);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, 0.45), lampMat);
      bulb.position.set(lx, 7.2, lz);
      group.add(bulb);
    }

    // Outer skyline silhouettes
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2;
      const dist = 102 + (i % 3) * 18;
      const h = 38 + (i % 4) * 16;
      addBlock(
        group,
        colliders,
        Math.cos(ang) * dist,
        Math.sin(ang) * dist,
        18,
        h,
        18,
        glassFacadeMat,
        0,
        false
      );
    }
  } else if (mapId === 'base') {
    // Central tarmac strip
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xd99b43, polygonOffset: true, polygonOffsetFactor: -1 });
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(8, 120), stripeMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.y = 0.015;
    strip.material.opacity = 0.16;
    strip.material.transparent = true;
    group.add(strip);

    // Hangars
    const hangars: [number, number, number][] = [
      [-32, -22, 0],
      [32, 20, Math.PI],
    ];
    for (const [hx, hz, rot] of hangars) {
      const hGroup = new THREE.Group();
      hGroup.position.set(hx, 0, hz);
      hGroup.rotation.y = rot;
      const roof = new THREE.Mesh(
        new THREE.CylinderGeometry(9.5, 9.5, 22, 16, 1, false, 0, Math.PI),
        metalMat
      );
      roof.rotation.z = Math.PI / 2;
      roof.rotation.y = Math.PI / 2;
      roof.position.y = 1.5;
      roof.castShadow = true;
      roof.receiveShadow = true;
      hGroup.add(roof);
      group.add(hGroup);
      // Side walls
      addBlock(group, colliders, hx - 9.1, hz, 1.0, 5.2, 22, concreteMat);
      addBlock(group, colliders, hx + 9.1, hz, 1.0, 5.2, 22, concreteMat);
    }

    // Shipping containers
    const containers: [number, number, number, THREE.Material][] = [
      [-10, -8, 0.15, metalRustMat],
      [12, 8, -0.25, metalOliveMat],
      [-4, 18, 1.55, metalMat],
      [8, -22, 1.55, metalRustMat],
      [-24, 14, 0, metalOliveMat],
      [24, -14, 0.4, metalMat],
      [0, 0, 0.78, metalRustMat],
      [-14, 34, 0.1, metalMat],
      [16, -34, -0.1, metalOliveMat],
    ];
    for (const [cx, cz, ry, mat] of containers) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.75, 6.4), mat);
      c.position.set(cx, 1.375, cz);
      c.rotation.y = ry;
      c.castShadow = true;
      c.receiveShadow = true;
      group.add(c);
      pushBoxCollider(colliders, cx, 0, cz, 4.4, 2.75, 4.4);
    }

    // Radar tower
    const towerX = 0;
    const towerZ = -40;
    addBlock(group, colliders, towerX, towerZ, 6.5, 11.5, 6.5, concreteMat);
    const dishPivot = new THREE.Group();
    dishPivot.position.set(towerX, 13.5, towerZ);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.55, 4, 8), darkTrimMat);
    const dish = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.8, 0.5), metalMat);
    dish.position.set(0, 1.6, 0.4);
    dishPivot.add(mast, dish);
    group.add(dishPivot);
    radarProp = dishPivot;

    // Watchtower
    addBlock(group, colliders, -42, 24, 5.2, 10, 5.2, concreteMat);
    addBlock(group, colliders, -42, 24, 6.4, 0.6, 6.4, darkTrimMat, 10, false);

    // Convoy trucks
    const truck1 = buildVehicleMesh(0x555d47);
    truck1.position.set(16, 0, 2);
    truck1.rotation.y = 0.5;
    group.add(truck1);
    pushBoxCollider(colliders, 16, 0, 2, 3.2, 1.9, 3.2);

    const truck2 = buildVehicleMesh(0x695a46);
    truck2.position.set(-18, 0, -2);
    truck2.rotation.y = -0.9;
    group.add(truck2);
    pushBoxCollider(colliders, -18, 0, -2, 3.2, 1.9, 3.2);

    addNaturalPerimeterRidges(group, def.arenaRadius, 0x6b6052, 24, 0.9);
  } else if (mapId === 'island') {
    // Ocean ring surrounding the island
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x168aad,
      roughness: 0.14,
      metalness: 0.15,
      clearcoat: 0.85,
      transparent: true,
      opacity: 0.9,
    });
    waterMesh = new THREE.Mesh(new THREE.RingGeometry(def.arenaRadius - 2, 260, 48), waterMat);
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.y = 0.12;
    group.add(waterMesh);

    // Central grass mound
    const turf = new THREE.Mesh(
      new THREE.CylinderGeometry(42, 50, 0.18, 32),
      new THREE.MeshStandardMaterial({ map: textures.grass, roughness: 0.92 })
    );
    turf.position.y = 0.04;
    turf.receiveShadow = true;
    group.add(turf);

    // Wooden beach huts
    const huts: [number, number, number][] = [
      [-16, -12, 0.3],
      [18, -14, -0.5],
      [-14, 18, 1.1],
      [16, 16, 2.2],
      [0, -28, 0],
    ];
    for (const [hx, hz, rot] of huts) {
      const hut = new THREE.Group();
      hut.position.set(hx, 0, hz);
      hut.rotation.y = rot;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.2, 5.4), woodMat);
      wall.position.y = 1.6;
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(5.6, 2.6, 4),
        new THREE.MeshStandardMaterial({ color: 0xa68952, roughness: 0.96 })
      );
      roof.position.y = 4.5;
      roof.rotation.y = Math.PI / 4;
      hut.add(wall, roof);
      hut.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      group.add(hut);
      pushBoxCollider(colliders, hx, 0, hz, 6.2, 3.4, 5.8);
    }

    // Coastal boulders
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x706c64, roughness: 0.92 });
    const rocks: [number, number, number][] = [
      [0, 0, 2.8],
      [-28, 0, 3.4],
      [29, 4, 3.0],
      [-6, -42, 4.0],
      [8, 38, 3.5],
      [-34, -30, 4.2],
      [36, -28, 3.8],
    ];
    for (const [rx, rz, rs] of rocks) {
      const r = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 1), rockMat);
      r.scale.set(1.2, 0.72, 1.0);
      r.position.set(rx, rs * 0.4, rz);
      r.castShadow = true;
      r.receiveShadow = true;
      group.add(r);
      pushBoxCollider(colliders, rx, 0, rz, rs * 1.8, rs * 1.2, rs * 1.6);
    }

    // Wooden dock pier
    addBlock(group, colliders, 0, 62, 5.5, 0.35, 18, woodMat, 0.25, false);

    // Palm grove
    const palmCount = Math.floor(24 * extraProps);
    for (let i = 0; i < palmCount; i++) {
      const ang = (i / palmCount) * Math.PI * 2 + Math.random() * 0.25;
      const dist = 26 + Math.random() * 34;
      addPalmTree(group, Math.cos(ang) * dist, Math.sin(ang) * dist, 0.85 + Math.random() * 0.45);
    }
  } else if (mapId === 'desert') {
    // Central sandstone courtyard
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(18, 19, 0.12, 8), concreteMat);
    plaza.position.y = 0.02;
    plaza.receiveShadow = true;
    group.add(plaza);

    // Adobe houses with terracotta awnings
    const awningMat = new THREE.MeshStandardMaterial({ color: 0xa44a32, roughness: 0.85 });
    const awningAlt = new THREE.MeshStandardMaterial({ color: 0x3b6978, roughness: 0.85 });
    const houses: [number, number, number, number, number][] = [
      [-18, -16, 10, 5.5, 8],
      [18, -16, 11, 6.8, 9],
      [-20, 14, 12, 5.2, 8],
      [20, 15, 9, 6.0, 11],
      [0, -34, 14, 5.8, 8],
      [0, 34, 12, 5.0, 8],
      [-38, -2, 10, 7.5, 12],
      [38, 2, 10, 7.2, 12],
    ];
    houses.forEach(([hx, hz, hw, hh, hd], idx) => {
      addBlock(group, colliders, hx, hz, hw, hh, hd, adobeMat);
      addBlock(group, colliders, hx, hz, hw + 0.5, 0.5, hd + 0.5, adobeMat, hh, false);
      const awn = new THREE.Mesh(
        new THREE.BoxGeometry(hw * 0.72, 0.16, 2.2),
        idx % 2 === 0 ? awningMat : awningAlt
      );
      awn.position.set(hx, 3.1, hz + (hz < 0 ? hd / 2 + 1.0 : -hd / 2 - 1.0));
      awn.rotation.x = hz < 0 ? 0.2 : -0.2;
      group.add(awn);
    });

    // Low desert walls & crates
    const walls: [number, number, number, number][] = [
      [-7, -4, 5, 1.1],
      [7, 4, 5, 1.1],
      [-3, 12, 1.1, 4.5],
      [3, -12, 1.1, 4.5],
      [-11, 24, 5, 1.1],
      [11, -24, 5, 1.1],
    ];
    for (const [wx, wz, ww, wd] of walls) {
      addBlock(group, colliders, wx, wz, ww, 1.4, wd, adobeMat);
    }

    // Dusty convoy jeep
    const jeep = buildVehicleMesh(0xb39469);
    jeep.position.set(0, 0, 0);
    jeep.rotation.y = 0.65;
    group.add(jeep);
    pushBoxCollider(colliders, 0, 0, 0, 3.2, 1.9, 3.2);

    // Canyon mesas
    addNaturalPerimeterRidges(group, def.arenaRadius, 0xa87c52, 26, 1.15);
  } else {
    // Forest Village
    // Crossroads dirt paths
    const dirtMat = new THREE.MeshStandardMaterial({
      map: textures.dirt,
      roughness: 0.96,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const path1 = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 145), dirtMat);
    path1.rotation.x = -Math.PI / 2;
    path1.position.y = 0.025;
    const path2 = new THREE.Mesh(new THREE.PlaneGeometry(145, 7.5), dirtMat);
    path2.rotation.x = -Math.PI / 2;
    path2.position.y = 0.025;
    group.add(path1, path2);

    // Village stone well in center
    const well = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.9, 1.25, 12), concreteMat);
    well.position.y = 0.625;
    well.castShadow = true;
    well.receiveShadow = true;
    group.add(well);
    pushBoxCollider(colliders, 0, 0, 0, 3.4, 1.3, 3.4);

    // Timber cottages
    const cottages: [number, number, number][] = [
      [-18, -18, 0.1],
      [18, -16, -0.2],
      [-20, 18, 0.3],
      [18, 18, -0.15],
      [0, -38, 0],
    ];
    for (const [cx, cz, rot] of cottages) {
      const c = new THREE.Group();
      c.position.set(cx, 0, cz);
      c.rotation.y = rot;
      const body = new THREE.Mesh(new THREE.BoxGeometry(8.2, 4.0, 6.2), woodMat);
      body.position.y = 2.0;
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(6.6, 3.0, 4),
        new THREE.MeshStandardMaterial({ color: 0x4f3a2d, roughness: 0.9 })
      );
      roof.position.y = 5.5;
      roof.rotation.y = Math.PI / 4;
      c.add(body, roof);
      c.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      group.add(c);
      pushBoxCollider(colliders, cx, 0, cz, 7.6, 4.2, 6.4);
    }

    // Wooden fence cover
    const fences: [number, number, number, number][] = [
      [-9, -6, 4.8, 0.5],
      [9, 6, 4.8, 0.5],
      [-6, 11, 0.5, 4.8],
      [6, -11, 0.5, 4.8],
    ];
    for (const [fx, fz, fw, fd] of fences) {
      addBlock(group, colliders, fx, fz, fw, 1.35, fd, woodMat);
    }

    // Pine forest ring & scattered cover trees
    const treeCount = Math.floor(38 * extraProps);
    for (let i = 0; i < treeCount; i++) {
      const ang = (i / treeCount) * Math.PI * 2 + Math.random() * 0.2;
      const dist = i < 16 ? 26 + Math.random() * 22 : 52 + Math.random() * 34;
      const tx = Math.cos(ang) * dist;
      const tz = Math.sin(ang) * dist;
      if (Math.abs(tx) < 5 || Math.abs(tz) < 5) continue;
      addTreePine(group, tx, tz, 0.85 + Math.random() * 0.6);
      if (dist < def.arenaRadius - 4) {
        pushBoxCollider(colliders, tx, 0, tz, 1.1, 4.5, 1.1);
      }
    }

    addNaturalPerimeterRidges(group, def.arenaRadius + 10, 0x3b4d44, 24, 1.25);
  }

  // Generate clear spawn points around the playable arena
  const spawnCandidates: [number, number][] = [
    [-12, 42], [12, 42], [-12, -42], [12, -42],
    [-42, -12], [-42, 12], [42, -12], [42, 12],
    [-30, 34], [30, 34], [-30, -34], [30, -34],
    [0, 26], [0, -26], [-26, 0], [26, 0],
    [-15, 18], [15, -18], [15, 18], [-15, -18],
  ];
  for (const [sx, sz] of spawnCandidates) {
    const blocked = colliders.some(
      (c) => sx > c.minX - 1.2 && sx < c.maxX + 1.2 && sz > c.minZ - 1.2 && sz < c.maxZ + 1.2
    );
    if (!blocked) spawnPoints.push(new THREE.Vector3(sx, 0, sz));
    else spawnPoints.push(new THREE.Vector3(sx * 0.55, 0, sz * 0.55));
  }

  // Loot crate placements
  const lootCoords: [number, number][] = [
    [0, 8], [0, -8], [8, 0], [-8, 0],
    [-14, -22], [14, -22], [-14, 22], [14, 22],
    [-32, 0], [32, 0], [0, 44], [0, -44],
    [-22, 28], [22, -28], [-22, -28], [22, 28],
  ];
  for (const [lx, lz] of lootCoords) {
    lootSpawns.push(new THREE.Vector3(lx, 0, lz));
  }

  // Populate road lanes & civilian daily-life routes for other four maps
  if (mapId === 'base') {
    roadLanes.push(
      { points: [[-2, -74], [-2, 74]], speed: 11.5, loop: false },
      { points: [[4, 74], [4, -74]], speed: 10.5, loop: false }
    );
    civilianRoutes.push(
      [[-18, -32], [-18, -8], [-12, -8], [-12, -32]],
      [[16, 10], [16, 34], [26, 34], [26, 10]]
    );
  } else if (mapId === 'island') {
    roadLanes.push({
      points: [
        [-42, -34], [42, -34], [48, 0], [42, 34], [-42, 34], [-48, 0],
      ],
      speed: 9.2,
      loop: true,
    });
    civilianRoutes.push(
      [[-24, -22], [24, -22], [24, 24], [-24, 24]],
      [[-10, 48], [10, 48], [10, 56], [-10, 56]]
    );
  } else if (mapId === 'desert') {
    roadLanes.push(
      { points: [[-74, 8], [74, 8]], speed: 12.2, loop: false },
      { points: [[74, -8], [-74, -8]], speed: 11.0, loop: false }
    );
    civilianRoutes.push(
      [[-14, -22], [14, -22], [14, -12], [-14, -12]],
      [[-16, 18], [16, 18], [16, 26], [-16, 26]]
    );
  } else if (mapId === 'forest') {
    roadLanes.push(
      { points: [[-74, 2], [74, 2]], speed: 10.8, loop: false },
      { points: [[-2, 74], [-2, -74]], speed: 11.4, loop: false }
    );
    civilianRoutes.push(
      [[-14, -24], [-14, -10], [14, -10], [14, -24]],
      [[-16, 12], [16, 12], [16, 26], [-16, 26]]
    );
  }

  return { group, colliders, spawnPoints, lootSpawns, roadLanes, civilianRoutes, waterMesh, radarProp };
}
