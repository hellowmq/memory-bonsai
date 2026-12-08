import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type {
  BonsaiTreeData,
  CognitiveDimension,
  HoverPayload,
  MemoryNode,
} from '../types';
import type { VisualTemplate } from '../templates';
import {
  createBonsaiShaderUniforms,
  detectPartType,
  styleModeFromTemplateId,
  upgradeToStylizedPhysicalMaterial,
  type BonsaiPartType,
} from './shaders';

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

interface MaterialSnapshot {
  color: THREE.Color;
  emissive: THREE.Color;
  emissiveIntensity: number;
  roughness: number;
  metalness: number;
  opacity: number;
  transparent: boolean;
}

interface SlotMaterialEntry {
  mat: THREE.MeshPhysicalMaterial;
  partType: BonsaiPartType;
  base: MaterialSnapshot;
  graded: MaterialSnapshot;
}

interface SceneNodeRecord {
  node: MemoryNode;
  slotName: string;
  slotObj: THREE.Object3D;
  meshes: THREE.Mesh[];
  materials: SlotMaterialEntry[];
  worldCenter: THREE.Vector3;
  lineageIds: string[];
  baseScale: number;
  swayPhase: number;
  swayAmp: number;
  growAnim?: {
    startTime: number;
    duration: number;
    delay: number;
  };
}

interface ScenicRecord {
  name: string;
  obj: THREE.Object3D;
  materials: SlotMaterialEntry[];
}

interface WaterDroplet {
  mesh: THREE.Mesh;
  velY: number;
  velX: number;
  velZ: number;
  targetY: number;
}

interface WaterRipple {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  delay: number;
}

interface AmbientParticle {
  mesh: THREE.Mesh;
  basePos: THREE.Vector3;
  phase: number;
  speed: number;
  radius: number;
}

export interface BonsaiSceneCallbacks {
  onSelectNode: (node: MemoryNode | null, lineage: MemoryNode[]) => void;
  onHoverNode: (payload: HoverPayload | null) => void;
  onModelLoaded?: () => void;
  onModelError?: (err: Error) => void;
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

const SLOT_PATTERN = /^(Root|Trunk|Branch)_\d+$|^(Leaf|Blossom)_B\d+_\d+$/;

export class BonsaiScene {
  private container: HTMLElement;
  private callbacks: BonsaiSceneCallbacks;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private envRenderTarget: THREE.WebGLRenderTarget;

  private worldGroup = new THREE.Group();
  private modelGroup = new THREE.Group();
  private lightGroup = new THREE.Group();
  private fxGroup = new THREE.Group();
  private particleGroup = new THREE.Group();

  private slotObjects = new Map<string, THREE.Object3D>();
  private slotMaterials = new Map<string, SlotMaterialEntry[]>();
  private scenicRecords: ScenicRecord[] = [];
  private lanternLight: THREE.PointLight | null = null;
  private keyLight: THREE.DirectionalLight | null = null;
  private rimLight: THREE.DirectionalLight | null = null;
  private ambientLight: THREE.AmbientLight | null = null;
  private hemiLight: THREE.HemisphereLight | null = null;

  private nodeMap = new Map<string, SceneNodeRecord>();
  private allNodeLookup = new Map<string, MemoryNode>();
  private interactiveMeshes: THREE.Mesh[] = [];
  private satellites: Array<{
    mesh: THREE.Object3D;
    baseY: number;
    phase: number;
    speed: number;
  }> = [];
  private particles: AmbientParticle[] = [];
  private droplets: WaterDroplet[] = [];
  private ripples: WaterRipple[] = [];

  private sapPulseMesh: THREE.Mesh | null = null;
  private sapPulseCurve: THREE.CatmullRomCurve3 | null = null;
  private sapPulseTime = -1;

  private template: VisualTemplate;
  private treeData: BonsaiTreeData;
  private growthStage: number;
  private dimensionFilter: CognitiveDimension | 'all' = 'all';

  private selectedNodeId: string | null = null;
  private hoveredNodeId: string | null = null;
  private autoRotate = true;
  private soilY = 0.42;
  private modelReady = false;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private pointerDownPos = new THREE.Vector2();
  private isPointerDown = false;

  private animFrameId = 0;
  private clock = new THREE.Clock();
  private resizeObserver: ResizeObserver;
  private disposed = false;
  private shaderUniforms = createBonsaiShaderUniforms();

  private modelUrl: string;

