import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import {
  CELESTIAL_BODIES,
  type Language,
  type SimulationMode,
} from "../data/astronomyData";
import {
  createPlanetTextureSet,
  createSaturnRingTexture,
} from "../three/planetTextures";
import { Maximize2, Eye, Focus, Compass, Radio, Navigation } from "lucide-react";

interface SolarSystem3DProps {
  mode: "solar_system" | "milky_way" | "black_hole";
  language: Language;
  isPlaying: boolean;
  timeScale: number;
  showOrbits: boolean;
  showLabels: boolean;
  showGrid: boolean;
  selectedBodyId: string;
  onSelectBody: (id: string) => void;
  onSwitchMode: (mode: SimulationMode) => void;
  blackHoleMassSolar: number;
  captureRef: React.MutableRefObject<(() => string | null) | null>;
}

interface PlanetRuntime {
  id: string;
  group: THREE.Group;
  spinMesh: THREE.Mesh;
  cloudMesh?: THREE.Mesh;
  orbitMesh?: THREE.LineLoop;
  orbitRadius: number;
  eccentricity: number;
  inclinationRad: number;
  visualRadius: number;
  orbitalPeriodDays: number;
  phaseOffset: number;
  currentAngle: number;
}

type RadioChannel = "off" | "ambient" | "solar_wind" | "pulsar";

// Pre-allocated math helpers outside render loop (zero GC)
const _vec3 = new THREE.Vector3();
const _targetWorld = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _camOffset = new THREE.Vector3();
const _tangentDir = new THREE.Vector3();
const _awayFromSun = new THREE.Vector3();
const _upVec = new THREE.Vector3(0, 1, 0);
const _dummyObj = new THREE.Object3D();
const _color = new THREE.Color();

const ORBIT_RADII_3D: Record<string, number> = {
  sun: 0,
  mercury: 14,
  venus: 21,
  earth: 29,
  mars: 38,
  jupiter: 56,
  saturn: 74,
  uranus: 92,
  neptune: 108,
};

const PLANET_RADII_3D: Record<string, number> = {
  sun: 6.8,
  mercury: 1.05,
  venus: 1.7,
  earth: 1.85,
  mars: 1.35,
  jupiter: 4.1,
  saturn: 3.45,
  uranus: 2.4,
  neptune: 2.3,
};

const ORBIT_INCLINATIONS_DEG: Record<string, number> = {
  mercury: 7.0,
  venus: 3.39,
  earth: 0.0,
  mars: 1.85,
  jupiter: 1.3,
  saturn: 2.48,
  uranus: 0.77,
  neptune: 1.77,
};

const TOUR_ORDER = [
  "sun",
  "mercury",
  "venus",
  "earth",
  "mars",
  "jupiter",
  "saturn",
  "uranus",
  "neptune",
];

