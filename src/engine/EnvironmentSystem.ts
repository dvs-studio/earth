import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import {
  CubeCrossAssignment,
  CubeCrossGridSettings,
  CubeMapFace,
  EnvironmentCloudLayer,
  EnvironmentSettings,
} from './types';

export const DEFAULT_CUBE_CROSS_GRID: CubeCrossGridSettings = {
  offsetX: 0,
  offsetY: 0,
  cellWidth: 0.25,
  cellHeight: 1 / 3,
};

export const DEFAULT_CUBE_CROSS_ASSIGNMENTS: CubeCrossAssignment[] = [
  { cellIndex: 4, face: 'nx', rotationDeg: 0 },
  { cellIndex: 5, face: 'pz', rotationDeg: 0 },
  { cellIndex: 6, face: 'px', rotationDeg: 0 },
  { cellIndex: 7, face: 'nz', rotationDeg: 0 },
  { cellIndex: 1, face: 'py', rotationDeg: 0 },
  { cellIndex: 9, face: 'ny', rotationDeg: 0 },
];

export const DEFAULT_CLOUD_LAYERS: EnvironmentCloudLayer[] = [
  { id: 'cloud-low', name: 'Low Cumulus', type: 'cumulus', enabled: true, coverage: 0.48, opacity: 0.62, scale: 5.2, softness: 0.26, altitude: 138, speed: 0.012, windDirectionDeg: 28 },
  { id: 'cloud-mid', name: 'Mid Stratus', type: 'stratus', enabled: true, coverage: 0.42, opacity: 0.30, scale: 3.8, softness: 0.42, altitude: 176, speed: 0.007, windDirectionDeg: 42 },
  { id: 'cloud-high', name: 'High Cirrus', type: 'cirrus', enabled: false, coverage: 0.34, opacity: 0.38, scale: 10.5, softness: 0.58, altitude: 224, speed: 0.019, windDirectionDeg: 12 },
];

const FACE_ORDER: CubeMapFace[] = ['px', 'nx', 'py', 'ny', 'pz', 'nz'];
const FACE_INDEX: Record<CubeMapFace, number> = { px: 0, nx: 1, py: 2, ny: 3, pz: 4, nz: 5 };

function safeCloudLayers(layers?: EnvironmentCloudLayer[]): EnvironmentCloudLayer[] {
  return (layers?.length ? layers : DEFAULT_CLOUD_LAYERS).slice(0, 3);
}

function hashText(value: string): string {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
  }
  return (hash >>> 0).toString(16);
}

function decodeDataUrl(dataUrl: string): ArrayBuffer {
  const comma = dataUrl.indexOf(',');
  const encoded = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('The selected environment image could not be decoded.'));
    image.src = dataUrl;
  });
}

function makeFaceCanvas(
  image: HTMLImageElement,
  cellIndex: number,
  grid: CubeCrossGridSettings,
  rotationDeg: number
): HTMLCanvasElement {
  const col = cellIndex % 4;
  const row = Math.floor(cellIndex / 4);
  const sx = (grid.offsetX + col * grid.cellWidth) * image.width;
  const sy = (grid.offsetY + row * grid.cellHeight) * image.height;
  const sw = grid.cellWidth * image.width;
  const sh = grid.cellHeight * image.height;
  const size = Math.max(128, Math.min(1024, Math.floor(Math.min(sw, sh))));
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to create the cube-map face canvas.');
  ctx.translate(size / 2, size / 2);
  ctx.rotate((rotationDeg * Math.PI) / 180);
  ctx.drawImage(image, sx, sy, sw, sh, -size / 2, -size / 2, size, size);
  return canvas;
}

