import * as THREE from 'three';

export interface ProceduralTextures {
  roadAlbedo: THREE.CanvasTexture;
  roadBump: THREE.CanvasTexture;
  snowAlbedo: THREE.CanvasTexture;
  snowBump: THREE.CanvasTexture;
  woodAlbedo: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  // 1. Warm Cobblestone / Winter Asphalt Road Texture
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = 256;
  roadCanvas.height = 256;
  const rCtx = roadCanvas.getContext('2d')!;
  rCtx.fillStyle = '#3a4152';
  rCtx.fillRect(0, 0, 256, 256);

  const roadBumpCanvas = document.createElement('canvas');
  roadBumpCanvas.width = 256;
  roadBumpCanvas.height = 256;
  const rbCtx = roadBumpCanvas.getContext('2d')!;
  rbCtx.fillStyle = '#555555';
  rbCtx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const cols = 8;
  const cw = 256 / cols;
  const ch = 256 / rows;
  for (let row = 0; row < rows; row++) {
    const offset = (row % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * cw + offset;
      const y = row * ch;
      const shade = 64 + ((row * 17 + col * 31) % 24);
      rCtx.fillStyle = `rgb(${shade}, ${shade + 6}, ${shade + 18})`;
      rCtx.beginPath();
      rCtx.roundRect(x + 2, y + 2, cw - 4, ch - 4, 5);
      rCtx.fill();

      const bShade = 155 + ((row * 13 + col * 29) % 55);
      rbCtx.fillStyle = `rgb(${bShade}, ${bShade}, ${bShade})`;
      rbCtx.beginPath();
      rbCtx.roundRect(x + 2, y + 2, cw - 4, ch - 4, 5);
      rbCtx.fill();
    }
  }

  // Subtle frost speckles on road stones
  for (let i = 0; i < 180; i++) {
    const sx = (i * 73) % 256;
    const sy = (i * 137) % 256;
    rCtx.fillStyle = 'rgba(220, 232, 248, 0.14)';
    rCtx.fillRect(sx, sy, 2, 2);
  }

  const roadAlbedo = new THREE.CanvasTexture(roadCanvas);
  roadAlbedo.colorSpace = THREE.SRGBColorSpace;
  roadAlbedo.wrapS = THREE.RepeatWrapping;
  roadAlbedo.wrapT = THREE.RepeatWrapping;
  roadAlbedo.repeat.set(14, 14);
  roadAlbedo.anisotropy = maxAnisotropy;

  const roadBump = new THREE.CanvasTexture(roadBumpCanvas);
  roadBump.wrapS = THREE.RepeatWrapping;
  roadBump.wrapT = THREE.RepeatWrapping;
  roadBump.repeat.set(14, 14);
  roadBump.anisotropy = maxAnisotropy;

  // 2. Cozy Snow Crust Ground Texture (cool winter twilight tint for clear road contrast)
  const snowCanvas = document.createElement('canvas');
  snowCanvas.width = 256;
  snowCanvas.height = 256;
  const sCtx = snowCanvas.getContext('2d')!;
  sCtx.fillStyle = '#cfdff0';
  sCtx.fillRect(0, 0, 256, 256);

  const snowBumpCanvas = document.createElement('canvas');
  snowBumpCanvas.width = 256;
  snowBumpCanvas.height = 256;
  const sbCtx = snowBumpCanvas.getContext('2d')!;
  sbCtx.fillStyle = '#808080';
  sbCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 400; i++) {
    const x = (i * 97) % 256;
    const y = (i * 53) % 256;
    const r = 4 + (i % 10);
    sCtx.fillStyle = i % 2 === 0 ? 'rgba(244,249,255,0.42)' : 'rgba(176,200,228,0.32)';
    sCtx.beginPath();
    sCtx.arc(x, y, r, 0, Math.PI * 2);
    sCtx.fill();

    sbCtx.fillStyle = i % 2 === 0 ? 'rgba(210,210,210,0.28)' : 'rgba(95,95,95,0.22)';
    sbCtx.beginPath();
    sbCtx.arc(x, y, r, 0, Math.PI * 2);
    sbCtx.fill();
  }

  const snowAlbedo = new THREE.CanvasTexture(snowCanvas);
  snowAlbedo.colorSpace = THREE.SRGBColorSpace;
  snowAlbedo.wrapS = THREE.RepeatWrapping;
  snowAlbedo.wrapT = THREE.RepeatWrapping;
  snowAlbedo.repeat.set(16, 16);
  snowAlbedo.anisotropy = maxAnisotropy;

  const snowBump = new THREE.CanvasTexture(snowBumpCanvas);
  snowBump.wrapS = THREE.RepeatWrapping;
  snowBump.wrapT = THREE.RepeatWrapping;
  snowBump.repeat.set(16, 16);
  snowBump.anisotropy = maxAnisotropy;

  // 3. Timber Log Cabin Texture
  const woodCanvas = document.createElement('canvas');
  woodCanvas.width = 128;
  woodCanvas.height = 128;
  const wCtx = woodCanvas.getContext('2d')!;
  wCtx.fillStyle = '#7c4c2f';
  wCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 16) {
    wCtx.fillStyle = y % 32 === 0 ? '#8c5838' : '#73452a';
    wCtx.fillRect(0, y + 1, 128, 13);
    wCtx.fillStyle = '#4e2d1a';
    wCtx.fillRect(0, y, 128, 2);
  }
  const woodAlbedo = new THREE.CanvasTexture(woodCanvas);
  woodAlbedo.colorSpace = THREE.SRGBColorSpace;
  woodAlbedo.wrapS = THREE.RepeatWrapping;
  woodAlbedo.wrapT = THREE.RepeatWrapping;
  woodAlbedo.anisotropy = maxAnisotropy;

  // 4. Soft Radial Contact Shadow Disc
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const shCtx = shadowCanvas.getContext('2d')!;
  const grad = shCtx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(18, 28, 48, 0.75)');
  grad.addColorStop(0.55, 'rgba(18, 28, 48, 0.35)');
  grad.addColorStop(1, 'rgba(18, 28, 48, 0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 128, 128);

  const contactShadow = new THREE.CanvasTexture(shadowCanvas);

  return {
    roadAlbedo,
    roadBump,
    snowAlbedo,
    snowBump,
    woodAlbedo,
    contactShadow,
    dispose: () => {
      roadAlbedo.dispose();
      roadBump.dispose();
      snowAlbedo.dispose();
      snowBump.dispose();
      woodAlbedo.dispose();
      contactShadow.dispose();
    },
  };
}
