import * as THREE from 'three';
import { CHARACTERS, OUTFITS, WEAPONS, WEAPON_SKINS } from './catalog.ts';
import type {
  AccessoryId,
  AnimId,
  CharacterId,
  HairId,
  OpticId,
  OutfitId,
  SkinId,
  WeaponId,
} from './types.ts';

export interface CharacterModelRefs {
  root: THREE.Group;
  body: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  hitMeshes: THREE.Mesh[];
  teamStripe?: THREE.Mesh;
}

export function buildWeaponMesh(
  weaponId: WeaponId,
  skinId: SkinId = 'factory',
  opticId: OpticId = 'iron'
): THREE.Group {
  const def = WEAPONS[weaponId];
  const skin = WEAPON_SKINS.find((s) => s.id === skinId) || WEAPON_SKINS[0];
  const group = new THREE.Group();

  const receiverMat = new THREE.MeshStandardMaterial({
    color: skin.id === 'factory' ? def.barrelColor : skin.color,
    metalness: skin.metalness,
    roughness: skin.roughness,
  });
  const polymerMat = new THREE.MeshStandardMaterial({
    color: 0x1d2228,
    metalness: 0.12,
    roughness: 0.82,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: skin.id === 'factory' ? def.accentColor : skin.color,
    metalness: Math.min(0.9, skin.metalness + 0.15),
    roughness: Math.max(0.18, skin.roughness - 0.12),
  });
  const barrelMat = new THREE.MeshStandardMaterial({
    color: 0x22272e,
    metalness: 0.85,
    roughness: 0.3,
  });

  if (weaponId === 'glock17') {
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.052, 0.23), receiverMat);
    slide.position.set(0, 0.032, -0.055);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.03, 0.21), polymerMat);
    frame.position.set(0, -0.004, -0.05);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.135, 0.062), polymerMat);
    grip.position.set(0, -0.072, 0.035);
    grip.rotation.x = 0.22;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.06, 10), barrelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.032, -0.185);
    const sight = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.014, 0.022), accentMat);
    sight.position.set(0, 0.062, -0.145);
    group.add(slide, frame, grip, barrel, sight);
  } else {
    const len =
      weaponId === 'm24' ? 0.7 : weaponId === 'r870' ? 0.56 : weaponId === 'mp5' ? 0.34 : weaponId === 'ak47' ? 0.5 : 0.46;
    const barrelLen =
      weaponId === 'm24' ? 0.5 : weaponId === 'r870' ? 0.36 : weaponId === 'mp5' ? 0.17 : weaponId === 'ak47' ? 0.3 : 0.28;

    const woodStockMat = new THREE.MeshStandardMaterial({
      color: 0x734427,
      roughness: 0.78,
      metalness: 0.05,
    });
    const stockMat = weaponId === 'ak47' || weaponId === 'r870' ? woodStockMat : polymerMat;
    const handguardMat = weaponId === 'ak47' || weaponId === 'r870' ? woodStockMat : accentMat;

    // Receiver
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.095, len), receiverMat);
    receiver.position.set(0, 0.02, -len * 0.25);

    // Handguard / rail
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.068, len * 0.52), handguardMat);
    guard.position.set(0, 0.018, -len * 0.58);

    // Barrel
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(weaponId === 'r870' ? 0.021 : 0.013, 0.016, barrelLen, 12),
      barrelMat
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.028, -len * 0.72 - barrelLen * 0.42);

    // AK gas tube / Remington mag tube accent
    if (weaponId === 'ak47') {
      const gasTube = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.24, 10), barrelMat);
      gasTube.rotation.x = Math.PI / 2;
      gasTube.position.set(0, 0.062, -len * 0.72);
      group.add(gasTube);
    } else if (weaponId === 'r870') {
      const magTube = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.34, 10), barrelMat);
      magTube.rotation.x = Math.PI / 2;
      magTube.position.set(0, -0.008, -len * 0.78);
      group.add(magTube);
    } else if (weaponId === 'm24') {
      const boltHandle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.018, 0.018), barrelMat);
      boltHandle.position.set(0.06, 0.04, 0.02);
      group.add(boltHandle);
    }

    // Muzzle brake
    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.072, 10), barrelMat);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, 0.028, -len * 0.72 - barrelLen * 0.88);

    // Stock
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.11, 0.24), stockMat);
    stock.position.set(0, 0.005, 0.21);
    const cheekRest = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.028, 0.16), stockMat);
    cheekRest.position.set(0, 0.065, 0.22);

    // Grip & Magazine
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.13, 0.058), weaponId === 'ak47' ? woodStockMat : polymerMat);
    grip.position.set(0, -0.075, 0.05);
    grip.rotation.x = 0.22;

    if (weaponId !== 'r870') {
      const magH = weaponId === 'm24' ? 0.1 : weaponId === 'ak47' ? 0.21 : 0.17;
      const mag = new THREE.Mesh(new THREE.BoxGeometry(0.042, magH, 0.068), weaponId === 'ak47' ? barrelMat : polymerMat);
      mag.position.set(0, -0.105, -0.14);
      mag.rotation.x = weaponId === 'mp5' ? -0.18 : weaponId === 'ak47' ? 0.34 : 0.14;
      group.add(mag);
    } else {
      const pump = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.19, 10), woodStockMat);
      pump.rotation.x = Math.PI / 2;
      pump.position.set(0, -0.015, -len * 0.6);
      group.add(pump);
    }

    // Optic attachment
    if (opticId === 'red-dot' || opticId === 'holo') {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.025, 0.08), polymerMat);
      base.position.set(0, 0.08, -0.04);
      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.048, 0.06), receiverMat);
      hood.position.set(0, 0.108, -0.04);
      const lens = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.032, 0.008),
        new THREE.MeshBasicMaterial({ color: opticId === 'holo' ? 0xe8a838 : 0xef4444 })
      );
      lens.position.set(0, 0.108, -0.066);
      group.add(base, hood, lens);
    } else if (opticId === 'acog' || weaponId === 'm24') {
      const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.024, 0.26, 14), barrelMat);
      scopeTube.rotation.x = Math.PI / 2;
      scopeTube.position.set(0, 0.108, -0.08);
      const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.026, 0.065, 14), barrelMat);
      bell.rotation.x = Math.PI / 2;
      bell.position.set(0, 0.108, -0.21);
      const ring = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.04, 0.03), polymerMat);
      ring.position.set(0, 0.085, -0.02);
      const ring2 = ring.clone();
      ring2.position.z = -0.14;
      group.add(scopeTube, bell, ring, ring2);
    } else {
      const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.034, 0.02), accentMat);
      frontSight.position.set(0, 0.075, -len * 0.7);
      const rearSight = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.024, 0.024), polymerMat);
      rearSight.position.set(0, 0.075, 0.04);
      group.add(frontSight, rearSight);
    }

    group.add(receiver, guard, barrel, muzzle, stock, cheekRest, grip);
  }

  group.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
  return group;
}

