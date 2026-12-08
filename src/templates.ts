import type { VisualTemplateId } from './types';

export interface VisualTemplate {
  id: VisualTemplateId;
  name: string;
  subtitle: string;
  tagline: string;
  uiTheme: 'light' | 'dark';
  potStyle: 'ceramic-tray' | 'obsidian-terrarium' | 'terracotta-round';
  foliageStyle: 'cloud-pad' | 'crystal-cluster' | 'clay-puff';
  backdropGradient: string;
  sceneBgHex: number;
  fogHex: number;
  fogDensity: number;
  ambientLightHex: number;
  ambientIntensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  keyLightHex: number;
  keyIntensity: number;
  rimLightHex: number;
  rimIntensity: number;
  rockHex: number;
  rockAccentHex: number;
  rockRoughness: number;
  mossHex: number;
  soilHex: number;
  potHex: number;
  potTrimHex: number;
  potRoughness: number;
  potMetalness: number;
  barkHex: number;
  barkEmissiveHex: number;
  barkEmissiveIntensity: number;
  barkRoughness: number;
  foliagePalette: number[];
  foliageEmissiveHex: number;
  foliageEmissiveIntensity: number;
  foliageRoughness: number;
  foliageFlatShading: boolean;
  foliageOpacity: number;
  blossomHex: number;
  blossomCenterHex: number;
  blossomEmissiveHex: number;
  blossomEmissiveIntensity: number;
  highlightHex: number;
  waterHex: number;
  particleHex: number;
  islandSeamHex: number | null;
}

