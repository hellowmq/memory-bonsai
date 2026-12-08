import * as THREE from 'three';
import type { VisualTemplateId } from '../types';

export type BonsaiPartType = 0 | 1 | 2 | 3 | 4 | 5;
// 0 = bark / rock / lantern, 1 = leaf, 2 = blossom, 3 = pot, 4 = moss, 5 = lantern core

export interface BonsaiShaderUniforms {
  uTime: { value: number };
  uStyleMode: { value: number };
  uWaterPulse: { value: number };
  uSunDir: { value: THREE.Vector3 };
}

export function createBonsaiShaderUniforms(): BonsaiShaderUniforms {
  return {
    uTime: { value: 0 },
    uStyleMode: { value: 0 },
    uWaterPulse: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.54, 0.78, 0.44).normalize() },
  };
}

export function styleModeFromTemplateId(id: VisualTemplateId): number {
  if (id === 'cyber-jade') return 1;
  if (id === 'ghibli-clay') return 2;
  return 0;
}

export function detectPartType(objName: string, matName: string): BonsaiPartType {
  if (matName.startsWith('Mat_Bark')) return 0;
  if (matName.startsWith('Mat_Leaf') || objName.startsWith('Leaf_')) return 1;
  if (matName.startsWith('Mat_Blossom') || objName.startsWith('Blossom_')) return 2;
  if (objName === 'Pot_Body' || matName.startsWith('Mat_Pot')) return 3;
  if (objName.includes('Moss') || matName.startsWith('Mat_Moss')) return 4;
  if (objName === 'Island_Lantern_Core' || matName.startsWith('Mat_LanternGlow')) return 5;
  return 0;
}

const VERT_COMMON = /* glsl */ `
varying vec3 vBonsaiWorldPos;
varying vec3 vBonsaiWorldNormal;
`;

const VERT_WORLDPOS = /* glsl */ `
vec4 bonsaiWorldPos = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
  bonsaiWorldPos = batchingMatrix * bonsaiWorldPos;
#endif
#ifdef USE_INSTANCING
  bonsaiWorldPos = instanceMatrix * bonsaiWorldPos;
#endif
bonsaiWorldPos = modelMatrix * bonsaiWorldPos;
vBonsaiWorldPos = bonsaiWorldPos.xyz;
vBonsaiWorldNormal = normalize( mat3( modelMatrix ) * objectNormal );
`;

const FRAG_COMMON = /* glsl */ `
uniform float uTime;
uniform float uStyleMode;
uniform float uWaterPulse;
uniform float uPartType;
uniform vec3 uSunDir;
varying vec3 vBonsaiWorldPos;
varying vec3 vBonsaiWorldNormal;

float bonsaiHash21( vec2 p ) {
  p = fract( p * vec2( 123.34, 456.21 ) );
  p += dot( p, p + 45.32 );
  return fract( p.x * p.y );
}
`;