function createSoftStarSprite(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(255, 255, 255, 1)");
  grad.addColorStop(0.22, "rgba(255, 255, 255, 0.8)");
  grad.addColorStop(0.55, "rgba(200, 225, 255, 0.22)");
  grad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createAtmosphereShader(colorHex: string, intensity: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      glowColor: { value: new THREE.Color(colorHex) },
      intensity: { value: intensity },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewPosition;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPosition = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 glowColor;
      uniform float intensity;
      varying vec3 vNormal;
      varying vec3 vViewPosition;
      void main() {
        vec3 viewDir = normalize(vViewPosition);
        float rim = clamp(1.0 - max(0.0, dot(viewDir, vNormal)), 0.0, 1.0);
        float alpha = pow(rim, 3.2) * intensity;
        gl_FragColor = vec4(glowColor, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    depthWrite: false,
  });
}

function createSolarSurfaceShader(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vObjPos;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vObjPos = normalize(position);
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vObjPos;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
              mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
              mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }

      float fbm(vec3 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 5; i++) {
          v += a * noise(p);
          p = p * 2.05 + vec3(1.7, 9.2, 4.3);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 p = vObjPos * 4.8;
        float q = fbm(p + vec3(uTime * 0.06, -uTime * 0.04, uTime * 0.05));
        float gran = fbm(p * 2.3 + vec3(q * 2.0) - vec3(uTime * 0.08));
        float flare = smoothstep(0.55, 0.92, gran);

        vec3 darkSpot = vec3(0.75, 0.22, 0.02);
        vec3 midPlasma = vec3(1.0, 0.58, 0.08);
        vec3 hotCore = vec3(1.0, 0.96, 0.78);

        vec3 col = mix(darkSpot, midPlasma, smoothstep(0.2, 0.65, gran));
        col = mix(col, hotCore, flare);

        float ndotv = max(0.0, dot(vNormal, vViewDir));
        float limb = pow(ndotv, 0.35);
        col *= (0.72 + 0.48 * limb);
        col += vec3(1.0, 0.45, 0.08) * pow(1.0 - ndotv, 2.5) * 0.65;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function createAccretionDiskShader(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vPos;
      void main() {
        vPos = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vPos;

      float hash2(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x),
          mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        float r = length(vPos);
        if (r < 5.6 || r > 26.0) discard;
        float angle = atan(vPos.y, vPos.x);
        float normR = (r - 5.6) / (26.0 - 5.6);

        // Relativistic Keplerian shear rotation
        float spin = angle + uTime * (1.8 / pow(normR + 0.25, 1.2));
        float swirl = noise2(vec2(normR * 12.0, spin * 3.0)) * 0.6 +
                      noise2(vec2(normR * 26.0, spin * 6.0)) * 0.4;

        float rings = 0.6 + 0.4 * sin(normR * 42.0 + swirl * 3.5);
        float doppler = 0.72 + 0.28 * cos(angle + 0.6);

        vec3 innerHot = vec3(0.75, 0.92, 1.0);
        vec3 midAmber = vec3(1.0, 0.62, 0.14);
        vec3 outerRed = vec3(0.72, 0.18, 0.05);

        vec3 col = mix(innerHot, midAmber, smoothstep(0.0, 0.35, normR));
        col = mix(col, outerRed, smoothstep(0.35, 1.0, normR));
        col *= (0.55 + 0.95 * swirl * rings) * doppler;

        float edgeFade = smoothstep(0.0, 0.08, normR) * (1.0 - smoothstep(0.65, 1.0, normR));
        gl_FragColor = vec4(col * 1.4, edgeFade * 0.94);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}

export const SolarSystem3D: React.FC<SolarSystem3DProps> = ({
  mode,
  language,
  isPlaying,
  timeScale,
  showOrbits,
  showLabels,
  showGrid,
  selectedBodyId,
  onSelectBody,
  onSwitchMode,
  blackHoleMassSolar,
  captureRef,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [cameraMode, setCameraMode] = useState<"focus" | "overview" | "tour" | "cockpit">("focus");
  const [radioChannel, setRadioChannel] = useState<RadioChannel>("off");
  const [hudLabels, setHudLabels] = useState<
    Array<{ id: string; name: string; x: number; y: number; visible: boolean }>
  >([]);

  const audioCtxRef = useRef<AudioContext | null>(null);

  const propsRef = useRef({
    mode,
    language,
    isPlaying,
    timeScale,
    showOrbits,
    showLabels,
    showGrid,
    selectedBodyId,
    cameraMode,
    blackHoleMassSolar,
    onSelectBody,
    onSwitchMode,
  });

  useEffect(() => {
    propsRef.current = {
      mode,
      language,
      isPlaying,
      timeScale,
      showOrbits,
      showLabels,
      showGrid,
      selectedBodyId,
      cameraMode,
      blackHoleMassSolar,
      onSelectBody,
      onSwitchMode,
    };
  }, [
    mode,
    language,
    isPlaying,
    timeScale,
    showOrbits,
    showLabels,
    showGrid,
    selectedBodyId,
    cameraMode,
    blackHoleMassSolar,
    onSelectBody,
    onSwitchMode,
  ]);

  const transitionActiveRef = useRef(true);
  const prevModeRef = useRef(mode);

  // Trigger camera transition when body or mode changes
  useEffect(() => {
    transitionActiveRef.current = true;
    if (prevModeRef.current !== mode) {
      prevModeRef.current = mode;
      setHudLabels([]);
    }
  }, [selectedBodyId, mode, cameraMode]);

  // Cinematic 3D Tour Autopilot (cycles planets every 7 seconds)
  useEffect(() => {
    if (mode !== "solar_system" || cameraMode !== "tour") return;
    const interval = window.setInterval(() => {
      const idx = TOUR_ORDER.indexOf(propsRef.current.selectedBodyId);
      const nextId = TOUR_ORDER[(idx + 1) % TOUR_ORDER.length];
      propsRef.current.onSelectBody(nextId);
    }, 7000);
    return () => clearInterval(interval);
  }, [mode, cameraMode]);

  // Procedural Multi-Channel Kosmik Radio (Web Audio API)
  useEffect(() => {
    if (radioChannel === "off") {
      if (audioCtxRef.current) {
        void audioCtxRef.current.close();
        audioCtxRef.current = null;
      }
      return;
    }

    let pulsarTimer = 0;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;

      const master = ctx.createGain();
      master.gain.value = 0.085;
      master.connect(ctx.destination);

      if (radioChannel === "ambient") {
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 320;
        filter.connect(master);

        const freqs = [55, 82.41, 110, 164.81];
        freqs.forEach((f, idx) => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = idx % 2 === 0 ? "sine" : "triangle";
          osc.frequency.value = f;
          g.gain.value = 0.25 / (idx + 1);
          osc.connect(g);
          g.connect(filter);
          osc.start();
        });
      } else if (radioChannel === "solar_wind") {
        const bufferSize = ctx.sampleRate * 2;
        const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const output = noiseBuffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          output[i] = Math.random() * 2 - 1;
        }
        const noise = ctx.createBufferSource();
        noise.buffer = noiseBuffer;
        noise.loop = true;

        const bandpass = ctx.createBiquadFilter();
        bandpass.type = "bandpass";
        bandpass.frequency.value = 240;
        bandpass.Q.value = 2.6;

        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.frequency.value = 0.16;
        lfoGain.gain.value = 115;
        lfo.connect(lfoGain);
        lfoGain.connect(bandpass.frequency);

        const windGain = ctx.createGain();
        windGain.gain.value = 0.65;
        noise.connect(bandpass);
        bandpass.connect(windGain);
        windGain.connect(master);

        noise.start();
        lfo.start();
      } else if (radioChannel === "pulsar") {
        const drone = ctx.createOscillator();
        const droneGain = ctx.createGain();
        drone.type = "sine";
        drone.frequency.value = 46;
        droneGain.gain.value = 0.18;
        drone.connect(droneGain);
        droneGain.connect(master);
        drone.start();

        const triggerPulse = () => {
          const nowT = ctx.currentTime;
          const ping = ctx.createOscillator();
          const pingGain = ctx.createGain();
          ping.type = "sine";
          ping.frequency.setValueAtTime(740, nowT);
          ping.frequency.exponentialRampToValueAtTime(210, nowT + 0.14);
          pingGain.gain.setValueAtTime(0.001, nowT);
          pingGain.gain.linearRampToValueAtTime(0.32, nowT + 0.015);
          pingGain.gain.exponentialRampToValueAtTime(0.001, nowT + 0.24);
          ping.connect(pingGain);
          pingGain.connect(master);
          ping.start(nowT);
          ping.stop(nowT + 0.26);
        };

        triggerPulse();
        pulsarTimer = window.setInterval(triggerPulse, 1300);
      }

      return () => {
        if (pulsarTimer) clearInterval(pulsarTimer);
        void ctx.close();
        audioCtxRef.current = null;
      };
    } catch {
      setRadioChannel("off");
    }
  }, [radioChannel]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement("canvas").getContext("webgl2");
        if (!probe) return true;
        const ext = probe.getExtension("WEBGL_debug_renderer_info");
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension("WEBGL_lose_context")?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(320, container.clientHeight);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: "high-performance",
      preserveDrawingBuffer: true,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.16;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener("webglcontextlost", handleContextLost);
    renderer.domElement.addEventListener("webglcontextrestored", handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#03050A");

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.2, 2600);
    camera.position.set(0, 56, 126);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 4;
    controls.maxDistance = 420;
    controls.target.set(0, 0, 0);

    controls.addEventListener("start", () => {
      transitionActiveRef.current = false;
      if (propsRef.current.cameraMode === "cockpit") {
        setCameraMode("focus");
      }
    });

    // Post-processing Bloom on hardware GPUs (skip multi-pass on software WebGL)
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl) {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.52,
        0.45,
        0.74
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    }

    captureRef.current = () => {
      try {
        if (composer) composer.render();
        else renderer.render(scene, camera);
        return renderer.domElement.toDataURL("image/png");
      } catch {
        return null;
      }
    };

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const highResTex = !isSoftwareGl;

    const disposableTextures: THREE.Texture[] = [];
    const disposableGeometries: THREE.BufferGeometry[] = [];
    const disposableMaterials: THREE.Material[] = [];

    const starSprite = createSoftStarSprite();
    disposableTextures.push(starSprite);

    // =========================================================================
    // SHARED DEEP-SPACE STARFIELD & LIGHTING
    // =========================================================================
    const sunLight = new THREE.PointLight(0xfff4dc, 3.6, 0, 0.0);
    sunLight.position.set(0, 0, 0);
    scene.add(sunLight);

    const hemiLight = new THREE.HemisphereLight(0x38bdf8, 0x0f172a, 0.34);
    scene.add(hemiLight);

    const starCount = 3600;
    const starPos = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const spectralPalette = [
      new THREE.Color("#BAE6FD"),
      new THREE.Color("#F8FAFC"),
      new THREE.Color("#FEF3C7"),
      new THREE.Color("#FDBA74"),
    ];
    for (let i = 0; i < starCount; i++) {
      const r = 460 + Math.random() * 720;
      const theta = Math.random() * Math.PI * 2;
      const u = (Math.random() - 0.5) * 2;
      const phi = Math.acos(Math.sign(u) * Math.pow(Math.abs(u), 1.35));
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const c = spectralPalette[Math.floor(Math.random() * spectralPalette.length)];
      const brightness = 0.55 + Math.random() * 0.45;
      starColors[i * 3] = c.r * brightness;
      starColors[i * 3 + 1] = c.g * brightness;
      starColors[i * 3 + 2] = c.b * brightness;
    }
    const bgStarGeo = new THREE.BufferGeometry();
    bgStarGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    bgStarGeo.setAttribute("color", new THREE.BufferAttribute(starColors, 3));
    const bgStarMat = new THREE.PointsMaterial({
      size: 2.2,
      map: starSprite,
      alphaTest: 0.05,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const bgStarField = new THREE.Points(bgStarGeo, bgStarMat);
    scene.add(bgStarField);
    disposableGeometries.push(bgStarGeo);
    disposableMaterials.push(bgStarMat);

    // =========================================================================
    // GROUP 1: SOLAR SYSTEM 3D
    // =========================================================================
    const solarSystemGroup = new THREE.Group();
    scene.add(solarSystemGroup);

    const eclipticGrid = new THREE.PolarGridHelper(118, 16, 10, 96, 0x1e293b, 0x0f172a);
    eclipticGrid.position.y = -0.05;
    solarSystemGroup.add(eclipticGrid);

    const asteroidCount = 800;
    const astGeo = new THREE.IcosahedronGeometry(0.24, 0);
    const astMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.88,
      metalness: 0.15,
    });
    const asteroidMesh = new THREE.InstancedMesh(astGeo, astMat, asteroidCount);
    const asteroidData: Array<{
      angle: number;
      radius: number;
      y: number;
      speed: number;
      scale: THREE.Vector3;
      rot: THREE.Euler;
    }> = [];
    for (let i = 0; i < asteroidCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 43.5 + Math.random() * 6.5;
      const y = (Math.random() - 0.5) * 2.1;
      const speed = 0.045 + Math.random() * 0.025;
      const s = 0.45 + Math.random() * 1.15;
      const scale = new THREE.Vector3(
        s * (0.8 + Math.random() * 0.5),
        s * (0.7 + Math.random() * 0.4),
        s * (0.8 + Math.random() * 0.5)
      );
      const rot = new THREE.Euler(Math.random() * Math.PI, Math.random() * Math.PI, 0);
      asteroidData.push({ angle, radius, y, speed, scale, rot });

      _dummyObj.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      _dummyObj.rotation.copy(rot);
      _dummyObj.scale.copy(scale);
      _dummyObj.updateMatrix();
      asteroidMesh.setMatrixAt(i, _dummyObj.matrix);

      const shade = 0.55 + Math.random() * 0.4;
      _color.setRGB(shade * 0.88, shade * 0.82, shade * 0.76);
      asteroidMesh.setColorAt(i, _color);
    }
    asteroidMesh.computeBoundingSphere();
    asteroidMesh.frustumCulled = false;
    solarSystemGroup.add(asteroidMesh);
    disposableGeometries.push(astGeo);
    disposableMaterials.push(astMat);

    const sphereGeoHigh = new THREE.SphereGeometry(1, 72, 54);
    const sphereGeoProxy = new THREE.SphereGeometry(1.5, 16, 12);
    const moonGeo = new THREE.SphereGeometry(0.42, 32, 24);
    disposableGeometries.push(sphereGeoHigh, sphereGeoProxy, moonGeo);

    const solarShaderMat = createSolarSurfaceShader();
    disposableMaterials.push(solarShaderMat);

    const runtimes: PlanetRuntime[] = [];
    const clickProxies: THREE.Mesh[] = [];
    let earthMoonPivot: THREE.Group | null = null;
    let jupiterMoonsPivot: THREE.Group | null = null;

    const moonTexSet = createPlanetTextureSet("moon", maxAniso, false);
    disposableTextures.push(moonTexSet.map);
    if (moonTexSet.bumpMap) disposableTextures.push(moonTexSet.bumpMap);

    for (const body of CELESTIAL_BODIES) {
      const group = new THREE.Group();
      const visualRadius = PLANET_RADII_3D[body.id] ?? 1.5;
      const orbitRadius = ORBIT_RADII_3D[body.id] ?? 0;
      const inclRad = ((ORBIT_INCLINATIONS_DEG[body.id] ?? 0) * Math.PI) / 180;

      let spinMesh: THREE.Mesh;
      let cloudMesh: THREE.Mesh | undefined;

      if (body.id === "sun") {
        spinMesh = new THREE.Mesh(sphereGeoHigh, solarShaderMat);
        spinMesh.scale.setScalar(visualRadius);
        group.add(spinMesh);

        const coronaMat = createAtmosphereShader("#F59E0B", 1.05);
        const coronaMesh = new THREE.Mesh(sphereGeoHigh, coronaMat);
        coronaMesh.scale.setScalar(visualRadius * 1.18);
        group.add(coronaMesh);
        disposableMaterials.push(coronaMat);
      } else {
        const texSet = createPlanetTextureSet(body.id, maxAniso, highResTex);
        disposableTextures.push(texSet.map);
        if (texSet.bumpMap) disposableTextures.push(texSet.bumpMap);
        if (texSet.roughnessMap) disposableTextures.push(texSet.roughnessMap);
        if (texSet.cloudMap) disposableTextures.push(texSet.cloudMap);

        const mat = new THREE.MeshStandardMaterial({
          map: texSet.map,
          bumpMap: texSet.bumpMap,
          bumpScale: body.id === "mercury" ? 0.08 : 0.045,
          roughnessMap: texSet.roughnessMap,
          roughness: body.id === "earth" ? 1.0 : body.id === "venus" ? 0.72 : 0.85,
          metalness: body.id === "earth" ? 0.08 : 0.02,
          envMapIntensity: body.id === "earth" ? 0.45 : 0.2,
        });
        disposableMaterials.push(mat);

        const tiltGroup = new THREE.Group();
        tiltGroup.rotation.z = (body.axialTiltDeg * Math.PI) / 180;

        spinMesh = new THREE.Mesh(sphereGeoHigh, mat);
        spinMesh.scale.setScalar(visualRadius);
        if (body.id === "saturn" || body.id === "jupiter") {
          spinMesh.scale.set(visualRadius, visualRadius * 0.92, visualRadius);
        }
        tiltGroup.add(spinMesh);

        if (body.id === "earth" && texSet.cloudMap) {
          const cloudMat = new THREE.MeshStandardMaterial({
            map: texSet.cloudMap,
            transparent: true,
            opacity: 0.82,
            depthWrite: false,
            roughness: 0.9,
          });
          cloudMesh = new THREE.Mesh(sphereGeoHigh, cloudMat);
          cloudMesh.scale.setScalar(visualRadius * 1.016);
          tiltGroup.add(cloudMesh);

          const atmoMat = createAtmosphereShader("#38BDF8", 0.85);
          const atmoMesh = new THREE.Mesh(sphereGeoHigh, atmoMat);
          atmoMesh.scale.setScalar(visualRadius * 1.055);
          tiltGroup.add(atmoMesh);
          disposableMaterials.push(cloudMat, atmoMat);

          earthMoonPivot = new THREE.Group();
          const moonMat = new THREE.MeshStandardMaterial({
            map: moonTexSet.map,
            bumpMap: moonTexSet.bumpMap,
            bumpScale: 0.05,
            roughness: 0.92,
          });
          const moonMesh = new THREE.Mesh(moonGeo, moonMat);
          moonMesh.position.set(visualRadius * 2.3, 0.2, 0);
          earthMoonPivot.add(moonMesh);
          group.add(earthMoonPivot);
          disposableMaterials.push(moonMat);
        }

        if (body.id === "mars") {
          const atmoMat = createAtmosphereShader("#FB923C", 0.42);
          const atmoMesh = new THREE.Mesh(sphereGeoHigh, atmoMat);
          atmoMesh.scale.setScalar(visualRadius * 1.04);
          tiltGroup.add(atmoMesh);
          disposableMaterials.push(atmoMat);
        }

        if (body.id === "venus") {
          const atmoMat = createAtmosphereShader("#FDE047", 0.55);
          const atmoMesh = new THREE.Mesh(sphereGeoHigh, atmoMat);
          atmoMesh.scale.setScalar(visualRadius * 1.048);
          tiltGroup.add(atmoMesh);
          disposableMaterials.push(atmoMat);
        }

        if (body.id === "saturn") {
          const ringGeo = new THREE.RingGeometry(visualRadius * 1.32, visualRadius * 2.48, 128, 1);
          const posAttr = ringGeo.attributes.position;
          const uvAttr = ringGeo.attributes.uv;
          const innerR = visualRadius * 1.32;
          const outerR = visualRadius * 2.48;
          for (let i = 0; i < posAttr.count; i++) {
            const x = posAttr.getX(i);
            const y = posAttr.getY(i);
            const r = Math.hypot(x, y);
            const u = (r - innerR) / (outerR - innerR);
            uvAttr.setXY(i, u, 0.5);
          }
          const ringTex = createSaturnRingTexture(maxAniso);
          const ringMat = new THREE.MeshStandardMaterial({
            map: ringTex,
            transparent: true,
            side: THREE.DoubleSide,
            roughness: 0.55,
            metalness: 0.08,
            depthWrite: false,
          });
          const ringMesh = new THREE.Mesh(ringGeo, ringMat);
          ringMesh.rotation.x = Math.PI / 2;
          tiltGroup.add(ringMesh);
          disposableTextures.push(ringTex);
          disposableGeometries.push(ringGeo);
          disposableMaterials.push(ringMat);
        }

        if (body.id === "jupiter") {
          jupiterMoonsPivot = new THREE.Group();
          const galileanColors = [0xfde047, 0xe2e8f0, 0x94a3b8, 0x64748b];
          galileanColors.forEach((col, mIdx) => {
            const mMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.85 });
            const mMesh = new THREE.Mesh(moonGeo, mMat);
            mMesh.scale.setScalar(0.55 + (mIdx === 2 ? 0.25 : 0));
            const a = mIdx * 1.6;
            const d = visualRadius * (1.55 + mIdx * 0.42);
            mMesh.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
            jupiterMoonsPivot!.add(mMesh);
            disposableMaterials.push(mMat);
          });
          group.add(jupiterMoonsPivot);
        }

        group.add(tiltGroup);
      }

      const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
      const proxyMesh = new THREE.Mesh(sphereGeoProxy, proxyMat);
      proxyMesh.scale.setScalar(Math.max(2.2, visualRadius * 1.35));
      proxyMesh.userData.bodyId = body.id;
      group.add(proxyMesh);
      clickProxies.push(proxyMesh);
      disposableMaterials.push(proxyMat);

      solarSystemGroup.add(group);

      let orbitMesh: THREE.LineLoop | undefined;
      if (orbitRadius > 0) {
        const segs = 180;
        const pts: THREE.Vector3[] = [];
        const bRadius = orbitRadius * Math.sqrt(1 - Math.pow(body.eccentricity * 0.7, 2));
        for (let i = 0; i < segs; i++) {
          const ang = (i / segs) * Math.PI * 2;
          const ox = Math.cos(ang) * orbitRadius;
          const oz = Math.sin(ang) * bRadius;
          const oy = Math.sin(ang) * orbitRadius * Math.sin(inclRad);
          pts.push(new THREE.Vector3(ox, oy, oz));
        }
        const orbitGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const orbitMat = new THREE.LineBasicMaterial({
          color: 0x334155,
          transparent: true,
          opacity: 0.45,
        });
        orbitMesh = new THREE.LineLoop(orbitGeo, orbitMat);
        solarSystemGroup.add(orbitMesh);
        disposableGeometries.push(orbitGeo);
        disposableMaterials.push(orbitMat);
      }

      runtimes.push({
        id: body.id,
        group,
        spinMesh,
        cloudMesh,
        orbitMesh,
        orbitRadius,
        eccentricity: body.eccentricity,
        inclinationRad: inclRad,
        visualRadius,
        orbitalPeriodDays: body.orbitalPeriodDays,
        phaseOffset: body.id.charCodeAt(0) * 1.7,
        currentAngle: body.id.charCodeAt(0) * 1.7,
      });
    }

    // Orbiting Halley-style 3D Comet with glowing cyan ion tail
    const cometGroup = new THREE.Group();
    const cometNucleusGeo = new THREE.IcosahedronGeometry(0.58, 1);
    const cometNucleusMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.35,
      roughness: 0.7,
    });
    const cometNucleus = new THREE.Mesh(cometNucleusGeo, cometNucleusMat);
    cometGroup.add(cometNucleus);

    const cometComaMat = createAtmosphereShader("#38BDF8", 1.15);
    const cometComa = new THREE.Mesh(sphereGeoProxy, cometComaMat);
    cometComa.scale.setScalar(1.05);
    cometGroup.add(cometComa);

    const cometTailGroup = new THREE.Group();
    const tailLen = 11.5;
    const cometTailGeo = new THREE.ConeGeometry(1.35, tailLen, 24, 1, true);
    cometTailGeo.rotateX(Math.PI);
    cometTailGeo.translate(0, tailLen / 2, 0);
    const cometTailMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const cometTailMesh = new THREE.Mesh(cometTailGeo, cometTailMat);
    cometTailGroup.add(cometTailMesh);
    cometGroup.add(cometTailGroup);
    solarSystemGroup.add(cometGroup);

    const cometCx = 58;
    const cometA = 74;
    const cometB = 32;
    const cometPts: THREE.Vector3[] = [];
    for (let i = 0; i < 160; i++) {
      const ang = (i / 160) * Math.PI * 2;
      cometPts.push(
        new THREE.Vector3(
          cometCx + Math.cos(ang) * cometA,
          Math.sin(ang) * 14,
          Math.sin(ang) * cometB
        )
      );
    }
    const cometOrbitGeo = new THREE.BufferGeometry().setFromPoints(cometPts);
    const cometOrbitMat = new THREE.LineBasicMaterial({
      color: 0x0284c7,
      transparent: true,
      opacity: 0.35,
    });
    const cometOrbitMesh = new THREE.LineLoop(cometOrbitGeo, cometOrbitMat);
    solarSystemGroup.add(cometOrbitMesh);
    disposableGeometries.push(cometNucleusGeo, cometTailGeo, cometOrbitGeo);
    disposableMaterials.push(cometNucleusMat, cometComaMat, cometTailMat, cometOrbitMat);

    // =========================================================================
    // GROUP 2: SOMON YO'LI 3D (MILKY WAY GALAXY ATLAS)
    // =========================================================================
    const milkyWayGroup = new THREE.Group();
    scene.add(milkyWayGroup);

    const mwGrid = new THREE.PolarGridHelper(90, 12, 8, 64, 0x1e293b, 0x0f172a);
    mwGrid.position.y = -0.5;
    milkyWayGroup.add(mwGrid);

    const galaxyStarCount = 24000;
    const galPos = new Float32Array(galaxyStarCount * 3);
    const galCol = new Float32Array(galaxyStarCount * 3);
    const coreColor = new THREE.Color("#FEF3C7");
    const armCyan = new THREE.Color("#38BDF8");
    const armWarm = new THREE.Color("#F59E0B");
    const armPink = new THREE.Color("#F472B6");

    const arms = 4;
    const galRadius = 86;
    for (let i = 0; i < galaxyStarCount; i++) {
      const i3 = i * 3;
      const isBar = i < galaxyStarCount * 0.16;

      if (isBar) {
        // Central galactic bar + bulge
        const bx = (Math.random() - 0.5) * 26;
        const bz = (Math.random() - 0.5) * 9;
        const by = (Math.random() - 0.5) * (5.5 * Math.exp(-Math.hypot(bx, bz) / 14));
        const barAng = 0.45;
        galPos[i3] = bx * Math.cos(barAng) - bz * Math.sin(barAng);
        galPos[i3 + 1] = by;
        galPos[i3 + 2] = bx * Math.sin(barAng) + bz * Math.cos(barAng);
        galCol[i3] = coreColor.r;
        galCol[i3 + 1] = coreColor.g * 0.92;
        galCol[i3 + 2] = coreColor.b * 0.72;
      } else {
        const r = Math.pow(Math.random(), 0.78) * galRadius + 4;
        const branchAngle = ((i % arms) / arms) * Math.PI * 2;
        const spinAngle = r * 0.125;
        const scatter = Math.pow(Math.random(), 2.2) * (Math.random() < 0.5 ? 1 : -1) * (1.2 + r * 0.08);
        const angle = branchAngle + spinAngle + (scatter / Math.max(8, r)) * 4.5;

        galPos[i3] = Math.cos(angle) * r + (Math.random() - 0.5) * 2.4;
        galPos[i3 + 1] = (Math.random() - 0.5) * (3.8 * Math.exp(-r / 42) + 0.7);
        galPos[i3 + 2] = Math.sin(angle) * r + (Math.random() - 0.5) * 2.4;

        const mixT = Math.min(1, r / galRadius);
        const c = _color.copy(armWarm).lerp(armCyan, mixT);
        if (Math.random() < 0.06 && r > 15) {
          c.lerp(armPink, 0.75); // H-II star forming nebula regions
        }
        galCol[i3] = c.r;
        galCol[i3 + 1] = c.g;
        galCol[i3 + 2] = c.b;
      }
    }

    const galGeo = new THREE.BufferGeometry();
    galGeo.setAttribute("position", new THREE.BufferAttribute(galPos, 3));
    galGeo.setAttribute("color", new THREE.BufferAttribute(galCol, 3));
    const galMat = new THREE.PointsMaterial({
      size: 1.5,
      map: starSprite,
      alphaTest: 0.02,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const galaxyPoints = new THREE.Points(galGeo, galMat);
    milkyWayGroup.add(galaxyPoints);
    disposableGeometries.push(galGeo);
    disposableMaterials.push(galMat);

    const milkyWayProxies: THREE.Mesh[] = [];

    // Sagittarius A* luminous core beacon + click proxy
    const sgrGeo = new THREE.SphereGeometry(2.2, 32, 24);
    const sgrMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const sgrMesh = new THREE.Mesh(sgrGeo, sgrMat);
    milkyWayGroup.add(sgrMesh);

    const sgrHitMat = new THREE.MeshBasicMaterial({ visible: false });
    const sgrHitProxy = new THREE.Mesh(sphereGeoProxy, sgrHitMat);
    sgrHitProxy.scale.setScalar(3.4);
    sgrHitProxy.userData.mwTarget = "black_hole";
    milkyWayGroup.add(sgrHitProxy);
    milkyWayProxies.push(sgrHitProxy);

    // Solar System location beacon in Orion Spur (~26,000 ly -> radius 44)
    const solarBeaconPos = new THREE.Vector3(34, 0.5, 28);
    const beaconRingGeo = new THREE.RingGeometry(2.2, 2.7, 48);
    const beaconRingMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      side: THREE.DoubleSide,
    });
    const beaconRing = new THREE.Mesh(beaconRingGeo, beaconRingMat);
    beaconRing.position.copy(solarBeaconPos);
    beaconRing.rotation.x = Math.PI / 2;
    milkyWayGroup.add(beaconRing);

    const beaconCoreMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const beaconCore = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 12), beaconCoreMat);
    beaconCore.position.copy(solarBeaconPos);
    milkyWayGroup.add(beaconCore);

    const beaconHitProxy = new THREE.Mesh(sphereGeoProxy, sgrHitMat);
    beaconHitProxy.position.copy(solarBeaconPos);
    beaconHitProxy.scale.setScalar(3.0);
    beaconHitProxy.userData.mwTarget = "solar_system";
    milkyWayGroup.add(beaconHitProxy);
    milkyWayProxies.push(beaconHitProxy);

    disposableGeometries.push(sgrGeo, beaconRingGeo, beaconCore.geometry);
    disposableMaterials.push(sgrMat, sgrHitMat, beaconRingMat, beaconCoreMat);

    // =========================================================================
    // GROUP 3: QORA TUYNUK 3D (RELATIVISTIC BLACK HOLE)
    // =========================================================================
    const blackHoleGroup = new THREE.Group();
    scene.add(blackHoleGroup);

    const ehGeo = new THREE.SphereGeometry(5.6, 64, 48);
    const ehMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    const ehMesh = new THREE.Mesh(ehGeo, ehMat);
    blackHoleGroup.add(ehMesh);

    // Photon sphere / Gravitational lens outer ring
    const lensMat = createAtmosphereShader("#F59E0B", 1.35);
    const lensSphere = new THREE.Mesh(ehGeo, lensMat);
    lensSphere.scale.setScalar(1.06);
    blackHoleGroup.add(lensSphere);

    const diskGeo = new THREE.RingGeometry(5.6, 26, 128, 8);
    const diskMat = createAccretionDiskShader();
    const diskMesh = new THREE.Mesh(diskGeo, diskMat);
    diskMesh.rotation.x = Math.PI / 2 - 0.14;
    blackHoleGroup.add(diskMesh);

    // Vertical gravitational-lensed upper/lower halo arc
    const haloGeo = new THREE.TorusGeometry(6.8, 0.38, 24, 120);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    blackHoleGroup.add(haloMesh);

    // Relativistic polar plasma jets
    const jetGeo = new THREE.ConeGeometry(2.4, 34, 32, 1, true);
    const jetMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const topJet = new THREE.Mesh(jetGeo, jetMat);
    topJet.position.y = 21;
    topJet.rotation.x = Math.PI;
    const botJet = new THREE.Mesh(jetGeo, jetMat);
    botJet.position.y = -21;
    blackHoleGroup.add(topJet, botJet);

    disposableGeometries.push(ehGeo, diskGeo, haloGeo, jetGeo);
    disposableMaterials.push(ehMat, lensMat, diskMat, haloMat, jetMat);

    // =========================================================================
    // RAYCASTING & RESIZE
    // =========================================================================
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 5) {
        return;
      }
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      if (propsRef.current.mode === "solar_system") {
        const hits = raycaster.intersectObjects(clickProxies, false);
        if (hits.length > 0) {
          const hitId = hits[0].object.userData.bodyId as string;
          if (hitId) {
            setCameraMode("focus");
            propsRef.current.onSelectBody(hitId);
          }
        }
      } else if (propsRef.current.mode === "milky_way") {
        const hits = raycaster.intersectObjects(milkyWayProxies, false);
        if (hits.length > 0) {
          const mwTarget = hits[0].object.userData.mwTarget as SimulationMode | undefined;
          if (mwTarget) {
            propsRef.current.onSwitchMode(mwTarget);
          }
        }
      }
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(320, container.clientWidth);
      const h = Math.max(320, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (composer) composer.setSize(w, h);
      if (bloomPass) bloomPass.resolution.set(w, h);
    });
    resizeObserver.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let simTime = 0;
    let lastNow = performance.now();
    let frameId = 0;
    let labelTick = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;

      const p = propsRef.current;
      if (p.isPlaying) {
        simTime += dt * p.timeScale;
      }

      // Toggle active 3D world visibility
      solarSystemGroup.visible = p.mode === "solar_system";
      milkyWayGroup.visible = p.mode === "milky_way";
      blackHoleGroup.visible = p.mode === "black_hole";

      if (p.mode === "solar_system") {
        solarShaderMat.uniforms.uTime.value = now * 0.001;
        eclipticGrid.visible = p.showGrid;

        for (const rt of runtimes) {
          if (rt.orbitRadius > 0) {
            const angularSpeed = (2 * Math.PI) / Math.max(12, Math.sqrt(rt.orbitalPeriodDays) * 1.45);
            const angle = simTime * angularSpeed + rt.phaseOffset;
            rt.currentAngle = angle;
            const bRad = rt.orbitRadius * Math.sqrt(1 - Math.pow(rt.eccentricity * 0.7, 2));
            rt.group.position.set(
              Math.cos(angle) * rt.orbitRadius,
              Math.sin(angle) * rt.orbitRadius * Math.sin(rt.inclinationRad),
              Math.sin(angle) * bRad
            );
          }

          const spinDir = rt.id === "venus" ? -1 : 1;
          rt.spinMesh.rotation.y += dt * 0.28 * spinDir;
          if (rt.cloudMesh) {
            rt.cloudMesh.rotation.y += dt * 0.34;
          }

          if (rt.orbitMesh) {
            rt.orbitMesh.visible = p.showOrbits;
            const mat = rt.orbitMesh.material as THREE.LineBasicMaterial;
            const isSel = rt.id === p.selectedBodyId;
            mat.color.setHex(isSel ? 0x06b6d4 : 0x334155);
            mat.opacity = isSel ? 0.92 : 0.38;
          }
        }

        // Halley-style Comet orbital motion & radial ion tail away from the Sun
        const cometAng = simTime * 0.24 + 0.85;
        cometGroup.position.set(
          cometCx + Math.cos(cometAng) * cometA,
          Math.sin(cometAng) * 14,
          Math.sin(cometAng) * cometB
        );
        _awayFromSun.copy(cometGroup.position).normalize();
        cometTailGroup.quaternion.setFromUnitVectors(_upVec, _awayFromSun);
        const sunDist = Math.max(8, cometGroup.position.length());
        const tailStretch = THREE.MathUtils.clamp(38 / sunDist, 0.55, 1.9);
        cometTailGroup.scale.set(1, tailStretch, 1);
        cometOrbitMesh.visible = p.showOrbits;

        if (earthMoonPivot && p.isPlaying) {
          earthMoonPivot.rotation.y += dt * 1.1 * p.timeScale;
        }
        if (jupiterMoonsPivot && p.isPlaying) {
          jupiterMoonsPivot.rotation.y += dt * 0.65 * p.timeScale;
        }

        if (p.isPlaying) {
          for (let i = 0; i < asteroidCount; i++) {
            const a = asteroidData[i];
            a.angle += dt * a.speed * p.timeScale;
            _dummyObj.position.set(
              Math.cos(a.angle) * a.radius,
              a.y,
              Math.sin(a.angle) * a.radius
            );
            _dummyObj.rotation.copy(a.rot);
            _dummyObj.scale.copy(a.scale);
            _dummyObj.updateMatrix();
            asteroidMesh.setMatrixAt(i, _dummyObj.matrix);
          }
          asteroidMesh.instanceMatrix.needsUpdate = true;
        }

        // Camera orchestration for Solar System
        const activeRt = runtimes.find((r) => r.id === p.selectedBodyId) || runtimes[0];
        if (p.cameraMode === "overview") {
          if (transitionActiveRef.current) {
            _targetWorld.set(0, 0, 0);
            _desiredCamPos.set(0, 62, 132);
            controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetWorld.x, 4.5, dt);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetWorld.y, 4.5, dt);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetWorld.z, 4.5, dt);
            camera.position.x = THREE.MathUtils.damp(camera.position.x, _desiredCamPos.x, 3.8, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, _desiredCamPos.y, 3.8, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, _desiredCamPos.z, 3.8, dt);
            if (camera.position.distanceTo(_desiredCamPos) < 0.8) {
              transitionActiveRef.current = false;
            }
          }
        } else if (p.cameraMode === "cockpit" && activeRt) {
          if (activeRt.orbitRadius === 0) {
            // Corona flyby around the Sun looking tangentially across the inner planets
            const flyAng = now * 0.00028;
            _desiredCamPos.set(Math.cos(flyAng) * 16, 4.2, Math.sin(flyAng) * 16);
            _targetWorld.set(
              Math.cos(flyAng + 1.1) * 18,
              0.5,
              Math.sin(flyAng + 1.1) * 18
            );
          } else {
            // Spacecraft flyby trailing just behind & above the planet looking forward along its orbital path
            const ang = activeRt.currentAngle;
            _tangentDir
              .set(
                -Math.sin(ang) * activeRt.orbitRadius,
                Math.cos(ang) * activeRt.orbitRadius * Math.sin(activeRt.inclinationRad),
                Math.cos(ang) * activeRt.orbitRadius
              )
              .normalize();
            const chaseDist = activeRt.visualRadius * 2.5 + 2.2;
            const elev = activeRt.visualRadius * 0.95 + 0.9;
            _desiredCamPos
              .copy(activeRt.group.position)
              .addScaledVector(_tangentDir, -chaseDist);
            _desiredCamPos.y += elev;
            _targetWorld
              .copy(activeRt.group.position)
              .addScaledVector(_tangentDir, activeRt.visualRadius * 4.5 + 8);
          }

          controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetWorld.x, 6.0, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetWorld.y, 6.0, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetWorld.z, 6.0, dt);
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _desiredCamPos.x, 5.2, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _desiredCamPos.y, 5.2, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _desiredCamPos.z, 5.2, dt);
        } else if (activeRt) {
          _targetWorld.copy(activeRt.group.position);
          const prevX = controls.target.x;
          const prevY = controls.target.y;
          const prevZ = controls.target.z;

          controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetWorld.x, 5.5, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetWorld.y, 5.5, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetWorld.z, 5.5, dt);

          if (transitionActiveRef.current || p.cameraMode === "tour") {
            const idealDist = activeRt.id === "sun" ? 26 : activeRt.visualRadius * 4.5 + 3.6;
            const orbitRot = p.cameraMode === "tour" ? now * 0.00025 : 0.72;
            _camOffset.set(
              Math.cos(orbitRot) * idealDist,
              idealDist * 0.36,
              Math.sin(orbitRot) * idealDist
            );
            _desiredCamPos.copy(_targetWorld).add(_camOffset);
            camera.position.x = THREE.MathUtils.damp(camera.position.x, _desiredCamPos.x, 3.6, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, _desiredCamPos.y, 3.6, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, _desiredCamPos.z, 3.6, dt);
            if (p.cameraMode !== "tour" && camera.position.distanceTo(_desiredCamPos) < 0.35) {
              transitionActiveRef.current = false;
            }
          } else {
            camera.position.x += controls.target.x - prevX;
            camera.position.y += controls.target.y - prevY;
            camera.position.z += controls.target.z - prevZ;
          }
        }
      } else if (p.mode === "milky_way") {
        mwGrid.visible = p.showGrid;
        if (p.isPlaying) {
          milkyWayGroup.rotation.y += dt * 0.04 * p.timeScale;
        }
        if (transitionActiveRef.current) {
          controls.target.x = THREE.MathUtils.damp(controls.target.x, 0, 4.5, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, 0, 4.5, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, 0, 4.5, dt);
          camera.position.x = THREE.MathUtils.damp(camera.position.x, 0, 3.8, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, 72, 3.8, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, 108, 3.8, dt);
          if (camera.position.distanceTo(_desiredCamPos.set(0, 72, 108)) < 1.2) {
            transitionActiveRef.current = false;
          }
        }
      } else if (p.mode === "black_hole") {
        diskMat.uniforms.uTime.value = simTime;
        const scaleFactor = 0.72 + Math.log10(Math.max(5, p.blackHoleMassSolar)) * 0.075;
        blackHoleGroup.scale.setScalar(scaleFactor);
        haloMesh.lookAt(camera.position);

        if (transitionActiveRef.current) {
          controls.target.x = THREE.MathUtils.damp(controls.target.x, 0, 4.5, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, 0, 4.5, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, 0, 4.5, dt);
          camera.position.x = THREE.MathUtils.damp(camera.position.x, 0, 3.8, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, 12, 3.8, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, 46, 3.8, dt);
          if (camera.position.distanceTo(_desiredCamPos.set(0, 12, 46)) < 0.8) {
            transitionActiveRef.current = false;
          }
        }
      }

      controls.update();
      if (composer) composer.render();
      else renderer.render(scene, camera);

      // Project semantic DOM labels every 3 frames
      labelTick++;
      if (p.showLabels && labelTick % 3 === 0) {
        const w = renderer.domElement.clientWidth;
        const h = renderer.domElement.clientHeight;
        if (p.mode === "solar_system") {
          setHudLabels(
            runtimes.map((rt) => {
              const meta = CELESTIAL_BODIES.find((b) => b.id === rt.id);
              _vec3.copy(rt.group.position);
              _vec3.y += rt.visualRadius + 1.1;
              _vec3.project(camera);
              return {
                id: rt.id,
                name: meta ? meta.name[p.language] : rt.id,
                x: ((_vec3.x + 1) / 2) * w,
                y: ((-_vec3.y + 1) / 2) * h,
                visible: _vec3.z > -1 && _vec3.z < 1,
              };
            })
          );
        } else if (p.mode === "milky_way") {
          const corePos = _vec3.set(0, 4, 0).project(camera);
          const coreLbl = {
            id: "sgr-a",
            name: p.language === "uz" ? "Sagittarius A* (Markaz)" : "Sagittarius A* (Core)",
            x: ((corePos.x + 1) / 2) * w,
            y: ((-corePos.y + 1) / 2) * h,
            visible: corePos.z > -1 && corePos.z < 1,
          };
          const solWorld = beaconCore.getWorldPosition(_targetWorld);
          solWorld.y += 3.5;
          solWorld.project(camera);
          const solLbl = {
            id: "solar-beacon",
            name:
              p.language === "uz"
                ? "Quyosh tizimi · 26,000 y.y."
                : "Solar System · 26,000 ly",
            x: ((solWorld.x + 1) / 2) * w,
            y: ((-solWorld.y + 1) / 2) * h,
            visible: solWorld.z > -1 && solWorld.z < 1,
          };
          setHudLabels([coreLbl, solLbl]);
        } else {
          setHudLabels([]);
        }
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      captureRef.current = null;
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("webglcontextlost", handleContextLost);
      renderer.domElement.removeEventListener("webglcontextrestored", handleContextRestored);
      controls.dispose();
      composer?.dispose();
      disposableGeometries.forEach((g) => g.dispose());
      disposableMaterials.forEach((m) => m.dispose());
      disposableTextures.forEach((t) => t.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [captureRef]);

  return (
    <div className="relative w-full h-full min-h-[380px] overflow-hidden bg-[#03050A] rounded-lg border border-slate-800/90">
      <div ref={mountRef} className="w-full h-full" />

      {/* Projected Semantic DOM Labels */}
      {showLabels && !contextLost && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
          {hudLabels.map(
            (lbl) =>
              lbl.visible && (
                <button
                  key={lbl.id}
                  type="button"
                  onClick={() => {
                    if (mode === "solar_system") {
                      setCameraMode("focus");
                      onSelectBody(lbl.id);
                    } else if (mode === "milky_way") {
                      if (lbl.id === "solar-beacon") {
                        onSwitchMode("solar_system");
                      } else if (lbl.id === "sgr-a") {
                        onSwitchMode("black_hole");
                      }
                    }
                  }}
                  style={{
                    transform: `translate3d(${lbl.x}px, ${lbl.y}px, 0) translate(-50%, -100%)`,
                  }}
                  className={`pointer-events-auto absolute top-0 left-0 px-2 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                    mode === "solar_system" && selectedBodyId === lbl.id
                      ? "bg-cyan-500/20 text-cyan-200 border border-cyan-400/50"
                      : "bg-[#07090E]/82 text-slate-200 hover:text-white border border-slate-800"
                  }`}
                >
                  {lbl.name}
                </button>
              )
          )}
        </div>
      )}

      {/* Top-Left Quality & Multi-Channel Kosmik Radio */}
      <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between gap-2 flex-wrap pointer-events-none">
        <div className="pointer-events-auto px-2.5 py-1 rounded bg-[#0F141F]/92 border border-slate-800 text-[11px] font-mono text-cyan-300">
          {mode === "solar_system"
            ? "3D 16K · PBR HDR"
            : mode === "milky_way"
            ? language === "uz"
              ? "Somon Yo'li · 24,000 yulduz"
              : "Milky Way · 24,000 stars"
            : language === "uz"
            ? "Relativistik Qora Tuynuk"
            : "Relativistic Black Hole"}
        </div>

        <div className="pointer-events-auto flex items-center gap-1 p-1 rounded-md bg-[#0F141F]/92 border border-slate-800">
          <span className="inline-flex items-center gap-1 px-1.5 text-[11px] text-slate-400">
            <Radio className={`w-3.5 h-3.5 ${radioChannel !== "off" ? "text-cyan-400" : "text-slate-500"}`} />
            <span className="hidden sm:inline">{language === "uz" ? "Radio:" : "Radio:"}</span>
          </span>
          {(
            [
              { id: "off", uz: "O'chiq", en: "Off" },
              { id: "ambient", uz: "Somon Yo'li", en: "Galaxy" },
              { id: "solar_wind", uz: "Quyosh Shamoli", en: "Solar Wind" },
              { id: "pulsar", uz: "Pulsar", en: "Pulsar" },
            ] as const
          ).map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => setRadioChannel(ch.id)}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                radioChannel === ch.id
                  ? ch.id === "off"
                    ? "bg-slate-800 text-slate-200"
                    : "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {ch[language]}
            </button>
          ))}
        </div>
      </div>

      {/* Bottom-Right Camera Controls */}
      {mode === "solar_system" && (
        <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1 bg-[#0F141F]/92 border border-slate-800 rounded-md p-1 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setCameraMode("focus");
              transitionActiveRef.current = true;
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              cameraMode === "focus"
                ? "bg-slate-800 text-cyan-300"
                : "text-slate-300 hover:text-white hover:bg-slate-800/60"
            }`}
          >
            <Focus className="w-3.5 h-3.5" />
            <span>{language === "uz" ? "Kuzatish" : "Track"}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setCameraMode("cockpit");
              transitionActiveRef.current = true;
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              cameraMode === "cockpit"
                ? "bg-slate-800 text-emerald-300"
                : "text-slate-300 hover:text-white hover:bg-slate-800/60"
            }`}
          >
            <Navigation className="w-3.5 h-3.5" />
            <span>{language === "uz" ? "Bort POV" : "Flyby POV"}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setCameraMode("tour");
              transitionActiveRef.current = true;
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              cameraMode === "tour"
                ? "bg-slate-800 text-amber-300"
                : "text-slate-300 hover:text-white hover:bg-slate-800/60"
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>{language === "uz" ? "3D Sayohat" : "3D Tour"}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setCameraMode("overview");
              transitionActiveRef.current = true;
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              cameraMode === "overview"
                ? "bg-slate-800 text-cyan-300"
                : "text-slate-300 hover:text-white hover:bg-slate-800/60"
            }`}
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>{language === "uz" ? "To'liq tizim" : "Overview"}</span>
          </button>
        </div>
      )}

      {/* Controls Hint */}
      <div className="pointer-events-none hidden sm:flex items-center gap-1.5 absolute bottom-3 left-3 z-20 px-2.5 py-1 rounded bg-[#0F141F]/90 border border-slate-800 text-[11px] text-slate-400">
        <Eye className="w-3.5 h-3.5 text-cyan-400" />
        <span>
          {language === "uz"
            ? "Aylantirish: suring · Yaqinlashtirish: g'ildirak · Tanlash: bosing"
            : "Orbit: drag · Zoom: scroll · Inspect: click"}
        </span>
      </div>

      {contextLost && (
        <div className="absolute inset-0 z-30 bg-[#07090E] flex items-center justify-center p-6 text-center">
          <div className="space-y-2 max-w-sm">
            <p className="text-sm font-semibold text-slate-100">
              {language === "uz"
                ? "3D grafik konteksti vaqtincha to'xtatildi"
                : "3D WebGL context interrupted"}
            </p>
            <p className="text-xs text-slate-400">
              {language === "uz"
                ? "Sahifani yangilang yoki boshqa laboratoriya rejimiga o'ting."
                : "Please reload or switch to another physics simulator."}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
