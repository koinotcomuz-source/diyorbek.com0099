import * as THREE from "three";

// Seamless spherical 3D value noise so equirectangular planet textures have zero UV seams
function hash3(x: number, y: number, z: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function noise3D(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const fz = smooth(z - iz);

  const n000 = hash3(ix, iy, iz);
  const n100 = hash3(ix + 1, iy, iz);
  const n010 = hash3(ix, iy + 1, iz);
  const n110 = hash3(ix + 1, iy + 1, iz);
  const n001 = hash3(ix, iy, iz + 1);
  const n101 = hash3(ix + 1, iy, iz + 1);
  const n011 = hash3(ix, iy + 1, iz + 1);
  const n111 = hash3(ix + 1, iy + 1, iz + 1);

  const nx00 = n000 + (n100 - n000) * fx;
  const nx10 = n010 + (n110 - n010) * fx;
  const nx01 = n001 + (n101 - n001) * fx;
  const nx11 = n011 + (n111 - n011) * fx;

  const nxy0 = nx00 + (nx10 - nx00) * fy;
  const nxy1 = nx01 + (nx11 - nx01) * fy;

  return nxy0 + (nxy1 - nxy0) * fz;
}

function fbm3D(x: number, y: number, z: number, octaves = 5): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    value += amp * noise3D(x * freq, y * freq, z * freq);
    freq *= 2.07;
    amp *= 0.5;
  }
  return value;
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export interface PlanetTextureSet {
  map: THREE.CanvasTexture;
  bumpMap?: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
  cloudMap?: THREE.CanvasTexture;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAniso: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export function createPlanetTextureSet(
  bodyId: string,
  maxAniso: number,
  highRes: boolean
): PlanetTextureSet {
  const width = highRes ? 1536 : 512;
  const height = highRes ? 768 : 256;

  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = width;
  colorCanvas.height = height;
  const cCtx = colorCanvas.getContext("2d")!;
  const cImg = cCtx.createImageData(width, height);
  const cData = cImg.data;

  const needBump = bodyId === "mercury" || bodyId === "earth" || bodyId === "mars" || bodyId === "moon";
  const bumpCanvas = needBump ? document.createElement("canvas") : null;
  if (bumpCanvas) {
    bumpCanvas.width = width;
    bumpCanvas.height = height;
  }
  const bCtx = bumpCanvas?.getContext("2d") || null;
  const bImg = bCtx ? bCtx.createImageData(width, height) : null;
  const bData = bImg?.data || null;

  const needRough = bodyId === "earth";
  const roughCanvas = needRough ? document.createElement("canvas") : null;
  if (roughCanvas) {
    roughCanvas.width = width;
    roughCanvas.height = height;
  }
  const rCtx = roughCanvas?.getContext("2d") || null;
  const rImg = rCtx ? rCtx.createImageData(width, height) : null;
  const rData = rImg?.data || null;

  // Deterministic crater centers for rocky worlds
  const craters: Array<{ x: number; y: number; z: number; r: number }> = [];
  if (bodyId === "mercury" || bodyId === "moon" || bodyId === "mars") {
    const count = bodyId === "mars" ? 28 : 65;
    for (let i = 0; i < count; i++) {
      const u = hash3(i * 1.3, 4.1, 9.2) * Math.PI * 2;
      const v = Math.acos(2 * hash3(i * 2.7, 7.3, 1.9) - 1);
      craters.push({
        x: Math.sin(v) * Math.cos(u),
        y: Math.cos(v),
        z: Math.sin(v) * Math.sin(u),
        r: 0.05 + hash3(i, 3.1, 5.5) * 0.14,
      });
    }
  }

  for (let py = 0; py < height; py++) {
    const v = (py + 0.5) / height;
    const phi = v * Math.PI; // 0 (north) .. PI (south)
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    const absLat = Math.abs(cosPhi);

    for (let px = 0; px < width; px++) {
      const u = (px + 0.5) / width;
      const theta = u * Math.PI * 2;
      const sx = sinPhi * Math.cos(theta);
      const sy = cosPhi;
      const sz = sinPhi * Math.sin(theta);

      const idx = (py * width + px) * 4;
      let r = 128;
      let g = 128;
      let b = 128;
      let bumpVal = 128;
      let roughVal = 200;

      if (bodyId === "earth") {
        const cont = fbm3D(sx * 2.4 + 3.1, sy * 2.4 + 1.7, sz * 2.4 + 5.2, 6);
        const detail = fbm3D(sx * 9.5 + 11.2, sy * 9.5, sz * 9.5 + 7.4, 4);
        const ridge = cont + (detail - 0.5) * 0.28;
        const iceThreshold = 0.87 + (detail - 0.5) * 0.08;

        if (absLat > iceThreshold) {
          // Polar ice caps
          r = 236;
          g = 244;
          b = 252;
          bumpVal = 175;
          roughVal = 140;
        } else if (ridge < 0.515) {
          // Deep to coastal ocean
          const depth = Math.max(0, Math.min(1, ridge / 0.515));
          r = lerp(8, 22, Math.pow(depth, 2));
          g = lerp(26, 98, Math.pow(depth, 1.5));
          b = lerp(68, 168, Math.pow(depth, 1.2));
          bumpVal = 90;
          roughVal = 48; // Glossy ocean specular!
        } else {
          // Continents: coastal lowland -> lush green -> arid desert -> alpine peaks
          const elev = (ridge - 0.515) / 0.485;
          const moisture = fbm3D(sx * 4.2 + 19.1, sy * 4.2, sz * 4.2 + 2.8, 3);
          if (elev > 0.42) {
            // Mountain / alpine snow
            const t = Math.min(1, (elev - 0.42) / 0.35);
            r = lerp(115, 228, t);
            g = lerp(104, 232, t);
            b = lerp(92, 238, t);
            bumpVal = 165 + t * 85;
            roughVal = 225;
          } else if (absLat < 0.55 && moisture < 0.46) {
            // Desert belt
            r = lerp(178, 206, detail);
            g = lerp(146, 174, detail);
            b = lerp(98, 122, detail);
            bumpVal = 145 + elev * 45;
            roughVal = 235;
          } else {
            // Forest & plains
            r = lerp(34, 76, detail);
            g = lerp(84, 134, detail);
            b = lerp(42, 62, detail);
            bumpVal = 136 + elev * 55;
            roughVal = 215;
          }
        }
      } else if (bodyId === "mars") {
        const base = fbm3D(sx * 3.1 + 7.2, sy * 3.1, sz * 3.1 + 4.4, 5);
        const fine = fbm3D(sx * 12.0, sy * 12.0, sz * 12.0, 3);
        let craterOffset = 0;
        for (let c = 0; c < craters.length; c++) {
          const cr = craters[c];
          const d = Math.hypot(sx - cr.x, sy - cr.y, sz - cr.z);
          if (d < cr.r) {
            const norm = d / cr.r;
            craterOffset += norm > 0.82 ? (1 - norm) * 1.4 : -0.35 * (1 - norm);
          }
        }
        if (absLat > 0.92 + (fine - 0.5) * 0.06) {
          r = 238;
          g = 232;
          b = 228;
          bumpVal = 190;
        } else {
          const darkBasalt = smooth(Math.max(0, Math.min(1, (base - 0.35) * 2.2)));
          r = lerp(118, 206, darkBasalt) + (fine - 0.5) * 34;
          g = lerp(56, 98, darkBasalt) + (fine - 0.5) * 24;
          b = lerp(38, 62, darkBasalt) + (fine - 0.5) * 16;
          bumpVal = 128 + (base - 0.5) * 90 + craterOffset * 55;
        }
      } else if (bodyId === "mercury" || bodyId === "moon") {
        const base = fbm3D(sx * 3.6 + 1.1, sy * 3.6, sz * 3.6 + 8.9, 5);
        const fine = fbm3D(sx * 14.0, sy * 14.0, sz * 14.0, 3);
        let craterDelta = 0;
        for (let c = 0; c < craters.length; c++) {
          const cr = craters[c];
          const d = Math.hypot(sx - cr.x, sy - cr.y, sz - cr.z);
          if (d < cr.r) {
            const norm = d / cr.r;
            craterDelta += norm > 0.8 ? 0.28 : -0.38 * (1 - norm);
          }
        }
        const tone = (base * 0.65 + fine * 0.35) + craterDelta * 0.35;
        const lum = bodyId === "mercury" ? lerp(82, 178, tone) : lerp(92, 208, tone);
        r = lum * 1.02;
        g = lum * 0.99;
        b = lum * 0.95;
        bumpVal = 128 + (tone - 0.5) * 140;
      } else if (bodyId === "venus") {
        const swirl = fbm3D(sx * 2.2, sy * 6.5 + 1.5, sz * 2.2, 5);
        const streak = fbm3D(sx * 4.5 + swirl * 1.8, sy * 9.0, sz * 4.5, 4);
        const band = 0.5 + 0.5 * Math.sin(sy * 11 + swirl * 4.0);
        const mixVal = band * 0.45 + streak * 0.55;
        r = lerp(188, 242, mixVal);
        g = lerp(142, 208, mixVal);
        b = lerp(74, 134, mixVal);
      } else if (bodyId === "jupiter") {
        const turb = fbm3D(sx * 4.5, sy * 8.0, sz * 4.5, 5);
        const fine = fbm3D(sx * 12.0 + turb * 2.5, sy * 16.0, sz * 12.0, 3);
        const yWarp = sy + (turb - 0.5) * 0.14 + (fine - 0.5) * 0.04;
        const bandWave = Math.sin(yWarp * 22.0);
        const zone = 0.5 + 0.5 * bandWave;

        r = lerp(164, 232, zone) + (fine - 0.5) * 26;
        g = lerp(112, 208, zone) + (fine - 0.5) * 22;
        b = lerp(78, 172, zone) + (fine - 0.5) * 18;

        // Great Red Spot at ~22 deg south
        const spotLat = -0.36;
        const spotLon = 0.35;
        const dLat = (sy - spotLat) / 0.095;
        const dLon = ((u - spotLon + 1.5) % 1 - 0.5) * Math.PI * 2 / 0.28;
        const spotDist = Math.hypot(dLat, dLon);
        if (spotDist < 1.0) {
          const sMix = smooth(1 - spotDist);
          const swirlRing = 0.5 + 0.5 * Math.sin(spotDist * 10.0);
          r = lerp(r, lerp(196, 224, swirlRing), sMix * 0.9);
          g = lerp(g, lerp(78, 112, swirlRing), sMix * 0.9);
          b = lerp(b, lerp(54, 72, swirlRing), sMix * 0.9);
        }
      } else if (bodyId === "saturn") {
        const turb = fbm3D(sx * 3.5, sy * 10.0, sz * 3.5, 4);
        const yWarp = sy + (turb - 0.5) * 0.06;
        const band = 0.5 + 0.5 * Math.sin(yWarp * 26.0);
        r = lerp(194, 236, band);
        g = lerp(172, 214, band);
        b = lerp(124, 168, band);
      } else if (bodyId === "uranus") {
        const haze = fbm3D(sx * 2.5, sy * 6.0, sz * 2.5, 3);
        const band = 0.5 + 0.5 * Math.sin(sy * 12.0 + haze * 1.5);
        r = lerp(110, 152, band);
        g = lerp(206, 236, band);
        b = lerp(218, 242, band);
      } else if (bodyId === "neptune") {
        const turb = fbm3D(sx * 3.8, sy * 8.0, sz * 3.8, 5);
        const band = 0.5 + 0.5 * Math.sin(sy * 16.0 + turb * 2.2);
        r = lerp(34, 68, band);
        g = lerp(74, 134, band);
        b = lerp(188, 244, band);
        // Subtle white methane cirrus streaks
        if (turb > 0.72) {
          const wMix = smooth((turb - 0.72) / 0.2);
          r = lerp(r, 210, wMix * 0.65);
          g = lerp(g, 232, wMix * 0.65);
          b = lerp(b, 255, wMix * 0.65);
        }
      }

      cData[idx] = clampByte(r);
      cData[idx + 1] = clampByte(g);
      cData[idx + 2] = clampByte(b);
      cData[idx + 3] = 255;

      if (bData) {
        const bv = clampByte(bumpVal);
        bData[idx] = bv;
        bData[idx + 1] = bv;
        bData[idx + 2] = bv;
        bData[idx + 3] = 255;
      }

      if (rData) {
        const rv = clampByte(roughVal);
        rData[idx] = rv;
        rData[idx + 1] = rv;
        rData[idx + 2] = rv;
        rData[idx + 3] = 255;
      }
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  const result: PlanetTextureSet = {
    map: finalizeTexture(colorCanvas, true, maxAniso),
  };

  if (bumpCanvas && bCtx && bImg) {
    bCtx.putImageData(bImg, 0, 0);
    result.bumpMap = finalizeTexture(bumpCanvas, false, maxAniso);
  }
  if (roughCanvas && rCtx && rImg) {
    rCtx.putImageData(rImg, 0, 0);
    result.roughnessMap = finalizeTexture(roughCanvas, false, maxAniso);
  }

  // Earth atmospheric cloud layer texture
  if (bodyId === "earth") {
    const cloudCanvas = document.createElement("canvas");
    cloudCanvas.width = width;
    cloudCanvas.height = height;
    const clCtx = cloudCanvas.getContext("2d")!;
    const clImg = clCtx.createImageData(width, height);
    const clData = clImg.data;
    for (let py = 0; py < height; py++) {
      const phi = ((py + 0.5) / height) * Math.PI;
      const sinPhi = Math.sin(phi);
      const cosPhi = Math.cos(phi);
      for (let px = 0; px < width; px++) {
        const theta = ((px + 0.5) / width) * Math.PI * 2;
        const sx = sinPhi * Math.cos(theta);
        const sy = cosPhi;
        const sz = sinPhi * Math.sin(theta);
        const n = fbm3D(sx * 4.8 + 21.3, sy * 5.6 + 8.1, sz * 4.8 + 14.7, 5);
        const alpha = n > 0.53 ? Math.min(255, ((n - 0.53) / 0.25) * 230) : 0;
        const idx = (py * width + px) * 4;
        clData[idx] = 250;
        clData[idx + 1] = 252;
        clData[idx + 2] = 255;
        clData[idx + 3] = clampByte(alpha);
      }
    }
    clCtx.putImageData(clImg, 0, 0);
    result.cloudMap = finalizeTexture(cloudCanvas, true, maxAniso);
  }

  return result;
}

export function createSaturnRingTexture(maxAniso: number): THREE.CanvasTexture {
  const width = 1024;
  const height = 16;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(width, height);
  const data = img.data;

  for (let x = 0; x < width; x++) {
    const t = x / (width - 1); // 0 = inner C ring edge, 1 = outer A ring edge
    let alpha = 0;
    let r = 225;
    let g = 204;
    let b = 164;

    const ripple = 0.85 + 0.15 * Math.sin(t * 210) * Math.cos(t * 87);

    if (t < 0.08) {
      alpha = 0;
    } else if (t < 0.24) {
      // C Ring (faint dusky inner ring)
      alpha = 0.24 * ripple;
      r = 168;
      g = 152;
      b = 132;
    } else if (t < 0.58) {
      // B Ring (bright dense icy main ring)
      alpha = 0.92 * ripple;
      r = 238;
      g = 220;
      b = 180;
    } else if (t < 0.65) {
      // Cassini Division (dark gap)
      alpha = 0.06;
    } else if (t < 0.94) {
      // A Ring with Encke gap near 0.86
      if (t > 0.85 && t < 0.868) {
        alpha = 0.08;
      } else {
        alpha = 0.68 * ripple;
        r = 218;
        g = 202;
        b = 172;
      }
    } else if (t > 0.965 && t < 0.985) {
      // F Ring
      alpha = 0.35;
    }

    for (let y = 0; y < height; y++) {
      const idx = (y * width + x) * 4;
      data[idx] = clampByte(r);
      data[idx + 1] = clampByte(g);
      data[idx + 2] = clampByte(b);
      data[idx + 3] = clampByte(alpha * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}