export function buildCharacterModel(opts: {
  characterId: CharacterId;
  outfitId: OutfitId;
  hairId: HairId;
  accessoryId: AccessoryId;
  weaponId: WeaponId;
  team?: 'red' | 'blue' | 'solo';
  contactShadowTex?: THREE.Texture;
  ownerId?: string;
}): CharacterModelRefs {
  const charDef = CHARACTERS.find((c) => c.id === opts.characterId) || CHARACTERS[0];
  const outfit = OUTFITS.find((o) => o.id === opts.outfitId) || OUTFITS[0];

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const primaryMat = new THREE.MeshStandardMaterial({
    color: outfit.primary,
    roughness: 0.78,
    metalness: 0.1,
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: outfit.secondary,
    roughness: 0.62,
    metalness: 0.25,
  });
  const accentColor =
    opts.team === 'red' ? 0xd94b3d : opts.team === 'blue' ? 0x3b8fd9 : outfit.accent;
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.4,
    metalness: 0.45,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: charDef.skinColor,
    roughness: 0.72,
    metalness: 0.02,
  });
  const gearMat = new THREE.MeshStandardMaterial({
    color: 0x1a1f26,
    roughness: 0.55,
    metalness: 0.4,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x263747,
    roughness: 0.12,
    metalness: 0.92,
  });

  const hitMeshes: THREE.Mesh[] = [];
  const registerHit = (mesh: THREE.Mesh, zone: 'head' | 'body') => {
    mesh.userData.hitZone = zone;
    if (opts.ownerId) mesh.userData.ownerId = opts.ownerId;
    hitMeshes.push(mesh);
  };

  // Contact shadow disc
  if (opts.contactShadowTex) {
    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.35, 1.35),
      new THREE.MeshBasicMaterial({
        map: opts.contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.6,
      })
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.025;
    root.add(sh);
  }

  // Pelvis / Belt
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.24), primaryMat);
  pelvis.position.set(0, 0.88, 0);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.07, 0.27), gearMat);
  belt.position.set(0, 0.95, 0);
  body.add(pelvis, belt);

  // Torso & tactical plate carrier
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 0.26), primaryMat);
  torso.position.set(0, 1.2, 0);
  registerHit(torso, 'body');

  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.36, 0.3), secondaryMat);
  vest.position.set(0, 1.22, 0);
  registerHit(vest, 'body');

  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.06), gearMat);
  chestPlate.position.set(0, 1.26, 0.15);

  const teamStripe = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.055, 0.31), accentMat);
  teamStripe.position.set(0, 1.34, 0);

  // Magazine pouches
  for (let i = -1; i <= 1; i++) {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.11, 0.055), gearMat);
    pouch.position.set(i * 0.11, 1.1, 0.16);
    body.add(pouch);
  }

  body.add(torso, vest, chestPlate, teamStripe);

  // Accessories
  if (opts.accessoryId === 'comms-pack') {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.38, 0.16), secondaryMat);
    pack.position.set(0, 1.24, -0.2);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.36, 6), gearMat);
    ant.position.set(0.11, 1.56, -0.22);
    body.add(pack, ant);
  } else if (opts.accessoryId === 'shoulder-rig') {
    const lPauldron = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.26), accentMat);
    lPauldron.position.set(-0.3, 1.4, 0);
    const rPauldron = lPauldron.clone();
    rPauldron.position.x = 0.3;
    body.add(lPauldron, rPauldron);
  }

  // Head group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.52, 0);
  body.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.12, 10), skinMat);
  neck.position.y = -0.02;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.27, 0.25), skinMat);
  head.position.y = 0.14;
  registerHit(head, 'head');
  headGroup.add(neck, head);

  if (opts.hairId === 'tactical-helmet') {
    const helm = new THREE.Mesh(
      new THREE.SphereGeometry(0.165, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
      secondaryMat
    );
    helm.position.set(0, 0.18, -0.01);
    registerHit(helm, 'head');
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.04, 0.29), gearMat);
    rim.position.set(0, 0.18, 0.01);
    headGroup.add(helm, rim);
  } else if (opts.hairId === 'visor-helm') {
    const fullHelm = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.3, 0.29), secondaryMat);
    fullHelm.position.set(0, 0.15, 0);
    registerHit(fullHelm, 'head');
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.1, 0.05), visorMat);
    visor.position.set(0, 0.16, 0.145);
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.24), accentMat);
    crest.position.set(0, 0.31, -0.01);
    headGroup.add(fullHelm, visor, crest);
  } else if (opts.hairId === 'recon-cap') {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.145, 0.1, 12), primaryMat);
    cap.position.set(0, 0.26, -0.01);
    const bill = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.025, 0.14), gearMat);
    bill.position.set(0, 0.22, 0.14);
    headGroup.add(cap, bill);
  } else {
    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.09, 0.26), new THREE.MeshStandardMaterial({ color: 0x261d17, roughness: 0.9 }));
    hair.position.set(0, 0.25, -0.01);
    headGroup.add(hair);
  }

  if (opts.accessoryId === 'goggles' && opts.hairId !== 'visor-helm') {
    const gog = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.075, 0.06), visorMat);
    gog.position.set(0, 0.17, 0.13);
    headGroup.add(gog);
  }

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.28, 1.38, 0);
  const lUpper = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.3, 0.13), primaryMat);
  lUpper.position.set(0, -0.14, 0);
  const lFore = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.26, 0.11), secondaryMat);
  lFore.position.set(0.05, -0.32, 0.12);
  lFore.rotation.x = -0.95;
  const lHand = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.09), gearMat);
  lHand.position.set(0.09, -0.36, 0.25);
  leftArm.add(lUpper, lFore, lHand);
  leftArm.rotation.x = -0.35;
  leftArm.rotation.z = -0.1;

  const rightArm = new THREE.Group();
  rightArm.position.set(0.28, 1.38, 0);
  const rUpper = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.3, 0.13), primaryMat);
  rUpper.position.set(0, -0.14, 0);
  const rFore = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.26, 0.11), secondaryMat);
  rFore.position.set(-0.02, -0.3, 0.14);
  rFore.rotation.x = -1.1;
  const rHand = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.09), gearMat);
  rHand.position.set(-0.02, -0.32, 0.28);

  const wMesh = buildWeaponMesh(opts.weaponId, 'factory', 'red-dot');
  wMesh.scale.setScalar(1.05);
  wMesh.position.set(-0.06, -0.28, 0.42);
  wMesh.rotation.y = Math.PI;
  rightArm.add(rUpper, rFore, rHand, wMesh);
  rightArm.rotation.x = -0.28;

  body.add(leftArm, rightArm);

  // Legs
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.11, 0.82, 0);
  const lThigh = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.38, 0.16), primaryMat);
  lThigh.position.y = -0.19;
  registerHit(lThigh, 'body');
  const lKnee = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.06), gearMat);
  lKnee.position.set(0, -0.38, 0.09);
  const lShin = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.34, 0.14), secondaryMat);
  lShin.position.y = -0.55;
  const lBoot = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.12, 0.24), gearMat);
  lBoot.position.set(0, -0.76, 0.04);
  leftLeg.add(lThigh, lKnee, lShin, lBoot);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.11, 0.82, 0);
  const rThigh = lThigh.clone();
  registerHit(rThigh, 'body');
  const rKnee = lKnee.clone();
  const rShin = lShin.clone();
  const rBoot = lBoot.clone();
  rightLeg.add(rThigh, rKnee, rShin, rBoot);

  body.add(leftLeg, rightLeg);

  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && !obj.userData.noShadow) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return { root, body, headGroup, leftArm, rightArm, leftLeg, rightLeg, hitMeshes, teamStripe };
}