export const VISUAL_TEMPLATES: Record<VisualTemplateId, VisualTemplate> = {
  'zen-ceramic': {
    id: 'zen-ceramic',
    name: '侘寂陶盆',
    subtitle: '东方禅境 · 孤岛悬石',
    tagline: '温润宣纸光影、风化苔岩与浅口粗陶盆景',
    uiTheme: 'light',
    potStyle: 'ceramic-tray',
    foliageStyle: 'cloud-pad',
    backdropGradient:
      'radial-gradient(circle at 52% 38%, #f9f6ee 0%, #ebe3d3 58%, #dad0bc 100%)',
    sceneBgHex: 0xebe3d3,
    fogHex: 0xebe3d3,
    fogDensity: 0.022,
    ambientLightHex: 0xfff8eb,
    ambientIntensity: 0.85,
    hemiSkyHex: 0xfff6e5,
    hemiGroundHex: 0x8d8270,
    hemiIntensity: 0.95,
    keyLightHex: 0xfff1d6,
    keyIntensity: 2.1,
    rimLightHex: 0xcfe2e8,
    rimIntensity: 0.9,
    rockHex: 0x7b756b,
    rockAccentHex: 0x5c574f,
    rockRoughness: 0.92,
    mossHex: 0x6b8259,
    soilHex: 0x4b3f35,
    potHex: 0x3f4c49,
    potTrimHex: 0x9c8b73,
    potRoughness: 0.58,
    potMetalness: 0.08,
    barkHex: 0x4c3a2d,
    barkEmissiveHex: 0x000000,
    barkEmissiveIntensity: 0,
    barkRoughness: 0.88,
    foliagePalette: [0x517347, 0x628554, 0x749762, 0x43623c],
    foliageEmissiveHex: 0x162413,
    foliageEmissiveIntensity: 0.08,
    foliageRoughness: 0.78,
    foliageFlatShading: true,
    foliageOpacity: 1,
    blossomHex: 0xf7dde0,
    blossomCenterHex: 0xe6b55c,
    blossomEmissiveHex: 0x4d2a30,
    blossomEmissiveIntensity: 0.12,
    highlightHex: 0xd99b38,
    waterHex: 0x69b8d9,
    particleHex: 0xd8c39b,
    islandSeamHex: null,
  },
  'cyber-jade': {
    id: 'cyber-jade',
    name: '赛博琉璃',
    subtitle: '暗夜微光 · 灵脉晶簇',
    tagline: '玄武岩浮岛、黑曜石金边盆器与自发光灵脉枝叶',
    uiTheme: 'dark',
    potStyle: 'obsidian-terrarium',
    foliageStyle: 'crystal-cluster',
    backdropGradient:
      'radial-gradient(circle at 50% 40%, #142238 0%, #0b1220 55%, #060911 100%)',
    sceneBgHex: 0x0b1220,
    fogHex: 0x0b1220,
    fogDensity: 0.028,
    ambientLightHex: 0x8fb8ff,
    ambientIntensity: 0.7,
    hemiSkyHex: 0x4fd1c5,
    hemiGroundHex: 0x141928,
    hemiIntensity: 0.75,
    keyLightHex: 0xc2ecff,
    keyIntensity: 1.9,
    rimLightHex: 0x38f2cf,
    rimIntensity: 1.35,
    rockHex: 0x222938,
    rockAccentHex: 0x151a24,
    rockRoughness: 0.72,
    mossHex: 0x185e59,
    soilHex: 0x18212c,
    potHex: 0x141923,
    potTrimHex: 0xd4a957,
    potRoughness: 0.25,
    potMetalness: 0.65,
    barkHex: 0x262d38,
    barkEmissiveHex: 0x0d4f52,
    barkEmissiveIntensity: 0.25,
    barkRoughness: 0.55,
    foliagePalette: [0x1ea896, 0x2bd9b6, 0x19829c, 0x42e8c6],
    foliageEmissiveHex: 0x107a6d,
    foliageEmissiveIntensity: 0.42,
    foliageRoughness: 0.28,
    foliageFlatShading: true,
    foliageOpacity: 0.9,
    blossomHex: 0xff9e7d,
    blossomCenterHex: 0xffe270,
    blossomEmissiveHex: 0xff5e7e,
    blossomEmissiveIntensity: 0.58,
    highlightHex: 0x47ffe0,
    waterHex: 0x56f0ff,
    particleHex: 0x5fffe0,
    islandSeamHex: 0x36f5d6,
  },
  'ghibli-clay': {
    id: 'ghibli-clay',
    name: '手作粘土',
    subtitle: '阳光浮岛 · 治愈微缩',
    tagline: '晴空草甸浮岛、圆润赤陶花盆与蓬松抹茶云叶',
    uiTheme: 'light',
    potStyle: 'terracotta-round',
    foliageStyle: 'clay-puff',
    backdropGradient:
      'radial-gradient(circle at 50% 35%, #fff9ea 0%, #e4f0e8 58%, #cde0dc 100%)',
    sceneBgHex: 0xe4f0e8,
    fogHex: 0xe4f0e8,
    fogDensity: 0.018,
    ambientLightHex: 0xfff8e7,
    ambientIntensity: 0.95,
    hemiSkyHex: 0xfffcf2,
    hemiGroundHex: 0x87a387,
    hemiIntensity: 1.05,
    keyLightHex: 0xffe9be,
    keyIntensity: 2.05,
    rimLightHex: 0xb7eadc,
    rimIntensity: 0.8,
    rockHex: 0x8d7968,
    rockAccentHex: 0x736152,
    rockRoughness: 0.9,
    mossHex: 0x79b259,
    soilHex: 0x684b36,
    potHex: 0xc97352,
    potTrimHex: 0xdf8f6b,
    potRoughness: 0.72,
    potMetalness: 0.02,
    barkHex: 0x6e4f3a,
    barkEmissiveHex: 0x000000,
    barkEmissiveIntensity: 0,
    barkRoughness: 0.82,
    foliagePalette: [0x6bb056, 0x82c465, 0x99d173, 0x589848],
    foliageEmissiveHex: 0x203b18,
    foliageEmissiveIntensity: 0.08,
    foliageRoughness: 0.68,
    foliageFlatShading: false,
    foliageOpacity: 1,
    blossomHex: 0xffb7a5,
    blossomCenterHex: 0xffdc64,
    blossomEmissiveHex: 0x7a382c,
    blossomEmissiveIntensity: 0.14,
    highlightHex: 0xff8c42,
    waterHex: 0x4fc3f7,
    particleHex: 0xfff3b0,
    islandSeamHex: null,
  },
};

export const TEMPLATE_ORDER: VisualTemplateId[] = [
  'zen-ceramic',
  'cyber-jade',
  'ghibli-clay',
];