  constructor(
    container: HTMLElement,
    treeData: BonsaiTreeData,
    template: VisualTemplate,
    growthStage: number,
    callbacks: BonsaiSceneCallbacks,
    options?: { modelUrl?: string; autoRotate?: boolean }
  ) {
    this.container = container;
    this.treeData = treeData;
    this.template = template;
    this.growthStage = growthStage;
    this.callbacks = callbacks;
    this.autoRotate = options?.autoRotate ?? true;
    this.modelUrl = options?.modelUrl ?? `${import.meta.env.BASE_URL}models/memory-bonsai.glb`;
    this.shaderUniforms.uStyleMode.value = styleModeFromTemplateId(template.id);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(template.sceneBgHex);
    this.scene.fog = new THREE.FogExp2(template.fogHex, template.fogDensity);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    this.camera.position.set(5.3, 3.25, 6.2);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    // PMREM studio environment lighting for Blender PBR materials
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRenderTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    pmrem.dispose();

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.target.set(0, 0.88, 0);
    this.controls.minDistance = 3.4;
    this.controls.maxDistance = 12.0;
    this.controls.minPolarAngle = 0.28;
    this.controls.maxPolarAngle = Math.PI * 0.68;
    this.controls.autoRotate = this.autoRotate;
    this.controls.autoRotateSpeed = 0.42;

    this.scene.add(this.lightGroup);
    this.scene.add(this.worldGroup);
    this.worldGroup.add(this.modelGroup);
    this.worldGroup.add(this.fxGroup);
    this.worldGroup.add(this.particleGroup);

    this.setupLights();
    this.rebuildAmbientParticles();
    this.loadGLBModel();

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.animate();
  }

  private setupLights(): void {
    this.clearGroup(this.lightGroup);

    this.ambientLight = new THREE.AmbientLight(
      this.template.ambientLightHex,
      this.template.ambientIntensity * 0.55
    );
    this.lightGroup.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(
      this.template.hemiSkyHex,
      this.template.hemiGroundHex,
      this.template.hemiIntensity * 0.72
    );
    this.lightGroup.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(
      this.template.keyLightHex,
      this.template.keyIntensity * 0.95
    );
    this.keyLight.position.set(5.5, 8.5, 4.5);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 22;
    const d = 4.2;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.lightGroup.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(
      this.template.rimLightHex,
      this.template.rimIntensity * 0.95
    );
    this.rimLight.position.set(-5.0, 3.8, -5.0);
    this.lightGroup.add(this.rimLight);

    this.updateEnvIntensity();
  }

  private updateEnvIntensity(): void {
    const isDark = this.template.id === 'cyber-jade';
    this.scene.environmentIntensity = isDark ? 0.55 : 0.92;
    this.renderer.toneMappingExposure = isDark ? 1.12 : 1.04;
  }

  private loadGLBModel(): void {
    const loader = new GLTFLoader();
    loader.load(
      this.modelUrl,
      (gltf) => {
        if (this.disposed) return;

        const root = gltf.scene;
        this.modelGroup.add(root);
        this.indexGLBObjects(root);
        this.modelReady = true;
        this.applyTemplateToGLB();
        this.bindMemoryNodesToSlots();
        this.callbacks.onModelLoaded?.();
      },
      undefined,
      (err) => {
        console.error('[BonsaiScene] Failed to load GLB:', err);
        this.callbacks.onModelError?.(
          err instanceof Error ? err : new Error(String(err))
        );
      }
    );
  }