export function animateCharacterPose(
  refs: CharacterModelRefs,
  t: number,
  speed: number,
  crouching: boolean,
  animId: AnimId = 'ready'
): void {
  const moving = speed > 0.4;
  if (moving) {
    const freq = speed > 6.5 ? 12 : 8;
    const swing = Math.sin(t * freq) * Math.min(0.65, speed * 0.085);
    refs.leftLeg.rotation.x = swing;
    refs.rightLeg.rotation.x = -swing;
    refs.body.position.y = (crouching ? -0.32 : 0) + Math.abs(Math.cos(t * freq)) * 0.045;
    refs.headGroup.rotation.y = Math.sin(t * freq * 0.5) * 0.04;
    refs.leftArm.rotation.x = -0.35 + swing * 0.15;
    refs.rightArm.rotation.x = -0.28 - swing * 0.08;
  } else {
    refs.leftLeg.rotation.x = THREE.MathUtils.lerp(refs.leftLeg.rotation.x, crouching ? -0.35 : 0, 0.14);
    refs.rightLeg.rotation.x = THREE.MathUtils.lerp(refs.rightLeg.rotation.x, crouching ? 0.35 : 0, 0.14);
    const breath = Math.sin(t * 2.1) * 0.014;
    refs.body.position.y = (crouching ? -0.32 : 0) + breath;
    if (animId === 'alert') {
      refs.headGroup.rotation.y = Math.sin(t * 1.4) * 0.38;
      refs.rightArm.rotation.x = -0.5 + Math.sin(t * 2.1) * 0.03;
      refs.leftArm.rotation.x = -0.4;
    } else if (animId === 'salute') {
      refs.headGroup.rotation.y = Math.sin(t * 0.9) * 0.08;
      refs.leftArm.rotation.x = -0.05;
      refs.rightArm.rotation.x = -0.22 + Math.sin(t * 1.8) * 0.04;
    } else {
      refs.headGroup.rotation.y = Math.sin(t * 1.0) * 0.14;
      refs.leftArm.rotation.x = -0.35 + breath * 2;
      refs.rightArm.rotation.x = -0.28 + breath * 1.5;
    }
  }
}

