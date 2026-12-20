import * as THREE from 'three';

function makeCanvas(w = 256, h = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
  srgb = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, anisotropy);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface TexturePack {
  asphalt: THREE.CanvasTexture;
  concrete: THREE.CanvasTexture;
  buildingGlass: THREE.CanvasTexture;
  sand: THREE.CanvasTexture;
  adobe: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  dirt: THREE.CanvasTexture;
  wood: THREE.CanvasTexture;
  metalCorrugated: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): TexturePack {
  const all: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    all.push(t);
    return t;
  };

  // Asphalt with subtle aggregate noise
  const [ac, actx] = makeCanvas(256, 256);
  actx.fillStyle = '#333840';
  actx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const v = 38 + Math.floor(Math.random() * 28);
    actx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    actx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const asphalt = track(finalizeTexture(ac, 14, 14, maxAnisotropy));

  // Concrete panels
  const [cc, cctx] = makeCanvas(256, 256);
  cctx.fillStyle = '#6f6c66';
  cctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3000; i++) {
    const v = 96 + Math.floor(Math.random() * 34);
    cctx.fillStyle = `rgba(${v},${v - 2},${v - 5},0.35)`;
    cctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  cctx.strokeStyle = 'rgba(40,38,34,0.35)';
  cctx.lineWidth = 2;
  cctx.strokeRect(1, 1, 126, 126);
  cctx.strokeRect(128, 1, 126, 126);
  cctx.strokeRect(1, 128, 126, 126);
  cctx.strokeRect(128, 128, 126, 126);
  const concrete = track(finalizeTexture(cc, 10, 10, maxAnisotropy));

  // Building facade windows
  const [bc, bctx] = makeCanvas(256, 256);
  bctx.fillStyle = '#404a56';
  bctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 6; col++) {
      const lit = Math.random() > 0.62;
      bctx.fillStyle = lit
        ? Math.random() > 0.5
          ? '#a8c2d8'
          : '#d6c29a'
        : '#1e2833';
      bctx.fillRect(10 + col * 40, 8 + row * 30, 28, 18);
      bctx.strokeStyle = '#5c6978';
      bctx.lineWidth = 1;
      bctx.strokeRect(10 + col * 40, 8 + row * 30, 28, 18);
    }
  }
  const buildingGlass = track(finalizeTexture(bc, 1, 2, maxAnisotropy));

  // Sand ripples
  const [sc, sctx] = makeCanvas(256, 256);
  sctx.fillStyle = '#c5a170';
  sctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 8) {
    const g = sctx.createLinearGradient(0, y, 0, y + 8);
    g.addColorStop(0, 'rgba(232,202,155,0.28)');
    g.addColorStop(0.5, 'rgba(158,120,76,0.22)');
    g.addColorStop(1, 'rgba(232,202,155,0.12)');
    sctx.fillStyle = g;
    sctx.fillRect(0, y, 256, 8);
  }
  for (let i = 0; i < 2400; i++) {
    sctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,235,200,0.18)' : 'rgba(120,86,48,0.18)';
    sctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const sand = track(finalizeTexture(sc, 16, 16, maxAnisotropy));

  // Adobe plaster
  const [adc, adctx] = makeCanvas(256, 256);
  adctx.fillStyle = '#c49d72';
  adctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3600; i++) {
    const r = 175 + Math.floor(Math.random() * 35);
    const g = 138 + Math.floor(Math.random() * 28);
    const b = 96 + Math.floor(Math.random() * 22);
    adctx.fillStyle = `rgba(${r},${g},${b},0.28)`;
    adctx.fillRect(Math.random() * 256, Math.random() * 256, 4, 4);
  }
  const adobe = track(finalizeTexture(adc, 2, 2, maxAnisotropy));

  // Grass turf
  const [gc, gctx] = makeCanvas(256, 256);
  gctx.fillStyle = '#485b3d';
  gctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4500; i++) {
    const g = 78 + Math.floor(Math.random() * 44);
    gctx.fillStyle = `rgba(${Math.floor(g * 0.72)},${g},${Math.floor(g * 0.52)},0.45)`;
    gctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 4);
  }
  const grass = track(finalizeTexture(gc, 18, 18, maxAnisotropy));

  // Dirt road
  const [dc, dctx] = makeCanvas(256, 256);
  dctx.fillStyle = '#6f5942';
  dctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3000; i++) {
    const v = 82 + Math.floor(Math.random() * 40);
    dctx.fillStyle = `rgba(${v + 18},${v},${v - 18},0.3)`;
    dctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 2);
  }
  const dirt = track(finalizeTexture(dc, 8, 8, maxAnisotropy));

  // Timber wood planks
  const [wc, wctx] = makeCanvas(256, 256);
  wctx.fillStyle = '#6b4c32';
  wctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8; i++) {
    wctx.fillStyle = i % 2 === 0 ? '#735337' : '#63462d';
    wctx.fillRect(0, i * 32, 256, 30);
    wctx.fillStyle = 'rgba(30,20,12,0.5)';
    wctx.fillRect(0, i * 32 + 30, 256, 2);
    for (let s = 0; s < 14; s++) {
      wctx.fillStyle = 'rgba(40,25,14,0.16)';
      wctx.fillRect(0, i * 32 + Math.random() * 28, 256, 1);
    }
  }
  const wood = track(finalizeTexture(wc, 2, 2, maxAnisotropy));

  // Corrugated metal shipping container
  const [mc, mctx] = makeCanvas(256, 256);
  mctx.fillStyle = '#4e5d6c';
  mctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 16) {
    mctx.fillStyle = 'rgba(255,255,255,0.08)';
    mctx.fillRect(x, 0, 5, 256);
    mctx.fillStyle = 'rgba(0,0,0,0.18)';
    mctx.fillRect(x + 8, 0, 5, 256);
  }
  const metalCorrugated = track(finalizeTexture(mc, 1, 1, maxAnisotropy));

  // Soft radial contact shadow
  const [shc, shctx] = makeCanvas(128, 128);
  const grad = shctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.55)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  shctx.fillStyle = grad;
  shctx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shc);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  all.push(contactShadow);

  return {
    asphalt,
    concrete,
    buildingGlass,
    sand,
    adobe,
    grass,
    dirt,
    wood,
    metalCorrugated,
    contactShadow,
    dispose: () => {
      for (const t of all) t.dispose();
    },
  };
}
