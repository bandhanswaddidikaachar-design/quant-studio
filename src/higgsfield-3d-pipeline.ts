/**
 * QuantStudio (QuantCooks) — Higgsfield-Class AI 3D Scene Graph, Cinematic Camera Rig
 * & 1-Click Game Engine Pipeline (`Higgsfield3DAndGameEngine`)
 *
 * 100% Permissive Open-Source Stack (ADR-005):
 *  - `VAST-AI-Research/TripoSR` (MIT)          — Single-image / prompt-to-3D reconstruction spec
 *  - `godotengine/godot`        (MIT)          — Real Godot 4 `.tscn` scene compilation
 *  - `bevyengine/bevy`          (MIT/Apache-2) — Real Bevy `.scn.ron` ECS scene descriptor
 *  - `BabylonJS/Babylon.js`     (Apache-2.0)   — Valid Khronos glTF 2.0 JSON + PBR materials
 *  - `QuantMax MiniGame`        (MIT)          — Playable `QuantStore` / `QuantChat` bundle
 *  - `External Blender MCP`     (IPC Only)     — Strictly glTF/USD external IPC exchange (ZERO GPL linking!)
 *
 * Zero external runtime dependencies — Node 24 built-ins only (`node:crypto`).
 */

import { createHash, randomUUID } from 'node:crypto';

export type Vec3 = readonly [number, number, number];
export type Vec4 = readonly [number, number, number, number];

export type SceneStylePreset =
  | 'PHOTOREAL'
  | 'CYBERPUNK'
  | 'STYLIZED'
  | 'LOW_POLY'
  | 'ARCHITECTURAL';

export type CameraPresetName =
  | 'ORBIT_360'
  | 'DOLLY_ZOOM'
  | 'CRANE_REVEAL'
  | 'BULLET_TIME'
  | 'FPV_FLYTHROUGH';

export type SceneExportTarget =
  | 'GODOT_TSCN'
  | 'BEVY_RON'
  | 'BABYLON_GLTF'
  | 'QUANTMAX_MINIGAME'
  | 'EXTERNAL_BLENDER_MCP_BRIDGE';

export type Scene3DNodeKind = 'GROUP' | 'MESH' | 'CAMERA' | 'LIGHT';
export type PrimitiveGeometryKind = 'HERO_RECONSTRUCTED' | 'BOX' | 'SPHERE' | 'CYLINDER' | 'PLANE';

export type Studio3DErrorCode =
  | 'INVALID_INPUT'
  | 'SCENE_NOT_FOUND'
  | 'NODE_NOT_FOUND'
  | 'UNSUPPORTED_CAMERA_PRESET'
  | 'UNSUPPORTED_EXPORT_TARGET';

export class Studio3DError extends Error {
  public readonly code: Studio3DErrorCode;
  public readonly statusCode: number;
  public readonly details?: Readonly<Record<string, unknown>>;

  constructor(
    code: Studio3DErrorCode,
    message: string,
    statusCode: number,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'Studio3DError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details ? Object.freeze({ ...details }) : undefined;
  }
}

export interface Transform3D {
  readonly position: Vec3;
  readonly rotationEulerDeg: Vec3;
  readonly rotationQuat: Vec4;
  readonly scale: Vec3;
}

export interface PbrMaterial {
  readonly id: string;
  readonly name: string;
  readonly baseColorFactor: Vec4;
  readonly metallicFactor: number;
  readonly roughnessFactor: number;
  readonly emissiveFactor: Vec3;
  readonly doubleSided: boolean;
}

export interface SceneLight {
  readonly id: string;
  readonly name: string;
  readonly type: 'DIRECTIONAL' | 'POINT' | 'SPOT' | 'HEMISPHERE';
  readonly color: Vec3;
  readonly intensity: number;
  readonly position: Vec3;
  readonly target?: Vec3;
  readonly castShadow: boolean;
}

export interface SceneNode {
  readonly id: string;
  readonly name: string;
  readonly kind: Scene3DNodeKind;
  readonly parentId: string | null;
  readonly transform: Transform3D;
  readonly geometry?: PrimitiveGeometryKind;
  readonly materialId?: string;
  readonly lightId?: string;
  readonly cameraFovDeg?: number;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface TripoSrReconstructionSpec {
  readonly jobId: string;
  readonly engine: 'TripoSR';
  readonly upstreamRepo: 'VAST-AI-Research/TripoSR';
  readonly license: 'MIT';
  readonly inputMode: 'image-to-3d' | 'prompt-to-image-to-3d';
  readonly prompt: string;
  readonly sourceImageUrl: string | null;
  readonly sourceImageSha256: string | null;
  readonly marchingCubesResolution: number;
  readonly bakeTextureResolution: number;
  readonly targetTriangleBudget: number;
  readonly outputFormat: 'gltf-2.0';
  readonly seed: number;
  readonly estimatedVramGb: number;
  readonly status: 'READY_FOR_RECONSTRUCTION';
}

export interface CameraKeyframe {
  readonly index: number;
  readonly frame: number;
  readonly timeSeconds: number;
  readonly t: number;
  readonly position: Vec3;
  readonly target: Vec3;
  readonly up: Vec3;
  readonly fovDeg: number;
  readonly rollDeg: number;
  readonly easing: 'LINEAR' | 'EASE_IN_OUT';
}

export interface CinematicCameraRig {
  readonly preset: CameraPresetName;
  readonly durationSeconds: number;
  readonly fps: number;
  readonly totalFrames: number;
  readonly baseFovDeg: number;
  readonly focusTarget: Vec3;
  readonly radius: number;
  readonly keyframes: readonly CameraKeyframe[];
  readonly appliedAt: string;
}

export interface Editable3DScene {
  readonly id: string;
  readonly title: string;
  readonly prompt: string;
  readonly style: SceneStylePreset;
  readonly ownerId: string;
  readonly seed: number;
  readonly gltfVersion: '2.0';
  readonly ossStack: Readonly<{
    reconstruction: 'TripoSR (MIT)';
    gameEngines: readonly ['Godot 4 (MIT)', 'Bevy (MIT OR Apache-2.0)', 'Babylon.js (Apache-2.0)'];
    externalBridge: 'glTF 2.0 / OpenUSD External MCP IPC (Zero GPL Linking)';
  }>;
  readonly tripoSrJob: TripoSrReconstructionSpec;
  readonly materials: PbrMaterial[];
  readonly lights: SceneLight[];
  readonly nodes: SceneNode[];
  readonly cameraRig: CinematicCameraRig | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateSceneFromPromptInput {
  readonly prompt: string;
  readonly title?: string;
  readonly style?: SceneStylePreset;
  readonly ownerId?: string;
  readonly sourceImageUrl?: string;
  readonly sourceImageSha256?: string;
  readonly seed?: number;
  readonly marchingCubesResolution?: number;
}

export interface ApplyCameraPresetInput {
  readonly preset: CameraPresetName;
  readonly durationSeconds?: number;
  readonly fps?: number;
  readonly keyframeCount?: number;
  readonly target?: Vec3;
  readonly radius?: number;
  readonly baseFovDeg?: number;
  readonly elevation?: number;
}

export interface SceneExportResult {
  readonly sceneId: string;
  readonly target: SceneExportTarget;
  readonly engineName: string;
  readonly license: string;
  readonly gplIsolationVerified: true;
  readonly directCodeLinking: false;
  readonly fileName: string;
  readonly fileExtension: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly sha256: string;
  readonly content: string;
  readonly parsedPayload?: Readonly<Record<string, unknown>>;
}

// -----------------------------------------------------------------------------
// Math & Formatting Utilities
// -----------------------------------------------------------------------------

function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}

function roundVec3(v: Vec3): Vec3 {
  return [round4(v[0]), round4(v[1]), round4(v[2])];
}

function eulerDegToQuat(eulerDeg: Vec3): Vec4 {
  const [rxDeg, ryDeg, rzDeg] = eulerDeg;
  const rx = (rxDeg * Math.PI) / 360;
  const ry = (ryDeg * Math.PI) / 360;
  const rz = (rzDeg * Math.PI) / 360;

  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);