export function buildVehicleMesh(color = 0x454f59): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.58 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.85, metalness: 0.15 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x2a3b4c, roughness: 0.14, metalness: 0.88 });
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.72, 4.4), bodyMat);
  chassis.position.y = 0.82;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.72, 2.35), bodyMat);
  cabin.position.set(0, 1.5, -0.25);
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.54, 0.08), glassMat);
  windshield.position.set(0, 1.48, 0.94);
  windshield.rotation.x = -0.2;
  const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.44, 1.9), glassMat);
  sideGlass.position.set(0, 1.5, -0.25);

  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.24, 0.28), trimMat);
  bumper.position.set(0, 0.56, 2.26);
  const rack = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 1.7), trimMat);
  rack.position.set(0, 1.9, -0.35);

  const headL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), lightMat);
  headL.position.set(-0.7, 0.92, 2.21);
  const headR = headL.clone();
  headR.position.x = 0.7;

  const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.08), tailMat);
  tailL.position.set(-0.7, 0.92, -2.21);
  const tailR = tailL.clone();
  tailR.position.x = 0.7;

  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.34, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.36, 10);
  rimGeo.rotateZ(Math.PI / 2);
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x8b95a0, metalness: 0.78, roughness: 0.28 });

  const wPos: [number, number][] = [
    [-1.08, 1.38],
    [1.08, 1.38],
    [-1.08, -1.38],
    [1.08, -1.38],
  ];
  for (const [wx, wz] of wPos) {
    const tire = new THREE.Mesh(wheelGeo, trimMat);
    tire.position.set(wx, 0.42, wz);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.set(wx, 0.42, wz);
    g.add(tire, rim);
  }

  g.add(chassis, cabin, windshield, sideGlass, bumper, rack, headL, headR, tailL, tailR);
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