const FRAG_OUTGOING = /* glsl */ `
vec3 viewDir = normalize( vViewPosition );
float NdotV = clamp( dot( normal, viewDir ), 0.0, 1.0 );
float fresnel = 1.0 - NdotV;
vec3 worldN = normalize( vBonsaiWorldNormal );
float sunNdotL = dot( worldN, normalize( uSunDir ) );
float luma = dot( outgoingLight, vec3( 0.299, 0.587, 0.114 ) );

if ( uStyleMode < 0.5 ) {
  // === Mode 0: 侘寂水墨 · 宣纸釉彩 ===
  // Cool mineral-ink shadow + warm sunlight lift
  vec3 inkShadow = vec3( 0.10, 0.13, 0.17 );
  float shadowMask = 1.0 - smoothstep( 0.04, 0.34, luma );
  outgoingLight = mix( outgoingLight, mix( outgoingLight, inkShadow, 0.34 ), shadowMask );

  // Sumi-ink grazing contour on bark / rock / lantern
  if ( uPartType < 0.5 ) {
    float inkRim = smoothstep( 0.58, 0.93, fresnel );
    outgoingLight = mix( outgoingLight, vec3( 0.09, 0.08, 0.07 ), inkRim * 0.55 );
  }

  // Sunlit edge translucency on leaves & blossoms
  if ( abs( uPartType - 1.0 ) < 0.2 ) {
    float sss = pow( fresnel, 1.8 ) * clamp( sunNdotL * 0.5 + 0.65, 0.0, 1.0 );
    outgoingLight += diffuseColor.rgb * vec3( 0.36, 0.44, 0.18 ) * sss;
  } else if ( abs( uPartType - 2.0 ) < 0.2 ) {
    float sss = pow( fresnel, 1.6 );
    outgoingLight += vec3( 0.22, 0.14, 0.16 ) * sss;
  }

  // Subtle washi rice-paper micro-grain
  float grain = ( bonsaiHash21( gl_FragCoord.xy ) - 0.5 ) * 0.036;
  outgoingLight = max( outgoingLight + grain * ( 0.4 + luma ), vec3( 0.0 ) );

} else if ( uStyleMode < 1.5 ) {
  // === Mode 1: 赛博琉璃 · 灵脉菲涅尔 ===
  // Deep moody contrast + crystalline cyan-jade Fresnel edge
  outgoingLight *= mix( 0.86, 1.06, smoothstep( 0.05, 0.55, luma ) );

  float edgeRim = pow( fresnel, 2.0 );
  float veinWave = 0.5 + 0.5 * sin( vBonsaiWorldPos.y * 4.4 - uTime * 2.1 );
  float pulseBoost = 1.0 + uWaterPulse * 1.45;

  if ( abs( uPartType - 1.0 ) < 0.2 ) {
    // Translucent bioluminescent jade leaves
    outgoingLight += vec3( 0.08, 0.48, 0.42 ) * edgeRim * ( 0.72 + 0.38 * veinWave ) * pulseBoost;
    outgoingLight += diffuseColor.rgb * 0.12 * veinWave;
  } else if ( abs( uPartType - 2.0 ) < 0.2 ) {
    // Luminous coral-amber skill blossoms
    outgoingLight += vec3( 0.58, 0.24, 0.38 ) * edgeRim * pulseBoost;
  } else if ( abs( uPartType - 3.0 ) < 0.2 ) {
    // Obsidian glazed pot rim sheen
    outgoingLight += vec3( 0.12, 0.45, 0.44 ) * pow( fresnel, 2.8 ) * 0.75;
  } else if ( abs( uPartType - 4.0 ) < 0.2 ) {
    // Glowing moss veins
    outgoingLight += vec3( 0.05, 0.34, 0.30 ) * ( 0.35 + 0.65 * veinWave ) * edgeRim;
  } else if ( uPartType < 0.5 ) {
    // Bark & cliff subtle spiritual pulse + sharp basalt edge
    float sapWave = pow( max( 0.0, sin( vBonsaiWorldPos.y * 3.8 - uTime * 2.4 ) ), 3.0 );
    outgoingLight += vec3( 0.06, 0.36, 0.38 ) * ( edgeRim * 0.45 + sapWave * ( 0.14 + uWaterPulse * 0.45 ) );
  }

} else {
  // === Mode 2: 手作粘土 · 吉卜力三段赛璐璐 ===
  if ( uPartType < 4.5 ) {
    float bandRaw = sunNdotL * 0.5 + 0.5;
    // Soft anti-aliased 3-band stylized ramp
    float bandMid = smoothstep( 0.36, 0.44, bandRaw );
    float bandHi  = smoothstep( 0.70, 0.78, bandRaw );

    vec3 shadowTint = diffuseColor.rgb * vec3( 0.56, 0.62, 0.76 );
    vec3 midTone    = diffuseColor.rgb * vec3( 1.04, 1.03, 0.96 );
    vec3 hiTone     = diffuseColor.rgb * vec3( 1.26, 1.22, 1.04 ) + vec3( 0.06, 0.05, 0.02 );

    vec3 celColor = mix( shadowTint, midTone, bandMid );
    celColor = mix( celColor, hiTone, bandHi );
    celColor += totalEmissiveRadiance * 0.85;

    // Top-down warm sunlit sky rim on upward-facing clay & foliage
    float topRim = smoothstep( 0.35, 0.88, worldN.y ) * smoothstep( 0.25, 0.75, fresnel );
    celColor += vec3( 0.14, 0.13, 0.07 ) * topRim;

    // Preserve 24% of real PBR micro-shadow & bump detail
    outgoingLight = mix( outgoingLight, celColor, 0.76 );
  }
}

// Upward hydration shimmer during watering across all styles
if ( uWaterPulse > 0.01 && uPartType < 4.5 ) {
  float waterBand = exp( -pow( ( vBonsaiWorldPos.y - ( 1.0 - uWaterPulse ) * 2.8 ) * 2.4, 2.0 ) );
  outgoingLight += vec3( 0.22, 0.48, 0.55 ) * waterBand * uWaterPulse * 0.55;
}
`;

export function upgradeToStylizedPhysicalMaterial(
  src: THREE.MeshStandardMaterial,
  partType: BonsaiPartType,
  shared: BonsaiShaderUniforms,
  doubleSide: boolean
): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    name: src.name,
    color: src.color.clone(),
    emissive: src.emissive.clone(),
    emissiveIntensity: src.emissiveIntensity,
    roughness: src.roughness,
    metalness: src.metalness,
    map: src.map,
    normalMap: src.normalMap,
    normalScale: src.normalScale.clone(),
    bumpMap: src.bumpMap,
    bumpScale: src.bumpScale,
    roughnessMap: src.roughnessMap,
    metalnessMap: src.metalnessMap,
    emissiveMap: src.emissiveMap,
    aoMap: src.aoMap,
    aoMapIntensity: src.aoMapIntensity,
    opacity: src.opacity,
    transparent: src.transparent,
    side: doubleSide ? THREE.DoubleSide : src.side,
    clearcoat: partType === 3 ? 0.75 : 0.0,
    clearcoatRoughness: partType === 3 ? 0.18 : 0.4,
    sheen: partType === 4 ? 0.45 : 0.0,
    sheenRoughness: 0.8,
  });

  mat.customProgramCacheKey = () => 'memory-bonsai-stylized-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shared.uTime;
    shader.uniforms.uStyleMode = shared.uStyleMode;
    shader.uniforms.uWaterPulse = shared.uWaterPulse;
    shader.uniforms.uSunDir = shared.uSunDir;
    shader.uniforms.uPartType = { value: partType };

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_COMMON}`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>\n${VERT_WORLDPOS}`);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_COMMON}`)
      .replace('#include <opaque_fragment>', `${FRAG_OUTGOING}\n#include <opaque_fragment>`);
  };

  return mat;
}