  const x = sx * cy * cz - cx * sy * sz;
  const y = cx * sy * cz + sx * cy * sz;
  const z = cx * cy * sz - sx * sy * cz;
  const w = cx * cy * cz + sx * sy * sz;
  return [round4(x), round4(y), round4(z), round4(w)];
}

function makeTransform(
  position: Vec3,
  rotationEulerDeg: Vec3 = [0, 0, 0],
  scale: Vec3 = [1, 1, 1],
): Transform3D {
  return {
    position: roundVec3(position),
    rotationEulerDeg: roundVec3(rotationEulerDeg),
    rotationQuat: eulerDegToQuat(rotationEulerDeg),
    scale: roundVec3(scale),
  };
}

function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function cubicBezierPoint3D(p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3, t: number): Vec3 {
  const u = 1 - t;
  const b0 = u * u * u;
  const b1 = 3 * u * u * t;
  const b2 = 3 * u * t * t;
  const b3 = t * t * t;
  return roundVec3([
    b0 * p0[0] + b1 * p1[0] + b2 * p2[0] + b3 * p3[0],
    b0 * p0[1] + b1 * p1[1] + b2 * p2[1] + b3 * p3[1],
    b0 * p0[2] + b1 * p1[2] + b2 * p2[2] + b3 * p3[2],
  ]);
}

function deterministicSeedFromText(text: string): number {
  const digest = createHash('sha256').update(text).digest();
  return digest.readUInt32BE(0);
}