export function buildLootCrateMesh(kind: 'weapon' | 'armor' | 'medkit' | 'ammo'): THREE.Group {
  const g = new THREE.Group();
  const bodyColor =
    kind === 'weapon' ? 0x4b5563 : kind === 'armor' ? 0x3b6e94 : kind === 'medkit' ? 0xb53c3c : 0x6f6838;
  const bandColor =
    kind === 'weapon' ? 0xe8a838 : kind === 'armor' ? 0x7dd3fc : kind === 'medkit' ? 0xf8fafc : 0xfacc15;

  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.48, 0.58),
    new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.55, metalness: 0.35 })
  );
  box.position.y = 0.26;
  const lid = new THREE.Mesh(
    new THREE.BoxGeometry(0.94, 0.08, 0.62),
    new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.42, metalness: 0.6 })
  );
  lid.position.y = 0.52;
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.96, 0.07, 0.14),
    new THREE.MeshStandardMaterial({ color: bandColor, roughness: 0.3, metalness: 0.2, emissive: bandColor, emissiveIntensity: 0.22 })
  );
  stripe.position.y = 0.55;
  g.add(box, lid, stripe);
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

export interface CivilianModelRefs {
  root: THREE.Group;
  body: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
}

const CIV_SHIRTS = [0xd66853, 0x3b82a6, 0xe2c06b, 0x5f8f6b, 0xc2ccd6, 0x8d6e99, 0xa85751, 0x5c768d];
const CIV_PANTS = [0x2f3b4a, 0x3c3631, 0x524c44, 0x262c34, 0x4b5563];
const CIV_SKINS = [0xd9b392, 0xc99c78, 0xa4714e, 0x80553a, 0xe3c2a6];
const CIV_HAIR = [0x241c17, 0x4a3321, 0x705335, 0x18181b, 0x6b6f75];