  private cloneAndSnapshotObjectMaterials(obj: THREE.Object3D): SlotMaterialEntry[] {
    const entries: SlotMaterialEntry[] = [];
    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        const cloneOne = (m: THREE.Material): THREE.MeshPhysicalMaterial | null => {
          if (!(m instanceof THREE.MeshStandardMaterial)) return null;
          const partType = detectPartType(obj.name, m.name || '');
          const isDouble = obj.name.startsWith('Leaf_') || obj.name.startsWith('Blossom_');
          const cloned = upgradeToStylizedPhysicalMaterial(
            m,
            partType,
            this.shaderUniforms,
            isDouble
          );
          const snap: MaterialSnapshot = {
            color: cloned.color.clone(),
            emissive: cloned.emissive.clone(),
            emissiveIntensity: cloned.emissiveIntensity,
            roughness: cloned.roughness,
            metalness: cloned.metalness,
            opacity: cloned.opacity,
            transparent: cloned.transparent,
          };
          entries.push({
            mat: cloned,
            partType,
            base: snap,
            graded: {
              ...snap,
              color: snap.color.clone(),
              emissive: snap.emissive.clone(),
            },
          });
          return cloned;
        };

        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map((m) => cloneOne(m) ?? m);
        } else if (mesh.material) {
          mesh.material = cloneOne(mesh.material) ?? mesh.material;
        }
      }
    });
    return entries;
  }

  private indexGLBObjects(root: THREE.Object3D): void {
    this.slotObjects.clear();
    this.slotMaterials.clear();
    this.scenicRecords = [];
    this.satellites = [];

    const trunkPoints: THREE.Vector3[] = [];
    let lanternCorePos: THREE.Vector3 | null = null;

    // Traverse top-level objects inside GLTF scene
    root.traverse((obj) => {
      if (!obj.name || obj === root) return;

      if (SLOT_PATTERN.test(obj.name)) {
        this.slotObjects.set(obj.name, obj);
        // Snapshot pristine GLB materials once before any highlight or dimming
        this.slotMaterials.set(obj.name, this.cloneAndSnapshotObjectMaterials(obj));
        if (obj.name.startsWith('Trunk_')) {
          const box = new THREE.Box3().setFromObject(obj);
          const center = new THREE.Vector3();
          box.getCenter(center);
          trunkPoints.push(center);
        }
        return;
      }

      // Scenic mesh containers
      const hasDirectMesh =
        (obj as THREE.Mesh).isMesh ||
        obj.children.some((c) => (c as THREE.Mesh).isMesh);
      if (hasDirectMesh && !obj.parent?.name.match(SLOT_PATTERN)) {
        const materials = this.cloneAndSnapshotObjectMaterials(obj);
        this.scenicRecords.push({ name: obj.name, obj, materials });

        if (obj.name.startsWith('Island_Satellite_')) {
          this.satellites.push({
            mesh: obj,
            baseY: obj.position.y,
            phase: (hashString(obj.name) % 628) / 100,
            speed: 1.0 + (hashString(obj.name) % 5) * 0.14,
          });
        }

        if (obj.name === 'Pot_Soil') {
          const box = new THREE.Box3().setFromObject(obj);
          this.soilY = box.max.y;
        }

        if (obj.name === 'Island_Lantern_Core') {
          const box = new THREE.Box3().setFromObject(obj);
          lanternCorePos = new THREE.Vector3();
          box.getCenter(lanternCorePos);
        }
      }
    });

    if (trunkPoints.length >= 2) {
      trunkPoints.sort((a, b) => a.y - b.y);
      this.sapPulseCurve = new THREE.CatmullRomCurve3(trunkPoints);
    }

    if (lanternCorePos) {
      this.lanternLight = new THREE.PointLight(0xffb45c, 1.35, 3.2, 1.8);
      this.lanternLight.position.copy(lanternCorePos);
      this.worldGroup.add(this.lanternLight);
    }
  }

  private applyTemplateToGLB(): void {
    if (!this.modelReady) return;
    const id = this.template.id;
    this.shaderUniforms.uStyleMode.value = styleModeFromTemplateId(id);

    // Helper to grade a MaterialSnapshot from its original Blender material
    const gradeEntry = (entry: SlotMaterialEntry, objName: string) => {
      const b = entry.base;
      const g = entry.graded;
      g.color.copy(b.color);
      g.emissive.copy(b.emissive);
      g.emissiveIntensity = b.emissiveIntensity;
      g.roughness = b.roughness;
      g.metalness = b.metalness;
      g.opacity = b.opacity;
      g.transparent = b.transparent;

      const matName = entry.mat.name || '';
      const isBarkMat = matName.startsWith('Mat_Bark');
      const isLeafMat = matName.startsWith('Mat_Leaf');

      if (id === 'zen-ceramic') {
        entry.mat.clearcoat = entry.partType === 3 ? 0.82 : 0.0;
        entry.mat.clearcoatRoughness = 0.16;
        entry.mat.sheen = entry.partType === 4 ? 0.52 : 0.0;
      } else if (id === 'cyber-jade') {
        entry.mat.clearcoat = entry.partType === 3 ? 1.0 : entry.partType === 1 ? 0.35 : 0.0;
        entry.mat.clearcoatRoughness = entry.partType === 3 ? 0.08 : 0.25;
        entry.mat.sheen = entry.partType === 1 ? 0.45 : 0.0;
      } else {
        entry.mat.clearcoat = 0.0;
        entry.mat.sheen = entry.partType === 4 ? 0.35 : 0.0;
      }

      if (id === 'cyber-jade') {
        if (objName.startsWith('Island_Rock') || objName.startsWith('Island_Stone') || objName.startsWith('Island_Satellite')) {
          g.color.setHex(0x283344);
          g.roughness = 0.62;
        } else if (objName.startsWith('Island_Moss') || objName.startsWith('Pot_Moss')) {
          g.color.setHex(0x1f7a6e);
          g.emissive.setHex(0x0b4a43);
          g.emissiveIntensity = 0.35;
        } else if (objName === 'Pot_Body') {
          g.color.setHex(0x1d2532);
          g.roughness = 0.22;
          g.metalness = 0.45;
        } else if (objName === 'Island_Lantern_Core') {
          g.color.setHex(0x69ffea);
          g.emissive.setHex(0x36f5d6);
          g.emissiveIntensity = 2.8;
        } else if (isBarkMat || objName.startsWith('Root_') || objName.startsWith('Trunk_') || objName.startsWith('Branch_')) {
          g.color.setHex(0x363e4a);
          g.emissive.setHex(0x0b4246);
          g.emissiveIntensity = 0.22;
        } else if (isLeafMat || objName.startsWith('Leaf_')) {
          const branchPalette = [0x4be3c1, 0x2eb9d6, 0x7be098, 0x62f2db];
          const bMatch = objName.match(/^Leaf_B(\d+)_/);
          const bIdx = bMatch ? Math.max(0, Number(bMatch[1]) - 1) % 4 : 0;
          g.color.setHex(branchPalette[bIdx]);
          g.emissive.setHex(0x0b4f45);
          g.emissiveIntensity = 0.28;
          g.roughness = 0.34;
        } else if (objName.startsWith('Blossom_')) {
          if (b.color.r > 0.9 && b.color.b < 0.5) {
            g.color.setHex(0xffe57f);
            g.emissive.setHex(0xffd043);
            g.emissiveIntensity = 0.9;
          } else {
            g.color.setHex(0xff9e80);
            g.emissive.setHex(0xff5e7e);
            g.emissiveIntensity = 0.62;
          }
        }
      } else if (id === 'ghibli-clay') {
        if (objName === 'Pot_Body') {
          g.color.setHex(0xc97352);
          g.roughness = 0.68;
          g.metalness = 0.02;
        } else if (objName.startsWith('Island_Moss') || objName.startsWith('Pot_Moss')) {
          g.color.setHex(0x88c764);
          g.roughness = 0.84;
        } else if (isBarkMat) {
          g.color.copy(b.color);
        } else if (isLeafMat || objName.startsWith('Leaf_')) {
          const clayPalette = [0x9be06c, 0x76c98e, 0xb8d964, 0x82dc7e];
          const bMatch = objName.match(/^Leaf_B(\d+)_/);
          const bIdx = bMatch ? Math.max(0, Number(bMatch[1]) - 1) % 4 : 0;
          g.color.setHex(clayPalette[bIdx]);
          g.emissive.setHex(0x1d3b14);
          g.emissiveIntensity = 0.06;
          g.roughness = 0.64;
        } else if (objName.startsWith('Blossom_')) {
          if (b.color.r > 0.9 && b.color.b < 0.5) {
            g.color.setHex(0xffdf6b);
          } else {
            g.color.setHex(0xffb5a0);
            g.emissive.setHex(0x753328);
            g.emissiveIntensity = 0.14;
          }
        } else if (objName === 'Island_Lantern_Core') {
          g.color.setHex(0xffe194);
          g.emissive.setHex(0xffb74d);
          g.emissiveIntensity = 2.0;
        }
      }

      entry.mat.color.copy(g.color);
      entry.mat.emissive.copy(g.emissive);
      entry.mat.emissiveIntensity = g.emissiveIntensity;
      entry.mat.roughness = g.roughness;
      entry.mat.metalness = g.metalness;
      entry.mat.needsUpdate = true;
    };

    for (const sc of this.scenicRecords) {
      sc.materials.forEach((e) => gradeEntry(e, sc.name));
    }
    for (const [slotName, entries] of this.slotMaterials.entries()) {
      entries.forEach((e) => gradeEntry(e, slotName));
    }

    if (this.lanternLight) {
      if (id === 'cyber-jade') {
        this.lanternLight.color.setHex(0x38f2cf);
        this.lanternLight.intensity = 2.2;
      } else if (id === 'ghibli-clay') {
        this.lanternLight.color.setHex(0xffcb77);
        this.lanternLight.intensity = 1.1;
      } else {
        this.lanternLight.color.setHex(0xffb45c);
        this.lanternLight.intensity = 1.45;
      }
    }
  }

  private indexAllNodes(): void {
    this.allNodeLookup.clear();
    for (const r of this.treeData.roots) this.allNodeLookup.set(r.id, r);
    for (const t of this.treeData.trunk) this.allNodeLookup.set(t.id, t);
    for (const b of this.treeData.branches) {
      this.allNodeLookup.set(b.id, b);
      for (const l of b.leaves) this.allNodeLookup.set(l.id, l);
      for (const fl of b.blossoms) this.allNodeLookup.set(fl.id, fl);
    }
  }

  private computeLineageIds(nodeId: string): string[] {
    const chain: string[] = [];
    let current = this.allNodeLookup.get(nodeId);
    const guard = new Set<string>();
    while (current && !guard.has(current.id)) {
      guard.add(current.id);
      chain.unshift(current.id);
      current = current.parentId ? this.allNodeLookup.get(current.parentId) : undefined;
    }
    return chain;
  }

  private bindSlotToNode(
    slotName: string,
    node: MemoryNode,
    animateNew: boolean,
    delay: number
  ): void {
    const slotObj = this.slotObjects.get(slotName);
    if (!slotObj) return;

    slotObj.visible = true;
    const materials = this.slotMaterials.get(slotName) ?? [];
    const meshes: THREE.Mesh[] = [];

    slotObj.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.userData.nodeId = node.id;
        meshes.push(mesh);
        this.interactiveMeshes.push(mesh);
      }
    });

    const box = new THREE.Box3().setFromObject(slotObj);
    const worldCenter = new THREE.Vector3();
    box.getCenter(worldCenter);

    const isFoliage = node.role === 'leaf' || node.role === 'blossom';
    const record: SceneNodeRecord = {
      node,
      slotName,
      slotObj,
      meshes,
      materials,
      worldCenter,
      lineageIds: this.computeLineageIds(node.id),
      baseScale: 1,
      swayPhase: (hashString(node.id) % 628) / 100,
      swayAmp: isFoliage ? 0.022 : 0,
    };

    if (animateNew) {
      slotObj.scale.setScalar(0.001);
      record.growAnim = {
        startTime: this.clock.getElapsedTime(),
        duration: 0.85,
        delay,
      };
    } else {
      slotObj.scale.setScalar(1);
    }

    this.nodeMap.set(node.id, record);
  }

  private bindMemoryNodesToSlots(newlyRevealedIds: Set<string> = new Set()): void {
    if (!this.modelReady) return;

    this.nodeMap.clear();
    this.interactiveMeshes = [];
    this.indexAllNodes();

    // Hide all slots first and clear old nodeId tags
    for (const slotObj of this.slotObjects.values()) {
      slotObj.visible = false;
      slotObj.scale.setScalar(1);
      slotObj.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          delete c.userData.nodeId;
        }
      });
    }

    const usedSlots = new Set<string>();

    // 1. Roots -> Root_01..04
    this.treeData.roots
      .filter((r) => r.stage <= this.growthStage)
      .slice(0, 4)
      .forEach((rootNode, idx) => {
        const slot = `Root_0${idx + 1}`;
        usedSlots.add(slot);
        this.bindSlotToNode(slot, rootNode, newlyRevealedIds.has(rootNode.id), idx * 0.05);
      });

    // 2. Trunk -> Trunk_01..04
    const activeTrunks = this.treeData.trunk.filter((t) => t.stage <= this.growthStage);
    const trunks = activeTrunks.length > 0 ? activeTrunks : this.treeData.trunk.slice(0, 1);
    trunks.slice(0, 4).forEach((trunkNode, idx) => {
      const slot = `Trunk_0${idx + 1}`;
      usedSlots.add(slot);
      this.bindSlotToNode(slot, trunkNode, newlyRevealedIds.has(trunkNode.id), idx * 0.06);
    });

    // 3. Branches + Leaves + Blossoms
    const allLeafSlots: string[] = [];
    const allBlossomSlots: string[] = [];
    for (let b = 1; b <= 4; b += 1) {
      for (let l = 1; l <= 6; l += 1) allLeafSlots.push(`Leaf_B${b}_0${l}`);
      for (let f = 1; f <= 2; f += 1) allBlossomSlots.push(`Blossom_B${b}_0${f}`);
    }

    const visibleBranches = this.treeData.branches
      .filter((b) => b.stage <= this.growthStage)
      .slice(0, 4);

    visibleBranches.forEach((branch, bIdx) => {
      const bNum = bIdx + 1;
      const bSlot = `Branch_0${bNum}`;
      usedSlots.add(bSlot);
      const isBranchNew = newlyRevealedIds.has(branch.id);
      this.bindSlotToNode(bSlot, branch, isBranchNew, bIdx * 0.06);

      // Leaves on this branch
      const visibleLeaves = branch.leaves.filter((l) => l.stage <= this.growthStage);
      visibleLeaves.forEach((leaf, lIdx) => {
        const preferred = `Leaf_B${bNum}_0${lIdx + 1}`;
        const slot =
          this.slotObjects.has(preferred) && !usedSlots.has(preferred)
            ? preferred
            : allLeafSlots.find((s) => this.slotObjects.has(s) && !usedSlots.has(s));
        if (!slot) return;
        usedSlots.add(slot);
        this.bindSlotToNode(
          slot,
          leaf,
          newlyRevealedIds.has(leaf.id) || isBranchNew,
          0.1 + lIdx * 0.06
        );
      });

      // Blossoms on this branch
      const visibleBlossoms = branch.blossoms.filter((fl) => fl.stage <= this.growthStage);
      visibleBlossoms.forEach((blossom, fIdx) => {
        const preferred = `Blossom_B${bNum}_0${fIdx + 1}`;
        const slot =
          this.slotObjects.has(preferred) && !usedSlots.has(preferred)
            ? preferred
            : allBlossomSlots.find((s) => this.slotObjects.has(s) && !usedSlots.has(s));
        if (!slot) return;
        usedSlots.add(slot);
        this.bindSlotToNode(
          slot,
          blossom,
          newlyRevealedIds.has(blossom.id) || isBranchNew,
          0.18 + fIdx * 0.09
        );
      });
    });

    this.applyTemplateToGLB();
    this.applyVisualStates();
  }

  private rebuildAmbientParticles(): void {
    this.clearGroup(this.particleGroup);
    this.particles = [];

    const count = this.template.id === 'cyber-jade' ? 28 : 18;
    const mat = new THREE.MeshBasicMaterial({
      color: this.template.particleHex,
      transparent: true,
      opacity: this.template.id === 'cyber-jade' ? 0.82 : 0.55,
    });
    const geo = new THREE.SphereGeometry(
      this.template.id === 'cyber-jade' ? 0.024 : 0.018,
      6,
      6
    );

    for (let i = 0; i < count; i += 1) {
      const seed = hashString(`${this.template.id}-${i}`);
      const angle = ((seed % 360) / 180) * Math.PI;
      const radius = 1.65 + ((seed >> 4) % 100) / 55;
      const y = 0.25 + ((seed >> 8) % 100) / 34;
      const mesh = new THREE.Mesh(geo, mat);
      const basePos = new THREE.Vector3(
        Math.cos(angle) * radius,
        y,
        Math.sin(angle) * radius
      );
      mesh.position.copy(basePos);
      this.particleGroup.add(mesh);
      this.particles.push({
        mesh,
        basePos,
        phase: (seed % 628) / 100,
        speed: 0.38 + ((seed >> 6) % 50) / 90,
        radius: 0.08 + ((seed >> 10) % 40) / 300,
      });
    }
  }

  private applyVisualStates(): void {
    if (!this.modelReady) return;
    const selectedRecord = this.selectedNodeId
      ? this.nodeMap.get(this.selectedNodeId)
      : undefined;
    const lineageSet = new Set(selectedRecord?.lineageIds ?? []);
    const hasHovered = Boolean(this.hoveredNodeId);

    for (const [nodeId, record] of this.nodeMap.entries()) {
      const isSelected = nodeId === this.selectedNodeId;
      const isLineage = lineageSet.has(nodeId);
      const isHovered = nodeId === this.hoveredNodeId;
      const matchesFilter =
        this.dimensionFilter === 'all' || record.node.dimension === this.dimensionFilter;

      for (const entry of record.materials) {
        const { mat, graded } = entry;
        if (selectedRecord) {
          if (isSelected) {
            mat.emissive.setHex(this.template.highlightHex);
            mat.emissiveIntensity = 0.42;
            mat.opacity = graded.opacity;
            mat.transparent = graded.transparent;
          } else if (isLineage) {
            mat.emissive.setHex(this.template.highlightHex);
            mat.emissiveIntensity = 0.26;
            mat.opacity = graded.opacity;
            mat.transparent = graded.transparent;
          } else {
            mat.emissive.copy(graded.emissive);
            mat.emissiveIntensity = graded.emissiveIntensity * 0.25;
            mat.transparent = true;
            mat.opacity = 0.24;
          }
        } else if (!matchesFilter) {
          mat.emissive.copy(graded.emissive);
          mat.emissiveIntensity = graded.emissiveIntensity * 0.22;
          mat.transparent = true;
          mat.opacity = 0.22;
        } else if (isHovered) {
          mat.emissive.setHex(this.template.highlightHex);
          mat.emissiveIntensity = Math.max(graded.emissiveIntensity + 0.22, 0.28);
          mat.opacity = graded.opacity;
          mat.transparent = graded.transparent;
        } else if (hasHovered) {
          mat.emissive.copy(graded.emissive);
          mat.emissiveIntensity = graded.emissiveIntensity * 0.65;
          mat.transparent = true;
          mat.opacity = 0.62;
        } else {
          mat.emissive.copy(graded.emissive);
          mat.emissiveIntensity = graded.emissiveIntensity;
          mat.opacity = graded.opacity;
          mat.transparent = graded.transparent;
        }
        mat.needsUpdate = true;
      }

      if (!record.growAnim) {
        record.baseScale = isSelected ? 1.09 : isHovered ? 1.05 : 1;
      }
    }
  }

  public setTemplate(template: VisualTemplate): void {
    this.template = template;
    this.scene.background = new THREE.Color(template.sceneBgHex);
    this.scene.fog = new THREE.FogExp2(template.fogHex, template.fogDensity);
    this.setupLights();
    this.rebuildAmbientParticles();
    this.applyTemplateToGLB();
    this.applyVisualStates();
  }

  public setDimensionFilter(dimension: CognitiveDimension | 'all'): void {
    this.dimensionFilter = dimension;
    this.applyVisualStates();
  }

  public setAutoRotate(enabled: boolean): void {
    this.autoRotate = enabled;
    this.controls.autoRotate = enabled;
  }

  public resetCamera(): void {
    this.camera.position.set(5.3, 3.25, 6.2);
    this.controls.target.set(0, 0.88, 0);
    this.controls.update();
  }

  public selectNodeById(nodeId: string | null, focusCamera = true): void {
    this.selectedNodeId = nodeId;
    this.applyVisualStates();

    if (!nodeId) {
      this.callbacks.onSelectNode(null, []);
      return;
    }

    const record = this.nodeMap.get(nodeId);
    if (!record) {
      const fallback = this.allNodeLookup.get(nodeId) ?? null;
      this.callbacks.onSelectNode(fallback, fallback ? [fallback] : []);
      return;
    }

    const lineageNodes = record.lineageIds
      .map((id) => this.allNodeLookup.get(id))
      .filter((n): n is MemoryNode => Boolean(n));

    if (focusCamera) {
      const target = record.worldCenter.clone();
      this.controls.target.lerp(
        new THREE.Vector3(target.x * 0.45, Math.max(0.75, target.y * 0.85), target.z * 0.45),
        0.55
      );
    }

    this.callbacks.onSelectNode(record.node, lineageNodes);
  }

  public setGrowthStageWithoutAnim(stage: number): void {
    this.growthStage = stage;
    this.selectedNodeId = null;
    this.bindMemoryNodesToSlots();
    this.callbacks.onSelectNode(null, []);
  }

  public updateTreeAndWater(
    newTreeData: BonsaiTreeData,
    newStage: number,
    newlyRevealedIds: string[]
  ): void {
    this.treeData = newTreeData;
    this.growthStage = newStage;
    this.spawnWateringFX();
    this.bindMemoryNodesToSlots(new Set(newlyRevealedIds));
    if (newlyRevealedIds.length === 0) {
      const now = this.clock.getElapsedTime();
      let idx = 0;
      for (const record of this.nodeMap.values()) {
        if (record.node.role === 'leaf' || record.node.role === 'blossom') {
          record.growAnim = {
            startTime: now,
            duration: 0.6,
            delay: (idx % 8) * 0.04,
          };
          idx += 1;
        }
      }
    }
    if (this.selectedNodeId) {
      if (this.nodeMap.has(this.selectedNodeId)) {
        this.selectNodeById(this.selectedNodeId, false);
      } else {
        this.selectNodeById(null, false);
      }
    }
  }

  public triggerWatering(newStage: number, newlyRevealedIds: string[]): void {
    this.growthStage = newStage;
    this.spawnWateringFX();
    if (newlyRevealedIds.length > 0) {
      this.bindMemoryNodesToSlots(new Set(newlyRevealedIds));
    } else {
      const now = this.clock.getElapsedTime();
      let idx = 0;
      for (const record of this.nodeMap.values()) {
        if (record.node.role === 'leaf' || record.node.role === 'blossom') {
          record.growAnim = {
            startTime: now,
            duration: 0.6,
            delay: (idx % 8) * 0.04,
          };
          idx += 1;
        }
      }
    }
  }

  private spawnWateringFX(): void {
    this.shaderUniforms.uWaterPulse.value = 1.0;
    const dropMat = new THREE.MeshStandardMaterial({
      color: this.template.waterHex,
      emissive: this.template.waterHex,
      emissiveIntensity: 0.55,
      roughness: 0.15,
      transparent: true,
      opacity: 0.88,
    });
    const dropGeo = new THREE.SphereGeometry(0.032, 8, 8);
    dropGeo.scale(0.75, 1.45, 0.75);

    for (let i = 0; i < 34; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const r = Math.random() * 1.35;
      const mesh = new THREE.Mesh(dropGeo, dropMat);
      mesh.position.set(
        Math.cos(angle) * r,
        3.2 + Math.random() * 1.3,
        Math.sin(angle) * r
      );
      this.fxGroup.add(mesh);
      this.droplets.push({
        mesh,
        velY: -(2.6 + Math.random() * 1.5),
        velX: (Math.random() - 0.5) * 0.25,
        velZ: (Math.random() - 0.5) * 0.25,
        targetY: this.soilY + Math.random() * 0.25,
      });
    }

    for (let i = 0; i < 2; i += 1) {
      const ringGeo = new THREE.RingGeometry(0.12, 0.18, 32);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: this.template.waterHex,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(0, this.soilY + 0.03, 0);
      ring.visible = false;
      this.fxGroup.add(ring);
      this.ripples.push({
        mesh: ring,
        age: 0,
        maxAge: 1.15,
        delay: 0.32 + i * 0.24,
      });
    }

    if (this.sapPulseMesh) {
      this.fxGroup.remove(this.sapPulseMesh);
      this.sapPulseMesh.geometry.dispose();
      (this.sapPulseMesh.material as THREE.Material).dispose();
    }
    const pulseGeo = new THREE.SphereGeometry(0.13, 14, 14);
    const pulseMat = new THREE.MeshBasicMaterial({
      color: this.template.highlightHex,
      transparent: true,
      opacity: 0.9,
    });
    this.sapPulseMesh = new THREE.Mesh(pulseGeo, pulseMat);
    this.fxGroup.add(this.sapPulseMesh);
    this.sapPulseTime = 0;
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;

    const updatePointer = (ev: PointerEvent) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (ev: PointerEvent) => {
      this.isPointerDown = true;
      this.pointerDownPos.set(ev.clientX, ev.clientY);
    };

    const onPointerMove = (ev: PointerEvent) => {
      updatePointer(ev);
      if (this.isPointerDown) return;

      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.interactiveMeshes, false);
      const hitNodeId = hits[0]?.object?.userData?.nodeId as string | undefined;

      if (hitNodeId !== this.hoveredNodeId) {
        this.hoveredNodeId = hitNodeId ?? null;
        this.applyVisualStates();
      }

      if (hitNodeId) {
        const record = this.nodeMap.get(hitNodeId);
        dom.style.cursor = 'pointer';
        if (record) {
          this.callbacks.onHoverNode({
            node: record.node,
            screenX: ev.clientX,
            screenY: ev.clientY,
          });
        }
      } else {
        dom.style.cursor = 'grab';
        this.callbacks.onHoverNode(null);
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (!this.isPointerDown) return;
      this.isPointerDown = false;
      const dx = ev.clientX - this.pointerDownPos.x;
      const dy = ev.clientY - this.pointerDownPos.y;
      if (Math.hypot(dx, dy) > 8) {
        return;
      }

      updatePointer(ev);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.interactiveMeshes, false);
      const hitNodeId = hits[0]?.object?.userData?.nodeId as string | undefined;

      if (hitNodeId && hitNodeId !== this.selectedNodeId) {
        this.selectNodeById(hitNodeId, true);
      } else {
        this.selectNodeById(null, false);
      }
    };

    const onPointerLeave = () => {
      this.isPointerDown = false;
      this.hoveredNodeId = null;
      dom.style.cursor = 'grab';
      this.callbacks.onHoverNode(null);
      this.applyVisualStates();
    };

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointerleave', onPointerLeave);

    this.cleanupListeners = () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointerleave', onPointerLeave);
    };
  }

  private cleanupListeners: () => void = () => {};

  private handleResize(): void {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private animate = (): void => {
    this.animFrameId = requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;

    this.shaderUniforms.uTime.value = elapsed;
    if (this.shaderUniforms.uWaterPulse.value > 0) {
      this.shaderUniforms.uWaterPulse.value = Math.max(
        0,
        this.shaderUniforms.uWaterPulse.value - dt * 0.55
      );
    }

    this.worldGroup.position.y = Math.sin(elapsed * 0.9) * 0.05;

    for (const sat of this.satellites) {
      sat.mesh.position.y =
        sat.baseY + Math.sin(elapsed * sat.speed + sat.phase) * 0.065;
      sat.mesh.rotation.y += dt * 0.18;
    }

    for (const record of this.nodeMap.values()) {
      if (record.growAnim) {
        const localT =
          (elapsed - record.growAnim.startTime - record.growAnim.delay) /
          record.growAnim.duration;
        if (localT >= 1) {
          record.slotObj.scale.setScalar(record.baseScale);
          record.growAnim = undefined;
        } else if (localT > 0) {
          const s = Math.max(0.001, easeOutBack(localT) * record.baseScale);
          record.slotObj.scale.setScalar(s);
        }
      } else {
        const curr = record.slotObj.scale.x;
        const next = THREE.MathUtils.lerp(curr, record.baseScale, 0.16);
        record.slotObj.scale.setScalar(next);
      }

      if (record.swayAmp > 0) {
        record.slotObj.rotation.z =
          Math.sin(elapsed * 1.45 + record.swayPhase) * record.swayAmp;
        record.slotObj.rotation.x =
          Math.cos(elapsed * 1.1 + record.swayPhase) * (record.swayAmp * 0.65);
      }
    }

    for (const p of this.particles) {
      p.mesh.position.x =
        p.basePos.x + Math.sin(elapsed * p.speed + p.phase) * p.radius;
      p.mesh.position.y =
        p.basePos.y + Math.cos(elapsed * p.speed * 0.8 + p.phase) * p.radius * 1.4;
      p.mesh.position.z =
        p.basePos.z + Math.cos(elapsed * p.speed * 0.9 + p.phase) * p.radius;
    }

    for (let i = this.droplets.length - 1; i >= 0; i -= 1) {
      const d = this.droplets[i];
      d.velY -= 4.5 * dt;
      d.mesh.position.x += d.velX * dt;
      d.mesh.position.y += d.velY * dt;
      d.mesh.position.z += d.velZ * dt;
      if (d.mesh.position.y <= d.targetY) {
        this.fxGroup.remove(d.mesh);
        this.droplets.splice(i, 1);
      }
    }

    for (let i = this.ripples.length - 1; i >= 0; i -= 1) {
      const r = this.ripples[i];
      if (r.delay > 0) {
        r.delay -= dt;
        continue;
      }
      r.mesh.visible = true;
      r.age += dt;
      const p = r.age / r.maxAge;
      if (p >= 1) {
        this.fxGroup.remove(r.mesh);
        r.mesh.geometry.dispose();
        (r.mesh.material as THREE.Material).dispose();
        this.ripples.splice(i, 1);
      } else {
        const s = 1 + p * 6.2;
        r.mesh.scale.setScalar(s);
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.8;
      }
    }

    if (this.sapPulseMesh && this.sapPulseCurve && this.sapPulseTime >= 0) {
      this.sapPulseTime += dt / 1.25;
      if (this.sapPulseTime >= 1) {
        this.fxGroup.remove(this.sapPulseMesh);
        this.sapPulseMesh.geometry.dispose();
        (this.sapPulseMesh.material as THREE.Material).dispose();
        this.sapPulseMesh = null;
        this.sapPulseTime = -1;
      } else {
        const pos = this.sapPulseCurve.getPointAt(this.sapPulseTime);
        this.sapPulseMesh.position.copy(pos);
        const pulseScale = 1 + Math.sin(this.sapPulseTime * Math.PI) * 0.9;
        this.sapPulseMesh.scale.setScalar(pulseScale);
        (this.sapPulseMesh.material as THREE.MeshBasicMaterial).opacity =
          Math.sin(this.sapPulseTime * Math.PI) * 0.92;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  private clearGroup(group: THREE.Group): void {
    const children = [...group.children];
    for (const child of children) {
      group.remove(child);
      child.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material.dispose();
          }
        }
      });
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.animFrameId);
    this.resizeObserver.disconnect();
    this.cleanupListeners();
    this.clearGroup(this.worldGroup);
    this.clearGroup(this.lightGroup);
    this.envRenderTarget.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