export class SkyEnvironmentSystem {
  private scene: THREE.Scene;
  private sunLight: THREE.DirectionalLight;
  private fallbackBackground = new THREE.Color('#1a222c');
  private proceduralSky: Sky;
  private gradientDome: THREE.Mesh;
  private spaceDome: THREE.Mesh;
  private cloudGroup = new THREE.Group();
  private cloudMeshes: THREE.Mesh[] = [];
  private cloudTextureKeys: string[] = ['', '', ''];
  private cloudTextureLoads: number[] = [0, 0, 0];
  private cloudTextures: Array<THREE.Texture | null> = [null, null, null];
  private defaultCloudTexture: THREE.DataTexture;
  private cloudUniforms: Array<{
    uTime: { value: number };
    uCoverage: { value: number };
    uOpacity: { value: number };
    uScale: { value: number };
    uSoftness: { value: number };
    uWind: { value: THREE.Vector2 };
    uSunFactor: { value: number };
    uCloudType: { value: number };
    uCloudTexture: { value: THREE.Texture };
    uUseTexture: { value: number };
  }> = [];
  private currentBackgroundTexture: THREE.Texture | null = null;
  private loadRevision = 0;
  private loadedKey = '';
  private enabled = true;
  private dayCycleSeconds = 0;

  constructor(scene: THREE.Scene, sunLight: THREE.DirectionalLight) {
    this.scene = scene;
    this.sunLight = sunLight;

    this.proceduralSky = new Sky();
    this.proceduralSky.name = 'ProceduralAtmosphericSky';
    this.proceduralSky.scale.setScalar(450000);
    this.proceduralSky.renderOrder = -1000;
    this.proceduralSky.frustumCulled = false;
    this.proceduralSky.material.depthWrite = false;
    this.scene.add(this.proceduralSky);

    const gradientMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uHorizon: { value: new THREE.Color('#e6a16c') },
        uZenith: { value: new THREE.Color('#3976ad') },
        uNadir: { value: new THREE.Color('#6d8190') },
      },
      vertexShader: `
        varying vec3 vDirection;
        void main() {
          vDirection = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uHorizon;
        uniform vec3 uZenith;
        uniform vec3 uNadir;
        varying vec3 vDirection;
        void main() {
          float h = normalize(vDirection).y;
          float upper = smoothstep(-0.08, 0.82, h);
          float lower = smoothstep(-0.34, 0.02, h);
          vec3 sky = mix(uHorizon, uZenith, upper);
          sky = mix(uNadir, sky, lower);
          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });
    this.gradientDome = new THREE.Mesh(new THREE.SphereGeometry(1600, 40, 24), gradientMaterial);
    this.gradientDome.name = 'GradientSkyDome';
    this.gradientDome.renderOrder = -999;
    this.gradientDome.frustumCulled = false;
    this.scene.add(this.gradientDome);

    const spaceMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { uStarIntensity: { value: 1.0 }, uSeed: { value: 19.7 } },
      vertexShader: `
        varying vec3 vDirection;
        void main() {
          vDirection = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uStarIntensity;
        uniform float uSeed;
        varying vec3 vDirection;
        float hash31(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yzx + 33.33 + uSeed);
          return fract((p.x + p.y) * p.z);
        }
        void main() {
          vec3 d = normalize(vDirection);
          float grid = 920.0;
          vec3 cell = floor(d * grid);
          float star = step(0.9988, hash31(cell));
          float twinkle = 0.72 + 0.28 * hash31(cell + 17.0);
          float horizon = smoothstep(-0.25, 0.18, d.y);
          vec3 deep = vec3(0.006, 0.011, 0.026);
          vec3 glow = vec3(0.025, 0.045, 0.085) * pow(max(0.0, 1.0 - abs(d.y)), 3.0);
          vec3 color = deep + glow + vec3(0.78, 0.86, 1.0) * star * twinkle * uStarIntensity;
          gl_FragColor = vec4(color, 1.0);
        }
      `,
    });
    this.spaceDome = new THREE.Mesh(new THREE.SphereGeometry(1600, 48, 32), spaceMaterial);
    this.spaceDome.name = 'SpaceStarfieldSky';
    this.spaceDome.renderOrder = -999;
    this.spaceDome.frustumCulled = false;
    this.scene.add(this.spaceDome);

    this.defaultCloudTexture = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
    this.defaultCloudTexture.needsUpdate = true;
    this.scene.add(this.cloudGroup);
    this.cloudGroup.name = 'FlatProceduralCloudLayers';
    for (let i = 0; i < 3; i++) {
      const uniforms = {
        uTime: { value: 0 },
        uCoverage: { value: 0.45 },
        uOpacity: { value: 0.5 },
        uScale: { value: 5.0 },
        uSoftness: { value: 0.35 },
        uWind: { value: new THREE.Vector2(0.2, 0.1) },
        uSunFactor: { value: 0.6 },
        uCloudType: { value: 0 },
        uCloudTexture: { value: this.defaultCloudTexture },
        uUseTexture: { value: 0 },
      };
      const material = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms,
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uCoverage;
          uniform float uOpacity;
          uniform float uScale;
          uniform float uSoftness;
          uniform vec2 uWind;
          uniform float uSunFactor;
          uniform float uCloudType;
          uniform sampler2D uCloudTexture;
          uniform float uUseTexture;
          varying vec2 vUv;

          float hash21(vec2 p) {
            p = fract(p * vec2(123.34, 456.21));
            p += dot(p, p + 45.32);
            return fract(p.x * p.y);
          }
          float noise21(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
              mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
              f.y
            );
          }
          float fbm(vec2 p) {
            float value = 0.0;
            float amplitude = 0.55;
            for (int i = 0; i < 5; i++) {
              value += noise21(p) * amplitude;
              p = p * 2.03 + 13.7;
              amplitude *= 0.5;
            }
            return value;
          }
          void main() {
            vec2 p = (vUv - 0.5) * uScale + uWind * uTime;
            float base = fbm(p);
            float detail = fbm(p * (uCloudType > 1.5 ? 2.7 : 1.75) + 7.3);
            float formation = mix(base, base * 0.72 + detail * 0.28, uCloudType > 0.5 ? 0.65 : 0.32);
            vec4 sourceTexel = texture2D(uCloudTexture, fract(vUv * max(0.5, uScale * 0.18) + uWind * uTime));
            float imageFormation = sourceTexel.r * sourceTexel.a;
            formation = mix(formation, imageFormation, uUseTexture);
            float threshold = 0.58 - uCoverage * 0.35;
            float edge = max(0.025, uSoftness * 0.22);
            float mask = smoothstep(threshold - edge, threshold + edge, formation);
            float wisps = uCloudType > 1.5 ? smoothstep(0.44, 0.72, detail) : 1.0;
            float alpha = mask * wisps * uOpacity;
            float light = clamp(0.76 + uSunFactor * 0.42 + (detail - 0.45) * 0.16, 0.55, 1.15);
            vec3 cloudColor = vec3(0.83, 0.88, 0.94) * light;
            gl_FragColor = vec4(cloudColor, alpha);
          }
        `,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(4200, 4200, 1, 1), material);
      mesh.name = `ProceduralCloudLayer-${i + 1}`;
      mesh.rotation.x = -Math.PI / 2;
      mesh.renderOrder = -20 + i;
      mesh.frustumCulled = false;
      this.cloudGroup.add(mesh);
      this.cloudMeshes.push(mesh);
      this.cloudUniforms.push(uniforms);
    }
    this.syncSun({ sunAzimuth: 42, sunElevation: 38, sunColor: '#ffffff', sunIntensity: 3.3 });
    this.sync({} as EnvironmentSettings, true);
  }

  private syncCloudTexture(index: number, dataUrl?: string): void {
    const nextKey = dataUrl ?? '';
    if (this.cloudTextureKeys[index] === nextKey) return;
    this.cloudTextureKeys[index] = nextKey;
    const loadId = ++this.cloudTextureLoads[index];
    const uniforms = this.cloudUniforms[index];
    const previous = this.cloudTextures[index];
    this.cloudTextures[index] = null;
    previous?.dispose();
    if (!nextKey) {
      uniforms.uCloudTexture.value = this.defaultCloudTexture;
      uniforms.uUseTexture.value = 0;
      return;
    }
    const texture = new THREE.TextureLoader().load(
      nextKey,
      (loaded) => {
        if (this.cloudTextureLoads[index] !== loadId || this.cloudTextureKeys[index] !== nextKey) {
          loaded.dispose();
          return;
        }
        loaded.colorSpace = THREE.SRGBColorSpace;
        loaded.wrapS = THREE.RepeatWrapping;
        loaded.wrapT = THREE.RepeatWrapping;
        loaded.generateMipmaps = true;
        loaded.minFilter = THREE.LinearMipmapLinearFilter;
        loaded.magFilter = THREE.LinearFilter;
        loaded.needsUpdate = true;
        this.cloudTextures[index] = loaded;
        uniforms.uCloudTexture.value = loaded;
        uniforms.uUseTexture.value = 1;
      },
      undefined,
      (error) => {
        console.warn('Cloud texture import failed:', error);
        if (this.cloudTextureLoads[index] === loadId) {
          uniforms.uCloudTexture.value = this.defaultCloudTexture;
          uniforms.uUseTexture.value = 0;
        }
      }
    );
    texture.colorSpace = THREE.SRGBColorSpace;
  }

  private syncSun(env: Pick<EnvironmentSettings, 'sunAzimuth' | 'sunElevation'> & Partial<Pick<EnvironmentSettings, 'sunColor' | 'sunIntensity'>>): void {
    const az = THREE.MathUtils.degToRad(env.sunAzimuth ?? 42);
    const el = THREE.MathUtils.degToRad(env.sunElevation ?? 38);
    const dir = new THREE.Vector3(
      Math.cos(el) * Math.sin(az),
      Math.sin(el),
      Math.cos(el) * Math.cos(az)
    ).normalize();
    const sunPosition = dir.clone().multiplyScalar(110);
    this.sunLight.position.copy(sunPosition);
    this.sunLight.color.set(env.sunColor ?? '#ffffff');
    this.sunLight.intensity = THREE.MathUtils.clamp(env.sunIntensity ?? 3.3, 0, 8);
    this.proceduralSky.material.uniforms['sunPosition'].value.copy(dir);
    const sunFactor = THREE.MathUtils.clamp((dir.y + 0.18) / 1.18, 0, 1);
    this.cloudUniforms.forEach((uniforms) => { uniforms.uSunFactor.value = sunFactor; });
  }

  private async loadCubeFaces(
    urls: Partial<Record<CubeMapFace, string>>,
    revision: number
  ): Promise<void> {
    const entries = FACE_ORDER.map((face) => urls[face]);
    if (entries.some((entry) => !entry)) return;
    try {
      const images = await Promise.all(entries.map((url) => loadImage(url!)));
      if (revision !== this.loadRevision) return;
      const cube = new THREE.CubeTexture(images);
      cube.colorSpace = THREE.SRGBColorSpace;
      cube.generateMipmaps = true;
      cube.minFilter = THREE.LinearMipmapLinearFilter;
      cube.magFilter = THREE.LinearFilter;
      cube.needsUpdate = true;
      this.replaceBackgroundTexture(cube);
    } catch (error) {
      console.warn('Cube-map import failed:', error);
    }
  }

  private async loadCross(
    imageUrl: string,
    grid: CubeCrossGridSettings,
    assignments: CubeCrossAssignment[],
    revision: number
  ): Promise<void> {
    try {
      const image = await loadImage(imageUrl);
      if (revision !== this.loadRevision) return;
      const faces: Array<HTMLCanvasElement | null> = new Array(6).fill(null);
      for (const assignment of assignments) {
        if (assignment.cellIndex < 0 || assignment.cellIndex >= 12) continue;
        faces[FACE_INDEX[assignment.face]] = makeFaceCanvas(
          image,
          assignment.cellIndex,
          grid,
          assignment.rotationDeg
        );
      }
      if (faces.some((face) => !face)) return;
      const cube = new THREE.CubeTexture(faces as HTMLCanvasElement[]);
      cube.colorSpace = THREE.SRGBColorSpace;
      cube.generateMipmaps = true;
      cube.minFilter = THREE.LinearMipmapLinearFilter;
      cube.magFilter = THREE.LinearFilter;
      cube.needsUpdate = true;
      this.replaceBackgroundTexture(cube);
    } catch (error) {
      console.warn('Left-cross cube-map import failed:', error);
    }
  }

  private async loadHdri(dataUrl: string, isHdr: boolean, revision: number): Promise<void> {
    try {
      let texture: THREE.Texture;
      if (isHdr) {
        const parsed = new RGBELoader().parse(decodeDataUrl(dataUrl));
        // RGBELoader.parse returns decoded image data, not a Texture instance.
        texture = new THREE.DataTexture(
          parsed.data,
          parsed.width,
          parsed.height,
          THREE.RGBAFormat,
          parsed.type
        );
        texture.colorSpace = THREE.LinearSRGBColorSpace;
        texture.generateMipmaps = false;
      } else {
        const image = await loadImage(dataUrl);
        if (revision !== this.loadRevision) return;
        texture = new THREE.Texture(image);
        texture.colorSpace = THREE.SRGBColorSpace;
      }
      if (revision !== this.loadRevision) {
        texture.dispose();
        return;
      }
      texture.mapping = THREE.EquirectangularReflectionMapping;
      texture.magFilter = THREE.LinearFilter;
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.generateMipmaps = true;
      texture.needsUpdate = true;
      this.replaceBackgroundTexture(texture);
    } catch (error) {
      console.warn('Environment panorama import failed:', error);
    }
  }

  private replaceBackgroundTexture(next: THREE.Texture): void {
    if (this.currentBackgroundTexture && this.currentBackgroundTexture !== next) {
      this.currentBackgroundTexture.dispose();
    }
    this.currentBackgroundTexture = next;
    this.scene.background = next;
  }

  private setTextureMode(mode: EnvironmentSettings['skyMode'], env: EnvironmentSettings): void {
    const textureMode = mode === 'cube' || mode === 'cross' || mode === 'hdri';
    const key = !textureMode
      ? `sky-mode:${mode ?? 'procedural'}`
      : mode === 'cube'
        ? `cube:${JSON.stringify(env.skyCubeFaces ?? {})}`
        : mode === 'cross'
          ? `cross:${hashText(env.skyCrossImageDataUrl ?? '')}:${JSON.stringify(env.skyCrossAssignments ?? [])}:${JSON.stringify(env.skyCrossGrid ?? DEFAULT_CUBE_CROSS_GRID)}`
          : `hdri:${hashText(env.skyHdriDataUrl ?? '')}:${env.skyHdriFormat ?? 'image'}`;
    if (key === this.loadedKey) return;
    this.loadedKey = key;
    const revision = ++this.loadRevision;
    this.scene.background = this.fallbackBackground;
    if (this.currentBackgroundTexture) {
      this.currentBackgroundTexture.dispose();
      this.currentBackgroundTexture = null;
    }
    if (!textureMode) return;
    if (mode === 'cube' && env.skyCubeFaces) {
      void this.loadCubeFaces(env.skyCubeFaces, revision);
    } else if (mode === 'cross' && env.skyCrossImageDataUrl) {
      void this.loadCross(
        env.skyCrossImageDataUrl,
        env.skyCrossGrid ?? DEFAULT_CUBE_CROSS_GRID,
        env.skyCrossAssignments?.length ? env.skyCrossAssignments : DEFAULT_CUBE_CROSS_ASSIGNMENTS,
        revision
      );
    } else if (mode === 'hdri' && env.skyHdriDataUrl) {
      void this.loadHdri(env.skyHdriDataUrl, env.skyHdriFormat === 'hdr', revision);
    }
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.sunLight.visible = enabled;
    if (!enabled) {
      this.proceduralSky.visible = false;
      this.gradientDome.visible = false;
      this.spaceDome.visible = false;
      this.cloudGroup.visible = false;
      this.scene.background = this.fallbackBackground;
      return;
    }
  }

  public sync(env: EnvironmentSettings, enabled = this.enabled): void {
    this.enabled = enabled;
    this.sunLight.visible = enabled;
    if (!enabled) {
      this.setEnabled(false);
      return;
    }
    const mode = env.skyMode ?? 'procedural';
    this.proceduralSky.visible = mode === 'procedural';
    this.gradientDome.visible = mode === 'gradient';
    this.spaceDome.visible = mode === 'space';
    this.cloudGroup.visible = env.cloudsEnabled !== false;
    this.setTextureMode(mode, env);

    const skyUniforms = this.proceduralSky.material.uniforms;
    skyUniforms['turbidity'].value = THREE.MathUtils.clamp(env.skyTurbidity ?? 3, 1, 20);
    skyUniforms['rayleigh'].value = THREE.MathUtils.clamp(env.skyRayleigh ?? 2, 0, 4);
    skyUniforms['mieCoefficient'].value = THREE.MathUtils.clamp(env.skyMieCoefficient ?? 0.005, 0, 0.1);
    skyUniforms['mieDirectionalG'].value = THREE.MathUtils.clamp(env.skyMieDirectionalG ?? 0.8, 0, 0.999);
    const gradientUniforms = (this.gradientDome.material as THREE.ShaderMaterial).uniforms;
    gradientUniforms['uHorizon'].value.set(env.skyHorizonColor ?? '#e6a16c');
    gradientUniforms['uZenith'].value.set(env.skyZenithColor ?? '#3976ad');
    gradientUniforms['uNadir'].value.set(env.skyNadirColor ?? '#6d8190');
    (this.spaceDome.material as THREE.ShaderMaterial).uniforms['uStarIntensity'].value =
      THREE.MathUtils.clamp(env.skyStarIntensity ?? 1, 0, 3);

    const layers = safeCloudLayers(env.cloudLayers);
    layers.forEach((layer, i) => {
      const mesh = this.cloudMeshes[i];
      const uniforms = this.cloudUniforms[i];
      mesh.visible = env.cloudsEnabled !== false && layer.enabled;
      mesh.position.set(0, THREE.MathUtils.clamp(layer.altitude, 20, 900), 0);
      uniforms.uCoverage.value = THREE.MathUtils.clamp(layer.coverage, 0.05, 0.95);
      uniforms.uOpacity.value = THREE.MathUtils.clamp(layer.opacity, 0, 1);
      uniforms.uScale.value = THREE.MathUtils.clamp(layer.scale, 0.5, 24);
      uniforms.uSoftness.value = THREE.MathUtils.clamp(layer.softness, 0.05, 1);
      uniforms.uCloudType.value = layer.type === 'cirrus' ? 2 : layer.type === 'stratus' ? 1 : 0;
      const wind = THREE.MathUtils.degToRad(layer.windDirectionDeg);
      uniforms.uWind.value.set(Math.cos(wind), Math.sin(wind));
      this.syncCloudTexture(i, layer.textureDataUrl);
    });
    this.syncSun(env);
  }

  public update(
    dt: number,
    env: EnvironmentSettings,
    camera: THREE.Camera,
    enabled = this.enabled
  ): boolean {
    if (!enabled) return false;
    this.proceduralSky.position.copy(camera.position);
    this.gradientDome.position.copy(camera.position);
    this.spaceDome.position.copy(camera.position);
    let animated = false;
    if (env.environmentAnimationEnabled && env.cloudAnimationEnabled && env.cloudsEnabled !== false) {
      safeCloudLayers(env.cloudLayers).forEach((layer, i) => {
        if (!layer.enabled || Math.abs(layer.speed) < 0.00001) return;
        this.cloudUniforms[i].uTime.value += dt * layer.speed * 50;
        animated = true;
      });
    }
    if (env.environmentAnimationEnabled && env.sunAnimationEnabled) {
      this.dayCycleSeconds += dt * (env.sunAnimationSpeed ?? 0.15);
      const phase = this.dayCycleSeconds;
      const az = THREE.MathUtils.degToRad((env.sunAzimuth ?? 42) + phase * 7.5);
      const el = THREE.MathUtils.degToRad(35 + Math.sin(phase * 0.08) * 45);
      const dir = new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).normalize();
      this.sunLight.position.copy(dir.clone().multiplyScalar(110));
      this.proceduralSky.material.uniforms['sunPosition'].value.copy(dir);
      const sunFactor = THREE.MathUtils.clamp((dir.y + 0.18) / 1.18, 0, 1);
      this.cloudUniforms.forEach((uniforms) => { uniforms.uSunFactor.value = sunFactor; });
      animated = true;
    }
    return animated;
  }

  public dispose(): void {
    this.loadRevision++;
    if (this.currentBackgroundTexture) this.currentBackgroundTexture.dispose();
    this.proceduralSky.geometry.dispose();
    this.proceduralSky.material.dispose();
    this.gradientDome.geometry.dispose();
    (this.gradientDome.material as THREE.Material).dispose();
    this.spaceDome.geometry.dispose();
    (this.spaceDome.material as THREE.Material).dispose();
    this.cloudTextures.forEach((texture) => texture?.dispose());
    this.defaultCloudTexture.dispose();
    this.cloudMeshes.forEach((mesh) => {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    });
    this.scene.remove(this.proceduralSky, this.gradientDome, this.spaceDome, this.cloudGroup);
  }
}