export function buildCivilianModel(seed: number, contactShadowTex?: THREE.Texture): CivilianModelRefs {
  const pick = <T,>(arr: T[], off = 0) => arr[Math.abs(seed + off) % arr.length];
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const shirtMat = new THREE.MeshStandardMaterial({ color: pick(CIV_SHIRTS, 0), roughness: 0.85, metalness: 0.04 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pick(CIV_PANTS, 1), roughness: 0.88, metalness: 0.03 });
  const skinMat = new THREE.MeshStandardMaterial({ color: pick(CIV_SKINS, 2), roughness: 0.72, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ color: pick(CIV_HAIR, 3), roughness: 0.9 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.65, metalness: 0.1 });

  if (contactShadowTex) {
    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 1.15),
      new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, depthWrite: false, opacity: 0.45 })
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.022;
    root.add(sh);
  }

  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.2), pantsMat);
  pelvis.position.y = 0.84;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.48, 0.22), shirtMat);
  torso.position.y = 1.16;
  body.add(pelvis, torso);

  // Optional everyday bag/backpack
  if (seed % 3 === 0) {
    const bag = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.3, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x4b3f35, roughness: 0.85 })
    );
    bag.position.set(0, 1.18, -0.16);
    body.add(bag);
  }

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.44, 0);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.24, 0.21), skinMat);
  head.position.y = 0.13;
  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.09, 0.23), hairMat);
  hair.position.set(0, 0.24, -0.01);
  headGroup.add(head, hair);
  body.add(headGroup);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.24, 1.34, 0);
  const lSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.26, 0.11), shirtMat);
  lSleeve.position.y = -0.12;
  const lFore = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.24, 0.09), skinMat);
  lFore.position.y = -0.34;
  leftArm.add(lSleeve, lFore);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.24, 1.34, 0);
  const rSleeve = lSleeve.clone();
  const rFore = lFore.clone();
  rightArm.add(rSleeve, rFore);

  // Optional shopping tote in hand
  if (seed % 4 === 1) {
    const tote = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.22, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xd9c2a0, roughness: 0.9 })
    );
    tote.position.set(0.06, -0.52, 0.02);
    rightArm.add(tote);
  }
  body.add(leftArm, rightArm);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.09, 0.78, 0);
  const lLeg = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.68, 0.13), pantsMat);
  lLeg.position.y = -0.34;
  const lShoe = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.1, 0.2), shoeMat);
  lShoe.position.set(0, -0.73, 0.03);
  leftLeg.add(lLeg, lShoe);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.09, 0.78, 0);
  rightLeg.add(lLeg.clone(), lShoe.clone());
  body.add(leftLeg, rightLeg);

  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  return { root, body, headGroup, leftArm, rightArm, leftLeg, rightLeg };
}

export function animateCivilianPose(refs: CivilianModelRefs, t: number, speed: number, panicking: boolean): void {
  if (speed > 0.25) {
    const freq = panicking ? 13 : 6.5;
    const amp = panicking ? 0.68 : 0.42;
    const swing = Math.sin(t * freq) * amp;
    refs.leftLeg.rotation.x = swing;
    refs.rightLeg.rotation.x = -swing;
    refs.leftArm.rotation.x = panicking ? -0.9 + swing * 0.4 : -swing * 0.75;
    refs.rightArm.rotation.x = panicking ? -0.9 - swing * 0.4 : swing * 0.75;
    refs.body.position.y = Math.abs(Math.cos(t * freq)) * (panicking ? 0.06 : 0.03);
    refs.headGroup.rotation.y = 0;
  } else {
    refs.leftLeg.rotation.x = THREE.MathUtils.lerp(refs.leftLeg.rotation.x, 0, 0.15);
    refs.rightLeg.rotation.x = THREE.MathUtils.lerp(refs.rightLeg.rotation.x, 0, 0.15);
    refs.leftArm.rotation.x = THREE.MathUtils.lerp(refs.leftArm.rotation.x, 0, 0.15);
    refs.rightArm.rotation.x = THREE.MathUtils.lerp(refs.rightArm.rotation.x, 0, 0.15);
    refs.body.position.y = Math.sin(t * 2) * 0.01;
    refs.headGroup.rotation.y = Math.sin(t * 0.9) * 0.35;
  }
}