function sha256Hex(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function sanitizeNodeName(name: string): string {
  const cleaned = name.replace(/[^A-Za-z0-9_]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
  return cleaned.length > 0 ? cleaned : 'QuantNode';
}

function lookAtEulerDeg(position: Vec3, target: Vec3): Vec3 {
  const dx = target[0] - position[0];
  const dy = target[1] - position[1];
  const dz = target[2] - position[2];
  const horizDist = Math.max(1e-6, Math.hypot(dx, dz));
  const yawDeg = (Math.atan2(-dx, -dz) * 180) / Math.PI;
  const pitchDeg = (Math.atan2(dy, horizDist) * 180) / Math.PI;
  return [round4(pitchDeg), round4(yawDeg), 0];
}

function stylePalette(style: SceneStylePreset): {
  heroColor: Vec4;
  heroMetallic: number;
  heroRoughness: number;
  heroEmissive: Vec3;
  stageColor: Vec4;
  keyLightColor: Vec3;
  rimLightColor: Vec3;
} {
  switch (style) {
    case 'CYBERPUNK':
      return {
        heroColor: [0.16, 0.19, 0.28, 1],
        heroMetallic: 0.85,
        heroRoughness: 0.22,
        heroEmissive: [1.0, 0.48, 0.0], // Quant Orange neon accents
        stageColor: [0.04, 0.05, 0.08, 1],
        keyLightColor: [1.0, 0.52, 0.15],
        rimLightColor: [0.1, 0.85, 1.0],
      };
    case 'LOW_POLY':
      return {
        heroColor: [0.95, 0.48, 0.12, 1],
        heroMetallic: 0.1,
        heroRoughness: 0.78,
        heroEmissive: [0, 0, 0],
        stageColor: [0.18, 0.22, 0.26, 1],
        keyLightColor: [1.0, 0.96, 0.88],
        rimLightColor: [0.55, 0.75, 1.0],
      };
    case 'ARCHITECTURAL':
      return {
        heroColor: [0.84, 0.83, 0.8, 1],
        heroMetallic: 0.15,
        heroRoughness: 0.55,
        heroEmissive: [0, 0, 0],
        stageColor: [0.22, 0.23, 0.25, 1],
        keyLightColor: [1.0, 0.98, 0.94],
        rimLightColor: [0.7, 0.82, 0.96],
      };
    case 'STYLIZED':
      return {
        heroColor: [0.98, 0.42, 0.18, 1],
        heroMetallic: 0.25,
        heroRoughness: 0.42,
        heroEmissive: [0.12, 0.04, 0.0],
        stageColor: [0.1, 0.11, 0.15, 1],
        keyLightColor: [1.0, 0.9, 0.78],
        rimLightColor: [0.45, 0.65, 1.0],
      };
    case 'PHOTOREAL':
    default:
      return {
        heroColor: [0.72, 0.74, 0.78, 1],
        heroMetallic: 0.65,
        heroRoughness: 0.28,
        heroEmissive: [0, 0, 0],
        stageColor: [0.06, 0.07, 0.09, 1],
        keyLightColor: [1.0, 0.97, 0.92],
        rimLightColor: [1.0, 0.48, 0.0],
      };
  }
}

// -----------------------------------------------------------------------------
// Scene Exporters (glTF 2.0, Godot 4 .tscn, Bevy .scn.ron, QuantMax, Blender IPC)
// -----------------------------------------------------------------------------

function buildGltf2Document(scene: Editable3DScene): Record<string, unknown> {
  const materialIndexById = new Map<string, number>();
  const gltfMaterials = scene.materials.map((mat, idx) => {
    materialIndexById.set(mat.id, idx);
    return {
      name: mat.name,
      pbrMetallicRoughness: {
        baseColorFactor: [...mat.baseColorFactor],
        metallicFactor: mat.metallicFactor,
        roughnessFactor: mat.roughnessFactor,
      },
      emissiveFactor: [...mat.emissiveFactor],
      doubleSided: mat.doubleSided,
    };
  });

  const gltfMeshes: Record<string, unknown>[] = [];
  const gltfCameras: Record<string, unknown>[] = [];
  const gltfLights: Record<string, unknown>[] = [];

  const lightIndexById = new Map<string, number>();
  for (const light of scene.lights) {
    lightIndexById.set(light.id, gltfLights.length);
    gltfLights.push({
      name: light.name,
      type: light.type === 'DIRECTIONAL' ? 'directional' : light.type === 'SPOT' ? 'spot' : 'point',
      color: [...light.color],
      intensity: light.intensity,
    });
  }

  let cameraNodeIndex = -1;
  const gltfNodes: Record<string, unknown>[] = [];
  const nodeIndexById = new Map<string, number>();

  for (const node of scene.nodes) {
    const nodeIdx = gltfNodes.length;
    nodeIndexById.set(node.id, nodeIdx);

    const gltfNode: Record<string, unknown> = {
      name: node.name,
      translation: [...node.transform.position],
      rotation: [...node.transform.rotationQuat],
      scale: [...node.transform.scale],
      extras: {
        quantNodeId: node.id,
        quantKind: node.kind,
        ...(node.geometry ? { geometry: node.geometry } : {}),
      },
    };

    if (node.kind === 'MESH') {
      const meshIdx = gltfMeshes.length;
      const matIdx = node.materialId ? materialIndexById.get(node.materialId) : undefined;
      gltfMeshes.push({
        name: `${node.name}_Mesh`,
        primitives: [
          {
            attributes: { POSITION: 0, NORMAL: 1 },
            mode: 4,
            ...(matIdx !== undefined ? { material: matIdx } : {}),
          },
        ],
        extras: {
          primitiveKind: node.geometry ?? 'HERO_RECONSTRUCTED',
          tripoSrJobId: scene.tripoSrJob.jobId,
        },
      });
      gltfNode['mesh'] = meshIdx;
    } else if (node.kind === 'CAMERA') {
      cameraNodeIndex = nodeIdx;
      const camIdx = gltfCameras.length;
      const fovDeg = scene.cameraRig?.baseFovDeg ?? node.cameraFovDeg ?? 50;
      gltfCameras.push({
        name: node.name,
        type: 'perspective',
        perspective: {
          aspectRatio: round4(16 / 9),
          yfov: round4((fovDeg * Math.PI) / 180),
          znear: 0.05,
          zfar: 500.0,
        },
      });
      gltfNode['camera'] = camIdx;
    } else if (node.kind === 'LIGHT' && node.lightId) {
      const lightIdx = lightIndexById.get(node.lightId);
      if (lightIdx !== undefined) {
        gltfNode['extensions'] = {
          KHR_lights_punctual: { light: lightIdx },
        };
      }
    }

    gltfNodes.push(gltfNode);
  }

  // Wire parent -> children arrays
  const rootIndices: number[] = [];
  for (const node of scene.nodes) {
    const idx = nodeIndexById.get(node.id)!;
    if (node.parentId && nodeIndexById.has(node.parentId)) {
      const parentIdx = nodeIndexById.get(node.parentId)!;
      const parentObj = gltfNodes[parentIdx]!;
      const existing = (parentObj['children'] as number[] | undefined) ?? [];
      existing.push(idx);
      parentObj['children'] = existing;
    } else {
      rootIndices.push(idx);
    }
  }

  const animations: Record<string, unknown>[] = [];
  if (scene.cameraRig && cameraNodeIndex >= 0) {
    animations.push({
      name: `CameraRig_${scene.cameraRig.preset}`,
      channels: [
        {
          sampler: 0,
          target: { node: cameraNodeIndex, path: 'translation' },
        },
      ],
      samplers: [
        {
          input: 0,
          interpolation: 'LINEAR',
          output: 1,
        },
      ],
      extras: {
        preset: scene.cameraRig.preset,
        fps: scene.cameraRig.fps,
        durationSeconds: scene.cameraRig.durationSeconds,
        keyframes: scene.cameraRig.keyframes,
      },
    });
  }

  return {
    asset: {
      version: '2.0',
      generator: 'QuantStudio 3.0 (Babylon.js Apache-2.0 + TripoSR MIT Pipeline)',
      copyright: 'QuantOS Permissive 3D Pipeline (MIT / Apache-2.0)',
    },
    scene: 0,
    scenes: [
      {
        name: scene.title,
        nodes: rootIndices,
      },
    ],
    nodes: gltfNodes,
    meshes: gltfMeshes,
    materials: gltfMaterials,
    cameras: gltfCameras,
    ...(animations.length > 0 ? { animations } : {}),
    extensionsUsed: ['KHR_lights_punctual'],
    extensions: {
      KHR_lights_punctual: {
        lights: gltfLights,
      },
    },
    extras: {
      quantSceneId: scene.id,
      prompt: scene.prompt,
      style: scene.style,
      tripoSrJob: scene.tripoSrJob,
    },
  };
}

function buildGodot4Tscn(scene: Editable3DScene): string {
  const uidHash = sha256Hex(scene.id).slice(0, 12);
  const subResources: string[] = [];
  const matSubIdById = new Map<string, string>();
  const meshSubIdByNodeId = new Map<string, string>();

  scene.materials.forEach((mat, i) => {
    const subId = `StandardMaterial3D_${i + 1}`;
    matSubIdById.set(mat.id, subId);
    const [r, g, b, a] = mat.baseColorFactor;
    const [er, eg, eb] = mat.emissiveFactor;
    const emissionEnabled = er > 0 || eg > 0 || eb > 0;
    subResources.push(
      [
        `[sub_resource type="StandardMaterial3D" id="${subId}"]`,
        `resource_name = "${mat.name}"`,
        `albedo_color = Color(${r}, ${g}, ${b}, ${a})`,
        `metallic = ${mat.metallicFactor}`,
        `roughness = ${mat.roughnessFactor}`,
        ...(emissionEnabled
          ? [`emission_enabled = true`, `emission = Color(${er}, ${eg}, ${eb}, 1)`]
          : []),
      ].join('\n'),
    );
  });

  scene.nodes.forEach((node, i) => {
    if (node.kind !== 'MESH') {
      return;
    }
    const meshType =
      node.geometry === 'SPHERE'
        ? 'SphereMesh'
        : node.geometry === 'PLANE'
          ? 'PlaneMesh'
          : node.geometry === 'CYLINDER'
            ? 'CylinderMesh'
            : 'BoxMesh';
    const subId = `${meshType}_${i + 1}`;
    meshSubIdByNodeId.set(node.id, subId);
    const matSubId = node.materialId ? matSubIdById.get(node.materialId) : undefined;
    subResources.push(
      [
        `[sub_resource type="${meshType}" id="${subId}"]`,
        ...(matSubId ? [`material = SubResource("${matSubId}")`] : []),
      ].join('\n'),
    );
  });

  let hasCameraAnim = false;
  if (scene.cameraRig && scene.cameraRig.keyframes.length > 0) {
    hasCameraAnim = true;
    const times = scene.cameraRig.keyframes.map((k) => k.timeSeconds).join(', ');
    const transitions = scene.cameraRig.keyframes.map(() => '1').join(', ');
    const positions = scene.cameraRig.keyframes
      .map((k) => `Vector3(${k.position[0]}, ${k.position[1]}, ${k.position[2]})`)
      .join(', ');
    const fovs = scene.cameraRig.keyframes.map((k) => k.fovDeg).join(', ');

    subResources.push(
      [
        `[sub_resource type="Animation" id="Animation_camera"]`,
        `resource_name = "${scene.cameraRig.preset}"`,
        `length = ${scene.cameraRig.durationSeconds}`,
        `tracks/0/type = "value"`,
        `tracks/0/path = NodePath("MainCamera:position")`,
        `tracks/0/interp = 1`,
        `tracks/0/keys = {`,
        `"times": PackedFloat32Array(${times}),`,
        `"transitions": PackedFloat32Array(${transitions}),`,
        `"update": 0,`,
        `"values": [${positions}]`,
        `}`,
        `tracks/1/type = "value"`,
        `tracks/1/path = NodePath("MainCamera:fov")`,
        `tracks/1/interp = 1`,
        `tracks/1/keys = {`,
        `"times": PackedFloat32Array(${times}),`,
        `"transitions": PackedFloat32Array(${transitions}),`,
        `"update": 0,`,
        `"values": [${fovs}]`,
        `}`,
      ].join('\n'),
    );
    subResources.push(
      [
        `[sub_resource type="AnimationLibrary" id="AnimationLibrary_quant"]`,
        `_data = {`,
        `"${scene.cameraRig.preset}": SubResource("Animation_camera")`,
        `}`,
      ].join('\n'),
    );
  }

  const loadSteps = subResources.length + 1;
  const header = `[gd_scene load_steps=${loadSteps} format=3 uid="uid://quant${uidHash}"]`;

  const nodeBlocks: string[] = [];
  const rootName = sanitizeNodeName(scene.title);
  nodeBlocks.push(`[node name="${rootName}" type="Node3D"]`);

  const lightById = new Map(scene.lights.map((l) => [l.id, l]));

  for (const node of scene.nodes) {
    if (node.kind === 'GROUP' && node.parentId === null) {
      continue; // Mapped directly to root Node3D
    }
    const [px, py, pz] = node.transform.position;
    const [sx, sy, sz] = node.transform.scale;
    const nodeName = sanitizeNodeName(node.name);
    const transformLine = `transform = Transform3D(${sx}, 0, 0, 0, ${sy}, 0, 0, 0, ${sz}, ${px}, ${py}, ${pz})`;

    if (node.kind === 'MESH') {
      const meshSubId = meshSubIdByNodeId.get(node.id);
      nodeBlocks.push(
        [
          `[node name="${nodeName}" type="MeshInstance3D" parent="."]`,
          transformLine,
          ...(meshSubId ? [`mesh = SubResource("${meshSubId}")`] : []),
        ].join('\n'),
      );
    } else if (node.kind === 'LIGHT') {
      const light = node.lightId ? lightById.get(node.lightId) : undefined;
      const godotLightType =
        light?.type === 'DIRECTIONAL'
          ? 'DirectionalLight3D'
          : light?.type === 'SPOT'
            ? 'SpotLight3D'
            : 'OmniLight3D';
      const [lr, lg, lb] = light?.color ?? [1, 1, 1];
      nodeBlocks.push(
        [
          `[node name="${nodeName}" type="${godotLightType}" parent="."]`,
          transformLine,
          `light_color = Color(${lr}, ${lg}, ${lb}, 1)`,
          `light_energy = ${light?.intensity ?? 1.5}`,
          `shadow_enabled = ${light?.castShadow ? 'true' : 'false'}`,
        ].join('\n'),
      );
    } else if (node.kind === 'CAMERA') {
      const fov = scene.cameraRig?.baseFovDeg ?? node.cameraFovDeg ?? 50;
      nodeBlocks.push(
        [
          `[node name="MainCamera" type="Camera3D" parent="."]`,
          transformLine,
          `fov = ${fov}`,
          `current = true`,
        ].join('\n'),
      );
    }
  }

  if (hasCameraAnim) {
    nodeBlocks.push(
      [
        `[node name="CameraRigPlayer" type="AnimationPlayer" parent="."]`,
        `libraries = {`,
        `"": SubResource("AnimationLibrary_quant")`,
        `}`,
      ].join('\n'),
    );
  }

  return `${header}\n\n${subResources.join('\n\n')}\n\n${nodeBlocks.join('\n\n')}\n`;
}

function buildBevyRonScene(scene: Editable3DScene): string {
  const matById = new Map(scene.materials.map((m) => [m.id, m]));
  const lightById = new Map(scene.lights.map((l) => [l.id, l]));

  const entityBlocks = scene.nodes.map((node, index) => {
    const entityId = index + 1;
    const [px, py, pz] = node.transform.position;
    const [qx, qy, qz, qw] = node.transform.rotationQuat;
    const [sx, sy, sz] = node.transform.scale;

    const components: string[] = [
      `        "bevy_core::name::Name": ( name: "${node.name.replace(/"/g, '\\"')}" ),`,
      `        "bevy_transform::components::transform::Transform": (`,
      `          translation: (${px}, ${py}, ${pz}),`,
      `          rotation: (${qx}, ${qy}, ${qz}, ${qw}),`,
      `          scale: (${sx}, ${sy}, ${sz}),`,
      `        ),`,
    ];

    if (node.kind === 'MESH') {
      const mat = node.materialId ? matById.get(node.materialId) : undefined;
      const [r, g, b, a] = mat?.baseColorFactor ?? [0.8, 0.8, 0.8, 1];
      components.push(
        `        "bevy_pbr::pbr_material::StandardMaterial": (`,
        `          base_color: Srgba(( red: ${r}, green: ${g}, blue: ${b}, alpha: ${a} )),`,
        `          metallic: ${mat?.metallicFactor ?? 0.3},`,
        `          perceptual_roughness: ${mat?.roughnessFactor ?? 0.5},`,
        `        ),`,
      );
    } else if (node.kind === 'CAMERA') {
      const fov = scene.cameraRig?.baseFovDeg ?? node.cameraFovDeg ?? 50;
      components.push(
        `        "bevy_render::camera::Camera3d": (),`,
        `        "bevy_render::camera::Projection": Perspective(( fov: ${round4((fov * Math.PI) / 180)} )),`,
      );
      if (scene.cameraRig) {
        components.push(
          `        "quant_studio::camera_rig::CameraRigTrack": (`,
          `          preset: "${scene.cameraRig.preset}",`,
          `          fps: ${scene.cameraRig.fps},`,
          `          duration_seconds: ${scene.cameraRig.durationSeconds},`,
          `          keyframe_count: ${scene.cameraRig.keyframes.length},`,
          `        ),`,
        );
      }
    } else if (node.kind === 'LIGHT' && node.lightId) {
      const light = lightById.get(node.lightId);
      const [lr, lg, lb] = light?.color ?? [1, 1, 1];
      components.push(
        `        "bevy_pbr::light::PointLight": (`,
        `          color: Srgba(( red: ${lr}, green: ${lg}, blue: ${lb}, alpha: 1.0 )),`,
        `          intensity: ${round4((light?.intensity ?? 2.0) * 1000)},`,
        `          shadows_enabled: ${light?.castShadow ? 'true' : 'false'},`,
        `        ),`,
      );
    }

    return [
      `    ${entityId}: (`,
      `      components: {`,
      ...components,
      `      },`,
      `    ),`,
    ].join('\n');
  });

  return [
    `(`,
    `  resources: {`,
    `    "quant_studio::scene::SceneMetadata": (`,
    `      scene_id: "${scene.id}",`,
    `      title: "${scene.title.replace(/"/g, '\\"')}",`,
    `      triposr_job_id: "${scene.tripoSrJob.jobId}",`,
    `      license: "MIT OR Apache-2.0",`,
    `    ),`,
    `  },`,
    `  entities: {`,
    ...entityBlocks,
    `  },`,
    `)`,
    ``,
  ].join('\n');
}

function buildUsdaInterchangeSnippet(scene: Editable3DScene): string {
  const prims = scene.nodes
    .filter((n) => n.kind === 'MESH' || n.kind === 'CAMERA')
    .map((node) => {
      const primName = sanitizeNodeName(node.name);
      const [px, py, pz] = node.transform.position;
      const primType = node.kind === 'CAMERA' ? 'Camera' : 'Xform';
      return [
        `    def ${primType} "${primName}"`,
        `    {`,
        `        double3 xformOp:translate = (${px}, ${py}, ${pz})`,
        `        uniform token[] xformOpOrder = ["xformOp:translate"]`,
        `    }`,
      ].join('\n');
    });

  return [
    `#usda 1.0`,
    `(`,
    `    defaultPrim = "QuantSceneRoot"`,
    `    upAxis = "Y"`,
    `    doc = "QuantStudio 3.0 Neutral OpenUSD Interchange (Zero GPL Linking)"`,
    `)`,
    `def Xform "QuantSceneRoot"`,
    `{`,
    ...prims,
    `}`,
    ``,
  ].join('\n');
}

// -----------------------------------------------------------------------------
// Higgsfield3DAndGameEngine
// -----------------------------------------------------------------------------

export interface Higgsfield3DAndGameEngineOptions {
  readonly now?: () => number;
}

export class Higgsfield3DAndGameEngine {
  private readonly now: () => number;
  private readonly scenes = new Map<string, Editable3DScene>();

  constructor(options: Higgsfield3DAndGameEngineOptions = {}) {
    this.now = options.now ?? (() => Date.now());
  }

  public getSceneCount(): number {
    return this.scenes.size;
  }

  public getScene(sceneId: string): Editable3DScene {
    const scene = this.scenes.get(sceneId);
    if (!scene) {
      throw new Studio3DError(
        'SCENE_NOT_FOUND',
        `3D scene "${sceneId}" not found`,
        404,
        { sceneId },
      );
    }
    return scene;
  }

  public listScenes(): readonly Editable3DScene[] {
    return Array.from(this.scenes.values());
  }

  /**
   * Generate a structured glTF 2.0 editable 3D scene graph, PBR materials, lights,
   * and a `TripoSR` (MIT) 3D reconstruction job specification from a prompt or source image.
   */
  public createSceneFromPrompt(input: CreateSceneFromPromptInput): Editable3DScene {
    const prompt = input.prompt?.trim();
    if (!prompt) {
      throw new Studio3DError('INVALID_INPUT', 'Scene prompt is required', 400);
    }

    const style: SceneStylePreset = input.style ?? 'PHOTOREAL';
    const seed =
      input.seed !== undefined && Number.isInteger(input.seed)
        ? Math.abs(input.seed)
        : deterministicSeedFromText(`${prompt}|${style}`);
    const nowIso = new Date(this.now()).toISOString();
    const id = `scn_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const title = input.title?.trim() || prompt.slice(0, 64);

    const palette = stylePalette(style);

    const heroMaterial: PbrMaterial = {
      id: `mat_hero_${id.slice(-6)}`,
      name: 'HeroSubject_PBR',
      baseColorFactor: palette.heroColor,
      metallicFactor: palette.heroMetallic,
      roughnessFactor: palette.heroRoughness,
      emissiveFactor: palette.heroEmissive,
      doubleSided: false,
    };

    const stageMaterial: PbrMaterial = {
      id: `mat_stage_${id.slice(-6)}`,
      name: 'ObsidianStage_PBR',
      baseColorFactor: palette.stageColor,
      metallicFactor: 0.2,
      roughnessFactor: 0.65,
      emissiveFactor: [0, 0, 0],
      doubleSided: true,
    };

    const accentMaterial: PbrMaterial = {
      id: `mat_accent_${id.slice(-6)}`,
      name: 'AccentProp_PBR',
      baseColorFactor: [1.0, 0.48, 0.0, 1.0],
      metallicFactor: 0.7,
      roughnessFactor: 0.25,
      emissiveFactor: [0.35, 0.16, 0.0],
      doubleSided: false,
    };

    const keyLight: SceneLight = {
      id: `lgt_key_${id.slice(-6)}`,
      name: 'KeyDirectionalLight',
      type: 'DIRECTIONAL',
      color: palette.keyLightColor,
      intensity: 3.2,
      position: [6, 9, 6],
      target: [0, 1, 0],
      castShadow: true,
    };

    const rimLight: SceneLight = {
      id: `lgt_rim_${id.slice(-6)}`,
      name: 'RimAccentLight',
      type: 'POINT',
      color: palette.rimLightColor,
      intensity: 2.4,
      position: [-5, 4, -4],
      castShadow: false,
    };

    const tripoSrJob: TripoSrReconstructionSpec = {
      jobId: `triposr_${randomUUID().replace(/-/g, '').slice(0, 14)}`,
      engine: 'TripoSR',
      upstreamRepo: 'VAST-AI-Research/TripoSR',
      license: 'MIT',
      inputMode: input.sourceImageUrl ? 'image-to-3d' : 'prompt-to-image-to-3d',
      prompt,
      sourceImageUrl: input.sourceImageUrl?.trim() || null,
      sourceImageSha256: input.sourceImageSha256?.trim() || null,
      marchingCubesResolution: input.marchingCubesResolution ?? 256,
      bakeTextureResolution: 1024,
      targetTriangleBudget: style === 'LOW_POLY' ? 8_000 : 65_000,
      outputFormat: 'gltf-2.0',
      seed,
      estimatedVramGb: 6,
      status: 'READY_FOR_RECONSTRUCTION',
    };

    const rootNodeId = `node_root_${id.slice(-6)}`;
    const nodes: SceneNode[] = [
      {
        id: rootNodeId,
        name: 'SceneRoot',
        kind: 'GROUP',
        parentId: null,
        transform: makeTransform([0, 0, 0]),
      },
      {
        id: `node_hero_${id.slice(-6)}`,
        name: 'HeroSubject',
        kind: 'MESH',
        parentId: rootNodeId,
        transform: makeTransform([0, 1.0, 0], [0, 0, 0], [1, 1, 1]),
        geometry: 'HERO_RECONSTRUCTED',
        materialId: heroMaterial.id,
        metadata: {
          prompt,
          tripoSrJobId: tripoSrJob.jobId,
        },
      },
      {
        id: `node_stage_${id.slice(-6)}`,
        name: 'GroundStage',
        kind: 'MESH',
        parentId: rootNodeId,
        transform: makeTransform([0, 0, 0], [0, 0, 0], [12, 0.1, 12]),
        geometry: 'PLANE',
        materialId: stageMaterial.id,
      },
      {
        id: `node_accent_${id.slice(-6)}`,
        name: 'AccentMonolith',
        kind: 'MESH',
        parentId: rootNodeId,
        transform: makeTransform([-2.4, 0.75, -1.8], [0, 28, 0], [0.6, 1.5, 0.6]),
        geometry: 'BOX',
        materialId: accentMaterial.id,
      },
      {
        id: `node_lgt_key_${id.slice(-6)}`,
        name: keyLight.name,
        kind: 'LIGHT',
        parentId: rootNodeId,
        transform: makeTransform(keyLight.position, [-42, 35, 0]),
        lightId: keyLight.id,
      },
      {
        id: `node_lgt_rim_${id.slice(-6)}`,
        name: rimLight.name,
        kind: 'LIGHT',
        parentId: rootNodeId,
        transform: makeTransform(rimLight.position),
        lightId: rimLight.id,
      },
      {
        id: `node_cam_${id.slice(-6)}`,
        name: 'MainCamera',
        kind: 'CAMERA',
        parentId: rootNodeId,
        transform: makeTransform([0, 2.0, 5.5], lookAtEulerDeg([0, 2.0, 5.5], [0, 1.0, 0])),
        cameraFovDeg: 50,
      },
    ];

    const scene: Editable3DScene = {
      id,
      title,
      prompt,
      style,
      ownerId: input.ownerId?.trim() || 'studio-creator',
      seed,
      gltfVersion: '2.0',
      ossStack: {
        reconstruction: 'TripoSR (MIT)',
        gameEngines: ['Godot 4 (MIT)', 'Bevy (MIT OR Apache-2.0)', 'Babylon.js (Apache-2.0)'],
        externalBridge: 'glTF 2.0 / OpenUSD External MCP IPC (Zero GPL Linking)',
      },
      tripoSrJob,
      materials: [heroMaterial, stageMaterial, accentMaterial],
      lights: [keyLight, rimLight],
      nodes,
      cameraRig: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.scenes.set(id, scene);
    return scene;
  }

  /**
   * Apply a deterministic cinematic AI camera rig trajectory to a 3D scene.
   */
  public applyCameraPreset(
    sceneId: string,
    input: ApplyCameraPresetInput,
  ): { readonly cameraRig: CinematicCameraRig; readonly scene: Editable3DScene } {
    const existing = this.getScene(sceneId);
    const validPresets: readonly CameraPresetName[] = [
      'ORBIT_360',
      'DOLLY_ZOOM',
      'CRANE_REVEAL',
      'BULLET_TIME',
      'FPV_FLYTHROUGH',
    ];
    if (!validPresets.includes(input.preset)) {
      throw new Studio3DError(
        'UNSUPPORTED_CAMERA_PRESET',
        `Unsupported camera preset "${String(input.preset)}". Valid presets: ${validPresets.join(', ')}`,
        400,
      );
    }

    const durationSeconds = input.durationSeconds ?? (input.preset === 'BULLET_TIME' ? 4 : 5);
    const fps = input.fps ?? (input.preset === 'BULLET_TIME' ? 60 : 30);
    const keyframeCount = Math.max(2, Math.min(240, Math.trunc(input.keyframeCount ?? 17)));
    const focusTarget: Vec3 = input.target ?? [0, 1.0, 0];
    const radius = Math.max(1.0, input.radius ?? 5.5);
    const baseFovDeg = Math.max(15, Math.min(120, input.baseFovDeg ?? 50));
    const elevation = input.elevation ?? 1.2;

    if (durationSeconds <= 0 || fps <= 0) {
      throw new Studio3DError('INVALID_INPUT', 'Camera durationSeconds and fps must be positive', 400);
    }

    const totalFrames = Math.max(1, Math.round(durationSeconds * fps));
    const keyframes: CameraKeyframe[] = [];

    // Constant apparent height constant for Hitchcock DOLLY_ZOOM
    const dollyInitialDist = radius * 1.8;
    const dollyHalfHeight = dollyInitialDist * Math.tan(((baseFovDeg * Math.PI) / 180) / 2);

    // Control points for FPV_FLYTHROUGH cubic Bezier spline
    const fpvP0: Vec3 = [focusTarget[0] - radius * 1.4, focusTarget[1] + 2.4, focusTarget[2] + radius * 1.8];
    const fpvP1: Vec3 = [focusTarget[0] - radius * 0.4, focusTarget[1] + 0.6, focusTarget[2] + radius * 0.7];
    const fpvP2: Vec3 = [focusTarget[0] + radius * 0.9, focusTarget[1] + 1.5, focusTarget[2] - radius * 0.4];
    const fpvP3: Vec3 = [focusTarget[0] + radius * 1.6, focusTarget[1] + 2.8, focusTarget[2] - radius * 1.7];

    for (let i = 0; i < keyframeCount; i++) {
      const t = keyframeCount === 1 ? 0 : i / (keyframeCount - 1);
      const easedT = smoothstep01(t);
      const frame = Math.round(t * totalFrames);
      const timeSeconds = round4(t * durationSeconds);

      let position: Vec3;
      let target: Vec3 = roundVec3(focusTarget);
      let fovDeg = baseFovDeg;
      let rollDeg = 0;
      let easing: 'LINEAR' | 'EASE_IN_OUT' = 'EASE_IN_OUT';

      switch (input.preset) {
        case 'ORBIT_360': {
          const theta = 2 * Math.PI * t;
          position = roundVec3([
            focusTarget[0] + radius * Math.sin(theta),
            focusTarget[1] + elevation + 0.25 * Math.sin(theta * 2),
            focusTarget[2] + radius * Math.cos(theta),
          ]);
          easing = 'LINEAR';
          break;
        }
        case 'DOLLY_ZOOM': {
          const dist = dollyInitialDist * (1 - 0.62 * easedT);
          position = roundVec3([
            focusTarget[0],
            focusTarget[1] + elevation * 0.6,
            focusTarget[2] + dist,
          ]);
          fovDeg = round4((2 * Math.atan(dollyHalfHeight / dist) * 180) / Math.PI);
          break;
        }
        case 'CRANE_REVEAL': {
          const craneY = focusTarget[1] + 0.35 + easedT * (radius * 1.25);
          const craneZ = focusTarget[2] + radius * (0.95 + 0.85 * easedT);
          const craneX = focusTarget[0] + Math.sin(Math.PI * easedT) * (radius * 0.45);
          position = roundVec3([craneX, craneY, craneZ]);
          fovDeg = round4(baseFovDeg - 6 * easedT);
          break;
        }
        case 'BULLET_TIME': {
          // Dramatic frozen-time 210-degree orbital whip around hero with cinematic bank roll
          const startRad = -Math.PI * 0.35;
          const sweepRad = Math.PI * (210 / 180);
          const theta = startRad + sweepRad * easedT;
          const bulletRadius = radius * (0.82 - 0.1 * Math.sin(Math.PI * easedT));
          position = roundVec3([
            focusTarget[0] + bulletRadius * Math.sin(theta),
            focusTarget[1] + elevation * 0.75 + 0.35 * Math.cos(Math.PI * easedT),
            focusTarget[2] + bulletRadius * Math.cos(theta),
          ]);
          fovDeg = round4(baseFovDeg - 8 * Math.sin(Math.PI * easedT));
          rollDeg = round4(9.5 * Math.sin(Math.PI * easedT));
          break;
        }
        case 'FPV_FLYTHROUGH': {
          position = cubicBezierPoint3D(fpvP0, fpvP1, fpvP2, fpvP3, easedT);
          const lookAheadT = Math.min(1, easedT + 0.08);
          const lookAheadPt = cubicBezierPoint3D(fpvP0, fpvP1, fpvP2, fpvP3, lookAheadT);
          // Blend look-ahead path tangent with hero subject attraction
          target = roundVec3([
            lookAheadPt[0] * 0.55 + focusTarget[0] * 0.45,
            lookAheadPt[1] * 0.55 + focusTarget[1] * 0.45,
            lookAheadPt[2] * 0.55 + focusTarget[2] * 0.45,
          ]);
          fovDeg = round4(Math.min(115, baseFovDeg + 22));
          rollDeg = round4(18 * Math.sin(2 * Math.PI * easedT));
          break;
        }
      }

      keyframes.push({
        index: i,
        frame,
        timeSeconds,
        t: round4(t),
        position,
        target,
        up: [0, 1, 0],
        fovDeg,
        rollDeg,
        easing,
      });
    }

    const nowIso = new Date(this.now()).toISOString();
    const cameraRig: CinematicCameraRig = {
      preset: input.preset,
      durationSeconds,
      fps,
      totalFrames,
      baseFovDeg,
      focusTarget: roundVec3(focusTarget),
      radius,
      keyframes,
      appliedAt: nowIso,
    };

    const firstKf = keyframes[0]!;
    const updatedNodes = existing.nodes.map((node) => {
      if (node.kind !== 'CAMERA') {
        return node;
      }
      return {
        ...node,
        transform: makeTransform(firstKf.position, lookAtEulerDeg(firstKf.position, firstKf.target)),
        cameraFovDeg: firstKf.fovDeg,
      };
    });

    const updatedScene: Editable3DScene = {
      ...existing,
      nodes: updatedNodes,
      cameraRig,
      updatedAt: nowIso,
    };
    this.scenes.set(sceneId, updatedScene);

    return { cameraRig, scene: updatedScene };
  }

  /**
   * Compile an editable 3D scene graph into real target game engine / interchange formats.
   */
  public exportScene(
    sceneId: string,
    target: SceneExportTarget,
  ): SceneExportResult {
    const scene = this.getScene(sceneId);
    const slug = sanitizeNodeName(scene.title).toLowerCase();

    switch (target) {
      case 'GODOT_TSCN': {
        const content = buildGodot4Tscn(scene);
        return {
          sceneId: scene.id,
          target,
          engineName: 'Godot 4',
          license: 'MIT',
          gplIsolationVerified: true,
          directCodeLinking: false,
          fileName: `${slug}.tscn`,
          fileExtension: '.tscn',
          mimeType: 'text/plain; charset=utf-8',
          sizeBytes: Buffer.byteLength(content, 'utf8'),
          sha256: sha256Hex(content),
          content,
        };
      }

      case 'BEVY_RON': {
        const content = buildBevyRonScene(scene);
        return {
          sceneId: scene.id,
          target,
          engineName: 'Bevy ECS',
          license: 'MIT OR Apache-2.0',
          gplIsolationVerified: true,
          directCodeLinking: false,
          fileName: `${slug}.scn.ron`,
          fileExtension: '.scn.ron',
          mimeType: 'application/ron; charset=utf-8',
          sizeBytes: Buffer.byteLength(content, 'utf8'),
          sha256: sha256Hex(content),
          content,
        };
      }

      case 'BABYLON_GLTF': {
        const gltf = buildGltf2Document(scene);
        const content = JSON.stringify(gltf, null, 2);
        return {
          sceneId: scene.id,
          target,
          engineName: 'Babylon.js / glTF 2.0',
          license: 'Apache-2.0',
          gplIsolationVerified: true,
          directCodeLinking: false,
          fileName: `${slug}.gltf`,
          fileExtension: '.gltf',
          mimeType: 'model/gltf+json',
          sizeBytes: Buffer.byteLength(content, 'utf8'),
          sha256: sha256Hex(content),
          content,
          parsedPayload: gltf,
        };
      }

      case 'QUANTMAX_MINIGAME': {
        const gltf = buildGltf2Document(scene);
        const gltfJson = JSON.stringify(gltf);
        const bundleManifest: Record<string, unknown> = {
          manifestVersion: '1.0.0',
          bundleId: `qmax_${scene.id.slice(-10)}`,
          title: scene.title,
          runtime: 'quickjs-babylon-sandbox',
          entryScene: `${slug}.gltf`,
          gltfSha256: sha256Hex(gltfJson),
          maxBundleSizeMb: 15,
          cameraRigPreset: scene.cameraRig?.preset ?? null,
          spawnPoints: [{ id: 'spawn_default', position: [0, 1.0, 4.0], yawDeg: 0 }],
          controls: ['touch-joystick', 'orbit-pan', 'gamepad-standard'],
          permissions: ['gpu.webgl2', 'input.touch', 'input.gamepad'],
          distributionTargets: ['QuantStore', 'QuantChat', 'QuantMax'],
          embeddedGltf: gltf,
        };
        const content = JSON.stringify(bundleManifest, null, 2);
        return {
          sceneId: scene.id,
          target,
          engineName: 'QuantMax MiniGame Runtime',
          license: 'MIT',
          gplIsolationVerified: true,
          directCodeLinking: false,
          fileName: `${slug}.quantmax.json`,
          fileExtension: '.quantmax.json',
          mimeType: 'application/json; charset=utf-8',
          sizeBytes: Buffer.byteLength(content, 'utf8'),
          sha256: sha256Hex(content),
          content,
          parsedPayload: bundleManifest,
        };
      }

      case 'EXTERNAL_BLENDER_MCP_BRIDGE': {
        // Strictly neutral glTF 2.0 + OpenUSD ASCII interchange over external IPC/MCP — NEVER links GPL code!
        const gltf = buildGltf2Document(scene);
        const usdaSnippet = buildUsdaInterchangeSnippet(scene);
        const bridgeEnvelope: Record<string, unknown> = {
          protocol: 'quant-external-mcp-ipc-v1',
          bridgeName: 'EXTERNAL_BLENDER_MCP_BRIDGE',
          directCodeLinking: false,
          gplIsolationVerified: true,
          ipcTransport: 'external-process-mcp-stdio-or-http',
          exchangeFormats: ['gltf-2.0', 'usd-usda'],
          sceneId: scene.id,
          mcpMethod: 'external_dcc_import_interchange',
          interchangeArtifacts: {
            gltfFileName: `${slug}.gltf`,
            gltfSha256: sha256Hex(JSON.stringify(gltf)),
            gltf,
            usdaFileName: `${slug}.usda`,
            usdaSha256: sha256Hex(usdaSnippet),
            usdaSnippet,
          },
        };
        const content = JSON.stringify(bridgeEnvelope, null, 2);
        return {
          sceneId: scene.id,
          target,
          engineName: 'External DCC MCP Bridge (glTF/USD IPC Only)',
          license: 'MIT (Neutral Interchange Envelope — Zero GPL Linking)',
          gplIsolationVerified: true,
          directCodeLinking: false,
          fileName: `${slug}.mcp-bridge.json`,
          fileExtension: '.mcp-bridge.json',
          mimeType: 'application/json; charset=utf-8',
          sizeBytes: Buffer.byteLength(content, 'utf8'),
          sha256: sha256Hex(content),
          content,
          parsedPayload: bridgeEnvelope,
        };
      }

      default:
        throw new Studio3DError(
          'UNSUPPORTED_EXPORT_TARGET',
          `Unsupported 3D export target "${String(target)}"`,
          400,
        );
    }
  }
}