export interface TrafficVehicleRefs {
  root: THREE.Group;
  wheels: THREE.Mesh[];
  halfWidth: number;
  halfLength: number;
}

export function buildTrafficVehicleMesh(
  variant: 'sedan' | 'suv' | 'van' | 'truck',
  color: number
): TrafficVehicleRefs {
  const root = new THREE.Group();
  const wheels: THREE.Mesh[] = [];
  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.38, metalness: 0.56 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.85, metalness: 0.15 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x243445, roughness: 0.12, metalness: 0.9 });
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x9aa4b0, metalness: 0.8, roughness: 0.25 });

  const width = variant === 'van' || variant === 'truck' ? 2.15 : 1.98;
  const length = variant === 'van' ? 4.8 : variant === 'truck' ? 5.1 : variant === 'suv' ? 4.4 : 4.25;
  const cabHeight = variant === 'van' ? 1.25 : variant === 'suv' ? 0.78 : variant === 'truck' ? 0.75 : 0.6;
  const cabLen = variant === 'van' ? 3.5 : variant === 'truck' ? 1.75 : variant === 'suv' ? 2.5 : 2.15;
  const cabZ = variant === 'truck' ? 0.55 : variant === 'van' ? -0.1 : -0.2;

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(width, 0.68, length), bodyMat);
  chassis.position.y = 0.76;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(width - 0.18, cabHeight, cabLen), bodyMat);
  cabin.position.set(0, 1.1 + cabHeight / 2, cabZ);
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(width - 0.3, cabHeight * 0.74, 0.08), glassMat);
  windshield.position.set(0, 1.1 + cabHeight * 0.45, cabZ + cabLen / 2 + 0.01);
  windshield.rotation.x = -0.16;
  const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(width - 0.14, cabHeight * 0.6, cabLen * 0.78), glassMat);
  sideGlass.position.set(0, 1.1 + cabHeight * 0.52, cabZ);

  if (variant === 'truck') {
    const cargoBed = new THREE.Mesh(new THREE.BoxGeometry(width, 0.55, 2.3), trimMat);
    cargoBed.position.set(0, 1.32, -1.25);
    root.add(cargoBed);
  }

  const bumperF = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.22, 0.22), trimMat);
  bumperF.position.set(0, 0.52, length / 2 + 0.04);
  const bumperR = bumperF.clone();
  bumperR.position.z = -length / 2 - 0.04;

  const headL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.15, 0.08), lightMat);
  headL.position.set(-width * 0.34, 0.88, length / 2 + 0.01);
  const headR = headL.clone();
  headR.position.x = width * 0.34;
  const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.08), tailMat);
  tailL.position.set(-width * 0.34, 0.88, -length / 2 - 0.01);
  const tailR = tailL.clone();
  tailR.position.x = width * 0.34;

  const wheelRadius = variant === 'suv' || variant === 'truck' ? 0.42 : 0.36;
  const wheelGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.3, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(wheelRadius * 0.54, wheelRadius * 0.54, 0.32, 10);
  rimGeo.rotateZ(Math.PI / 2);

  const zOff = length * 0.32;
  const xOff = width * 0.5 + 0.02;
  for (const [wx, wz] of [[-xOff, zOff], [xOff, zOff], [-xOff, -zOff], [xOff, -zOff]]) {
    const tire = new THREE.Mesh(wheelGeo, trimMat);
    tire.position.set(wx, wheelRadius, wz);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    tire.add(rim);
    wheels.push(tire);
    root.add(tire);
  }

  root.add(chassis, cabin, windshield, sideGlass, bumperF, bumperR, headL, headR, tailL, tailR);
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  return { root, wheels, halfWidth: width / 2 + 0.18, halfLength: length / 2 + 0.2 };
}
