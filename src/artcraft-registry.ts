/**
 * QuantStudio (QuantCooks) — Creative Engine Registry (`CreativeEngineRegistry`)
 *
 * Governs all 10 permissive Rust/WASM core creative engines plus procedural node-graph
 * (`Graphite`, MIT OR Apache-2.0) and non-linear web timeline UI (`OpenCut`, MIT):
 *   1. Quant Photo      — Raster photo editing & HDR compositing
 *   2. Quant Light      — Non-destructive RAW catalog & color grading
 *   3. Quant Vector     — Bezier vector illustration & typography
 *   4. Quant Film       — Non-linear video compositing & timeline core
 *   5. Quant Motion     — Node/layer motion graphics & VFX compositing
 *   6. Quant Sound      — Multi-track audio DAW & DSP mastering
 *   7. Quant Design     — Collaborative UI/UX layout & design systems
 *   8. Quant Publish    — Multi-page print/PDF/EPUB desktop publishing
 *   9. Quant CAD        — Parametric 2D/3D CAD modeling (STEP/IGES/DXF/STL)
 *  10. Quant Animate    — 2D skeletal & frame-by-frame animation
 *  11. Quant Procedural — Procedural 2D vector/raster node graph (`Graphite`)
 *  12. Quant Cut        — Multi-track browser-first timeline editor (`OpenCut`)
 *
 * Security & Legal Invariants:
 *  - ZERO leaked upstream trademarks in any user-facing title/UI string (runtime fail-closed)
 *  - Strictly permissive SPDX license firewall (blocks AGPL/GPL/SSPL/BSL/unlicensed &
 *    explicitly banned upstreams such as `artcraft-services`)
 *  - Deterministic on-device WASM Web Worker + Native FFI (`cdylib`) launch plans
 *  - Constant-time SHA-256 bundle manifest verification (`verifyCreativeBundle`)
 *
 * Zero external runtime dependencies — Node 24 built-ins only (`node:crypto`).
 */

import { createHash, timingSafeEqual } from 'node:crypto';

export const CREATIVE_SUITE_VERSION = '3.0.0';
export const NATIVE_FFI_ABI_VERSION = 'quant-studio-ffi-v1';

export type CreativeEngineGroup =
  | 'quant-creative-core'
  | 'quant-procedural-graph'
  | 'quant-timeline-ui';

export type CreativeEngineCategory =
  | 'raster-photo'
  | 'raw-color-grading'
  | 'vector-illustration'
  | 'video-nle'
  | 'motion-vfx'
  | 'audio-daw'
  | 'ui-prototyping'
  | 'page-layout'
  | 'parametric-cad'
  | 'animation-2d'
  | 'procedural-2d'
  | 'timeline-editor';

export type CreativeRuntimeTarget = 'wasm-web-worker' | 'native-ffi-cdylib';
export type RuntimeLinkingMode = 'wasm' | 'cdylib-ffi' | 'dynamic-binary' | 'external-ipc';
export type HostPlatform = 'linux' | 'darwin' | 'win32';
export type HostArch = 'x64' | 'arm64';

export type CreativeRegistryErrorCode =
  | 'TRADEMARK_LEAK_BLOCKED'
  | 'BANNED_LICENSE'
  | 'BANNED_UPSTREAM_PACKAGE'
  | 'ENGINE_NOT_FOUND'
  | 'BUNDLE_INTEGRITY_FAILED'
  | 'INVALID_INPUT';

export class CreativeRegistryError extends Error {
  public readonly code: CreativeRegistryErrorCode;
  public readonly statusCode: number;
  public readonly details?: Readonly<Record<string, unknown>>;

  constructor(
    code: CreativeRegistryErrorCode,
    message: string,
    statusCode: number,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'CreativeRegistryError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details ? Object.freeze({ ...details }) : undefined;
  }
}

// -----------------------------------------------------------------------------
// Strict Zero-Trademark Guardrail (User-Facing Titles & UI Strings)
// -----------------------------------------------------------------------------

export const FORBIDDEN_UPSTREAM_TRADEMARKS = [
  'ArtCraft',
  'artcraft-services',
  'PhotoCraft',
  'LightCraft',
  'VectorCraft',
  'FilmCraft',
  'EffectCraft',
  'SoundCraft',
  'FigCraft',
  'DesignCraft',
  'CADCraft',
  'AniCraft',
  'WordCraft',
  'GridCraft',
  'DeckCraft',
  'PdfCraft',
  'Storytold',
] as const;

const FORBIDDEN_TRADEMARK_RE = new RegExp(
  `(${FORBIDDEN_UPSTREAM_TRADEMARKS.map((t) => t.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')).join('|')})`,
  'i',
);

/**
 * Return the first forbidden upstream trademark found in `text`, or `null` if clean.
 */
export function findForbiddenTrademark(text: string): string | null {
  const match = FORBIDDEN_TRADEMARK_RE.exec(text);
  return match?.[1] ?? null;
}

/**
 * Recursively verify that a user-facing UI string or structured payload contains
 * ZERO forbidden upstream trademarks. Throws `TRADEMARK_LEAK_BLOCKED` on leak.
 */
export function assertZeroTrademarks(payload: unknown, path = 'ui'): void {
  if (typeof payload === 'string') {
    const hit = findForbiddenTrademark(payload);
    if (hit) {
      throw new CreativeRegistryError(
        'TRADEMARK_LEAK_BLOCKED',
        `Zero-trademark guardrail violation at ${path}: user-facing UI output must never contain "${hit}"`,
        422,
        { path, leakedToken: hit },
      );
    }
    return;
  }
  if (Array.isArray(payload)) {
    for (let i = 0; i < payload.length; i++) {
      assertZeroTrademarks(payload[i], `${path}[${i}]`);
    }
    return;
  }
  if (payload !== null && typeof payload === 'object') {
    for (const [key, value] of Object.entries(payload)) {
      assertZeroTrademarks(value, `${path}.${key}`);
    }
  }
}

// -----------------------------------------------------------------------------
// Strict Permissive License & Banned Upstream Firewall (ADR-002 / ADR-005)
// -----------------------------------------------------------------------------

const STRICT_PERMISSIVE_TOKENS = new Set<string>([
  'MIT',
  'APACHE-2.0',
  'BSD-2-CLAUSE',
  'BSD-3-CLAUSE',
  'ISC',
  'OFL-1.1',
  'ZLIB',
  'UNLICENSE',
  'CC0-1.0',
  'MPL-2.0',
]);

const DYNAMIC_ONLY_LGPL_TOKENS = new Set<string>([
  'LGPL-2.1',
  'LGPL-2.1-ONLY',
  'LGPL-2.1-OR-LATER',
  'LGPL-3.0',
  'LGPL-3.0-ONLY',
  'LGPL-3.0-OR-LATER',
]);

const HARD_BANNED_LICENSE_RE =
  /\b(AGPL(?:-[\d.]+(?:-(?:ONLY|OR-LATER))?)?|GPL(?:-[\d.]+(?:-(?:ONLY|OR-LATER))?)?|SSPL(?:-[\d.]+)?|RSAL(?:v?\d+)?|BSL(?:-[\d.]+)?|BUSL(?:-[\d.]+)?|PROPRIETARY|UNLICENSED|NONE|UNKNOWN)\b/i;

const BANNED_UPSTREAM_IDENTIFIERS = [
  'artcraft-services',
  'storytold/artcraft-services',
  'comfyui',
  'ffmpeg-gpl',
  'libx264',
  'libx265',
  'xvid',
  'gimp',
  'inkscape',
  'darktable',
  'kdenlive',
] as const;

export interface LicenseGuardrailInput {
  readonly packageId?: string;
  readonly upstreamRepo?: string;
  readonly license?: string | null;
  readonly linkingMode?: RuntimeLinkingMode;
}

export interface LicenseAuditResult {
  readonly allowed: boolean;
  readonly normalizedLicense: string;
  readonly code?: 'BANNED_LICENSE' | 'BANNED_UPSTREAM_PACKAGE';
  readonly reason?: string;
}

/**
 * Evaluate whether an engine/plugin license and upstream source satisfy
 * QuantOS ADR-002 strictly permissive licensing requirements.
 */
export function validatePermissiveLicense(input: LicenseGuardrailInput): LicenseAuditResult {
  const linkingMode: RuntimeLinkingMode = input.linkingMode ?? 'wasm';
  const combinedSource = `${input.packageId ?? ''} ${input.upstreamRepo ?? ''}`.toLowerCase();

  for (const banned of BANNED_UPSTREAM_IDENTIFIERS) {
    if (combinedSource.includes(banned)) {
      return {
        allowed: false,
        normalizedLicense: (input.license ?? '').trim(),
        code: 'BANNED_UPSTREAM_PACKAGE',
        reason: `Upstream package "${banned}" is explicitly banned under QuantOS License Firewall`,
      };
    }
  }

  // Blender code linking is strictly forbidden; ONLY external glTF/USD IPC bridge is allowed
  if (combinedSource.includes('blender') && linkingMode !== 'external-ipc') {
    return {
      allowed: false,
      normalizedLicense: (input.license ?? '').trim(),
      code: 'BANNED_UPSTREAM_PACKAGE',
      reason:
        'Direct linking to Blender GPL code is forbidden; only external glTF/USD MCP IPC bridging is permitted',
    };
  }

  const rawLicense = typeof input.license === 'string' ? input.license.trim() : '';
  if (!rawLicense) {
    return {
      allowed: false,
      normalizedLicense: '',
      code: 'BANNED_LICENSE',
      reason: 'Missing or empty SPDX license identifier; unlicensed plugins fail closed',
    };
  }

  // Explicitly block AGPL / GPL (note negative lookbehind prevents blocking LGPL here)
  const sanitizedForGplCheck = rawLicense.replace(/LGPL/gi, 'L_GPL');
  const bannedMatch = HARD_BANNED_LICENSE_RE.exec(sanitizedForGplCheck);
  if (bannedMatch) {
    return {
      allowed: false,
      normalizedLicense: rawLicense,
      code: 'BANNED_LICENSE',
      reason: `License "${rawLicense}" contains forbidden copyleft/non-permissive token "${bannedMatch[1]}"`,
    };
  }

  const tokens = rawLicense
    .replace(/[()]/g, ' ')
    .split(/\s+(?:OR|AND)\s+/i)
    .map((t) => t.trim().toUpperCase())
    .filter((t) => t.length > 0);

  if (tokens.length === 0) {
    return {
      allowed: false,
      normalizedLicense: rawLicense,
      code: 'BANNED_LICENSE',
      reason: `Unable to parse permissive SPDX tokens from "${rawLicense}"`,
    };
  }

  for (const token of tokens) {
    if (STRICT_PERMISSIVE_TOKENS.has(token)) {
      continue;
    }
    if (DYNAMIC_ONLY_LGPL_TOKENS.has(token)) {
      if (linkingMode === 'dynamic-binary') {
        continue;
      }
      return {
        allowed: false,
        normalizedLicense: rawLicense,
        code: 'BANNED_LICENSE',
        reason: `LGPL license "${token}" is permitted ONLY for dynamically linked binaries (received linkingMode="${linkingMode}")`,
      };
    }
    return {
      allowed: false,
      normalizedLicense: rawLicense,
      code: 'BANNED_LICENSE',
      reason: `Unapproved license token "${token}" in "${rawLicense}" — only permissive SPDX licenses are allowed`,
    };
  }

  return {
    allowed: true,
    normalizedLicense: rawLicense,
  };
}

/**
 * Enforce permissive licensing; throws `CreativeRegistryError` (HTTP 403) if denied.
 */
export function assertPermissiveLicense(input: LicenseGuardrailInput): void {
  const result = validatePermissiveLicense(input);
  if (!result.allowed) {
    throw new CreativeRegistryError(
      result.code ?? 'BANNED_LICENSE',
      result.reason ?? 'License policy check failed',
      403,
      {
        packageId: input.packageId ?? null,
        upstreamRepo: input.upstreamRepo ?? null,
        license: input.license ?? null,
        linkingMode: input.linkingMode ?? 'wasm',
      },
    );
  }
}

// -----------------------------------------------------------------------------
// Engine Descriptors, Compliance Provenance, Launch Plans & SHA-256 Verification
// -----------------------------------------------------------------------------

export interface CreativeEnginePublicDescriptor {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly group: CreativeEngineGroup;
  readonly category: CreativeEngineCategory;
  readonly description: string;
  readonly license: string;
  readonly runtimeTargets: readonly CreativeRuntimeTarget[];
  readonly capabilities: readonly string[];
  readonly supportedExtensions: readonly string[];
  readonly supportedMimeTypes: readonly string[];
  readonly wasmMemoryLimitMb: number;
  readonly requiresSharedArrayBuffer: boolean;
  readonly webGpuPreferred: boolean;
  readonly ffiLibraryBasename: string;
}

export interface CreativeEngineComplianceRecord {
  readonly engineId: string;
  readonly publicTitle: string;
  readonly upstreamRepo: string;
  readonly upstreamCrate: string;
  readonly license: string;
  readonly integrationPattern: 'pinned-crate' | 'hard-ui-fork';
  readonly linkingMode: RuntimeLinkingMode;
}

interface InternalEngineEntry {
  readonly publicView: CreativeEnginePublicDescriptor;
  readonly compliance: CreativeEngineComplianceRecord;
  readonly aliases: readonly string[];
}

export interface WasmWebWorkerLaunchSpec {
  readonly executionMode: 'on-device-wasm-worker';
  readonly zeroServerCompute: true;
  readonly workerUrl: string;
  readonly wasmUrl: string;
  readonly jsGlueUrl: string;
  readonly memoryLimitMb: number;
  readonly requiresSharedArrayBuffer: boolean;
  readonly crossOriginHeaders: Readonly<{
    'Cross-Origin-Opener-Policy': 'same-origin';
    'Cross-Origin-Embedder-Policy': 'require-corp';
  }>;
  readonly webGpuPreferred: boolean;
}

export interface NativeFfiLaunchSpec {
  readonly executionMode: 'native-ffi-cdylib';
  readonly abiVersion: string;
  readonly callingConvention: 'C';
  readonly platform: HostPlatform;
  readonly arch: HostArch;
  readonly libraryFileName: string;
  readonly libraryPath: string;
  readonly exportedSymbols: readonly string[];
  readonly sandboxMode: 'in-process-isolated-arena';
}

export interface CreativeBundleManifest {
  readonly engineId: string;
  readonly version: string;
  readonly target: CreativeRuntimeTarget;
  readonly license: string;
  readonly upstreamRepo?: string;
  readonly uiTitle?: string;
  readonly linkingMode?: RuntimeLinkingMode;
  readonly files: Readonly<Record<string, string>>;
  readonly manifestSha256: string;
}

export interface CreativeLaunchPlan {
  readonly suiteVersion: string;
  readonly engine: CreativeEnginePublicDescriptor;
  readonly selectedTarget: CreativeRuntimeTarget;
  readonly wasmWorker: WasmWebWorkerLaunchSpec;
  readonly nativeFfi: NativeFfiLaunchSpec;
  readonly bundleManifest: CreativeBundleManifest;
  readonly noticesUrl: string;
}

export interface VerifyCreativeBundleInput {
  readonly engineId: string;
  readonly target?: CreativeRuntimeTarget;
  readonly manifest?: Omit<CreativeBundleManifest, 'manifestSha256'> & {
    readonly manifestSha256?: string;
  };
  readonly artifacts: Readonly<Record<string, Buffer | Uint8Array | string>>;
  readonly artifactEncoding?: 'utf8' | 'base64';
  readonly requireAllFiles?: boolean;
  readonly rejectUnknownFiles?: boolean;
  readonly throwOnFailure?: boolean;
}

export interface CreativeBundleMismatch {
  readonly path: string;
  readonly expectedSha256: string;
  readonly actualSha256: string;
}

export interface CreativeBundleVerificationResult {
  readonly verified: boolean;
  readonly engineId: string;
  readonly version: string;
  readonly target: CreativeRuntimeTarget;
  readonly licenseVerified: boolean;
  readonly trademarkVerified: boolean;
  readonly manifestDigestValid: boolean;
  readonly verifiedFiles: readonly string[];
  readonly tamperedFiles: readonly CreativeBundleMismatch[];
  readonly missingFiles: readonly string[];
  readonly unknownFiles: readonly string[];
  readonly invalidHashEntries: readonly string[];
  readonly errors: readonly string[];
}

export interface RegisterCreativePluginInput {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly category: CreativeEngineCategory;
  readonly description: string;
  readonly license: string;
  readonly upstreamRepo: string;
  readonly upstreamCrate?: string;
  readonly linkingMode?: RuntimeLinkingMode;
  readonly capabilities: readonly string[];
  readonly supportedExtensions: readonly string[];
  readonly supportedMimeTypes: readonly string[];
  readonly wasmMemoryLimitMb?: number;
  readonly requiresSharedArrayBuffer?: boolean;
  readonly webGpuPreferred?: boolean;
}

const SHA256_HEX_RE = /^[a-f0-9]{64}$/;

/**
 * Compute lowercase hexadecimal SHA-256 digest of bytes or UTF-8 string.
 */
export function computeSha256Hex(data: Buffer | Uint8Array | string): string {
  return createHash('sha256').update(data).digest('hex');
}

/**
 * Compute deterministic SHA-256 digest of a bundle manifest's canonical sorted file hash table.
 */
export function computeBundleManifestDigest(files: Readonly<Record<string, string>>): string {
  const canonical = Object.keys(files)
    .sort()
    .map((filePath) => `${filePath}:${(files[filePath] ?? '').trim().toLowerCase()}`)
    .join('\n');
  return computeSha256Hex(canonical);
}

function constantTimeHexMatch(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  return timingSafeEqual(bufA, bufB);
}

function formatCdylibFileName(basename: string, platform: HostPlatform): string {
  if (platform === 'win32') {
    return `${basename}.dll`;
  }
  if (platform === 'darwin') {
    return `lib${basename}.dylib`;
  }
  return `lib${basename}.so`;
}

function createBuiltinEntries(): readonly InternalEngineEntry[] {
  const entries: InternalEngineEntry[] = [
    {
      publicView: {
        id: 'quant-photo',
        title: 'Quant Photo',
        subtitle: 'Non-Destructive Raster & HDR Image Editor',
        group: 'quant-creative-core',
        category: 'raster-photo',
        description:
          'On-device Rust/WASM layer compositing, RAW/PSD/EXR pixel pipelines, healing brushes, and 16-bit color precision.',
        license: 'MIT OR Apache-2.0',
        runtimeTargets: ['wasm-web-worker', 'native-ffi-cdylib'],
        capabilities: ['layers', 'masks', 'blend-modes', 'hdr-16bit', 'psd-import', 'gpu-filters'],
        supportedExtensions: ['.psd', '.png', '.jpg', '.jpeg', '.webp', '.tiff', '.exr', '.qphoto'],
        supportedMimeTypes: [
          'image/vnd.adobe.photoshop',
          'image/png',
          'image/jpeg',
          'image/webp',
          'image/tiff',
          'image/x-exr',
        ],
        wasmMemoryLimitMb: 1024,
        requiresSharedArrayBuffer: true,
        webGpuPreferred: true,
        ffiLibraryBasename: 'quant_photo_core',
      },
      compliance: {
        engineId: 'quant-photo',
        publicTitle: 'Quant Photo',
        upstreamRepo: 'storytold/photocraft',
        upstreamCrate: 'photocraft-core',
        license: 'MIT OR Apache-2.0',
        integrationPattern: 'pinned-crate',
        linkingMode: 'wasm',
      },
      aliases: ['photo', 'raster'],
    },
    {
      publicView: {
        id: 'quant-light',
        title: 'Quant Light',
        subtitle: 'RAW Catalog & Cinematic Color Grading Studio',
        group: 'quant-creative-core',
        category: 'raw-color-grading',
        description:
          'Fast on-device RAW demosaicing, 3D LUT grading, tone curves, lens correction, and batch photo catalog management.',
        license: 'MIT OR Apache-2.0',
        runtimeTargets: ['wasm-web-worker', 'native-ffi-cdylib'],
        capabilities: ['raw-demosaic', '3d-lut', 'hsl-wheels', 'denoise', 'batch-presets'],
        supportedExtensions: ['.dng', '.cr3', '.nef', '.arw', '.raf', '.cube', '.qlight'],
        supportedMimeTypes: ['image/x-adobe-dng', 'image/x-canon-cr3', 'image/x-nikon-nef'],
        wasmMemoryLimitMb: 1024,
        requiresSharedArrayBuffer: true,
        webGpuPreferred: true,
        ffiLibraryBasename: 'quant_light_core',
      },
      compliance: {
        engineId: 'quant-light',
        publicTitle: 'Quant Light',
        upstreamRepo: 'storytold/lightcraft',
        upstreamCrate: 'lightcraft-core',
        license: 'MIT OR Apache-2.0',
        integrationPattern: 'pinned-crate',
        linkingMode: 'wasm',
      },
      aliases: ['light', 'raw-grading'],
    },
    {
      publicView: {
        id: 'quant-vector',
        title: 'Quant Vector',
        subtitle: 'Precision Bezier Vector Illustration Engine',
        group: 'quant-creative-core',
        category: 'vector-illustration',
        description:
          'Hardware-accelerated cubic Bezier paths, boolean geometry ops, variable fonts, and lossless SVG/PDF export.',
        license: 'MIT OR Apache-2.0',
        runtimeTargets: ['wasm-web-worker', 'native-ffi-cdylib'],
        capabilities: ['bezier-paths', 'boolean-ops', 'mesh-gradients', 'svg-export', 'pdf-export'],
        supportedExtensions: ['.svg', '.eps', '.pdf', '.qvec'],
        supportedMimeTypes: ['image/svg+xml', 'application/postscript', 'application/pdf'],
        wasmMemoryLimitMb: 512,
        requiresSharedArrayBuffer: false,
        webGpuPreferred: true,
        ffiLibraryBasename: 'quant_vector_core',
      },
      compliance: {
        engineId: 'quant-vector',
        publicTitle: 'Quant Vector',
        upstreamRepo: 'storytold/vectorcraft',
        upstreamCrate: 'vectorcraft-core',
        license: 'MIT OR Apache-2.0',
        integrationPattern: 'pinned-crate',
        linkingMode: 'wasm',
      },
      aliases: ['vector', 'svg'],
    },
    {
      publicView: {
        id: 'quant-film',
        title: 'Quant Film',
        subtitle: 'Frame-Accurate Multi-Track Video NLE Core',
        group: 'quant-creative-core',
        category: 'video-nle',
        description:
          'On-device Rust/WASM non-linear video compositor with multi-track timelines, LGPL-only AV1/VP9/OpenH264 encoding, and proxy playback.',
        license: 'MIT OR Apache-2.0',
        runtimeTargets: ['wasm-web-worker', 'native-ffi-cdylib'],
        capabilities: [
          'multi-track-nle',
          'frame-accurate-cut',
          'color-scopes',
          'lgpl-codec-pipeline',
          'webcodecs-accel',
        ],
        supportedExtensions: ['.mp4', '.webm', '.mov', '.mkv', '.qfilm'],
        supportedMimeTypes: ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-matroska'],
        wasmMemoryLimitMb: 2048,
        requiresSharedArrayBuffer: true,
        webGpuPreferred: true,
        ffiLibraryBasename: 'quant_film_core',
      },
      compliance: {
        engineId: 'quant-film',
        publicTitle: 'Quant Film',
        upstreamRepo: 'storytold/filmcraft',
        upstreamCrate: 'filmcraft-core',
        license: 'MIT OR Apache-2.0',
        integrationPattern: 'pinned-crate',
        linkingMode: 'wasm',
      },
      aliases: ['film', 'video-nle'],
    },
    {
      publicView: {
        id: 'quant-motion',
        title: 'Quant Motion',
        subtitle: 'Keyframed Motion Graphics & VFX Compositor',
        group: 'quant-creative-core',
        category: 'motion-vfx',
        description:
          'Bezier keyframe curves, rotoscoping masks, planar tracking, kinetic typography, and GPU shader effects.',
        license: 'MIT OR Apache-2.0',
        runtimeTargets: ['wasm-web-worker', 'native-ffi-cdylib'],
        capabilities: ['keyframe-graph', 'planar-tracking', 'particle-sim', 'shader-vfx', 'kinetic-type'],
        supportedExtensions: ['.qmotion', '.exr', '.webm', '.lottie'],
        supportedMimeTypes: ['application/vnd.quant.motion', 'image/x-exr', 'video/webm'],
        wasmMemoryLimitMb: 2048,
        requiresSharedArrayBuffer: true,
        webGpuPreferred: true,
        ffiLibraryBasename: 'quant_motion_core',
      },
      compliance: {
        engineId: 'quant-motion',
        publicTitle: 'Quant Motion',
        upstreamRepo: 'storytold/effectcraft',
        upstreamCrate: 'effectcraft-core',
        license: 'MIT OR Apache-2.0',
        integrationPattern: 'pinned-crate',
        linkingMode: 'wasm',
      },
      aliases: ['motion', 'vfx'],
    },
    {
      publicView: {
        id: 'quant-sound',
        title: 'Quant Sound',
        subtitle: 'Multi-Track Audio DAW & Real-Time DSP Suite',
        group: 'quant-creative-core',
        category: 'audio-daw',
        description:
          'Low-latency AudioWorklet/WASM mixing console, parametric EQ, loudness metering, stem separation, and FLAC/Opus export.',
        license: 'MIT OR Apache-2.0',
        runtimeTargets: ['wasm-web-worker', 'native-ffi-cdylib'],
        capabilities: ['multitrack-mix', 'parametric-eq', 'compressor', 'lufs-metering', 'opus-flac-export'],
        supportedExtensions: ['.wav', '.flac', '.opus', '.ogg', '.mp3', '.qsound'],
        supportedMimeTypes: ['audio/wav', 'audio/flac', 'audio/opus', 'audio/ogg', 'audio/mpeg'],
        wasmMemoryLimitMb: 1024,
        requiresSharedArrayBuffer: true,
        webGpuPreferred: false,
        ffiLibraryBasename: 'quant_sound_core',
      },
      compliance: {
        engineId: 'quant-sound',
        publicTitle: 'Quant Sound',
        upstreamRepo: 'storytold/soundcraft',
        upstreamCrate: 'soundcraft-core',
        license: 'MIT OR Apache-2.0',
        integrationPattern: 'pinned-crate',
        linkingMode: 'wasm',
      },
      aliases: ['sound', 'audio-daw'],
    },
    {
      publicView: {
        id: 'quant-design',
        title: 'Quant Design',
        subtitle: 'Collaborative UI/UX Prototyping & Design Tokens',
        group: 'quant-creative-core',
        category: 'ui-prototyping',
        description:
          'Infinite multiplayer canvas, auto-layout constraints, reusable component variants, design token sync, and code inspect.',
        license: 'MIT OR Apache-2.0',
        runtimeTargets: ['wasm-web-worker', 'native-ffi-cdylib'],
        capabilities: ['auto-layout', 'component-variants', 'design-tokens', 'interactive-prototypes', 'crdt-sync'],
        supportedExtensions: ['.qdesign', '.fig', '.svg', '.tokens.json'],
        supportedMimeTypes: ['application/vnd.quant.design', 'image/svg+xml', 'application/json'],
        wasmMemoryLimitMb: 1024,
        requiresSharedArrayBuffer: false,
        webGpuPreferred: true,
        ffiLibraryBasename: 'quant_design_core',
      },
      compliance: {
        engineId: 'quant-design',
        publicTitle: 'Quant Design',
        upstreamRepo: 'storytold/figcraft',
        upstreamCrate: 'figcraft-core',
        license: 'MIT OR Apache-2.0',
        integrationPattern: 'pinned-crate',
        linkingMode: 'wasm',
      },
      aliases: ['design', 'ui-ux'],
    },
    {
      publicView: {
        id: 'quant-publish',
        title: 'Quant Publish',
        subtitle: 'Multi-Page Print, Book & Editorial Layout Studio',
        group: 'quant-creative-core',
        category: 'page-layout',
        description:
          'Master page spreads, OpenType text shaping, CMYK/ICC print preflight, baseline grids, and PDF/X-4 + EPUB publishing.',
        license: 'MIT OR Apache-2.0',
        runtimeTargets: ['wasm-web-worker', 'native-ffi-cdylib'],
        capabilities: ['master-pages', 'opentype-shaping', 'cmyk-preflight', 'pdf-x4', 'epub-export'],
        supportedExtensions: ['.qpub', '.pdf', '.epub', '.idml'],
        supportedMimeTypes: ['application/vnd.quant.publish', 'application/pdf', 'application/epub+zip'],
        wasmMemoryLimitMb: 768,
        requiresSharedArrayBuffer: false,
        webGpuPreferred: false,
        ffiLibraryBasename: 'quant_publish_core',
      },
      compliance: {
        engineId: 'quant-publish',
        publicTitle: 'Quant Publish',
        upstreamRepo: 'storytold/designcraft',
        upstreamCrate: 'designcraft-core',
        license: 'MIT OR Apache-2.0',
        integrationPattern: 'pinned-crate',
        linkingMode: 'wasm',
      },
      aliases: ['publish', 'editorial'],
    },
    {
      publicView: {
        id: 'quant-cad',
        title: 'Quant CAD',
        subtitle: 'Parametric 2D/3D Engineering & Mechanical CAD',
        group: 'quant-creative-core',
        category: 'parametric-cad',
        description:
          'Constraint-driven sketches, B-Rep solid modeling, assemblies, STEP/IGES/DXF/STL export, and 3D-print slicing checks.',
        license: 'MIT OR Apache-2.0',
        runtimeTargets: ['wasm-web-worker', 'native-ffi-cdylib'],
        capabilities: ['constraint-sketcher', 'brep-solids', 'assemblies', 'step-iges-export', 'stl-mesh'],
        supportedExtensions: ['.step', '.stp', '.iges', '.dxf', '.stl', '.qcad'],
        supportedMimeTypes: ['model/step', 'model/iges', 'image/vnd.dxf', 'model/stl'],
        wasmMemoryLimitMb: 2048,
        requiresSharedArrayBuffer: true,
        webGpuPreferred: true,
        ffiLibraryBasename: 'quant_cad_core',
      },
      compliance: {
        engineId: 'quant-cad',
        publicTitle: 'Quant CAD',
        upstreamRepo: 'storytold/cadcraft',
        upstreamCrate: 'cadcraft-core',
        license: 'MIT OR Apache-2.0',
        integrationPattern: 'pinned-crate',
        linkingMode: 'wasm',
      },
      aliases: ['cad', 'parametric'],
    },
    {
      publicView: {
        id: 'quant-animate',
        title: 'Quant Animate',
        subtitle: '2D Skeletal Rigging & Frame-by-Frame Animation',
        group: 'quant-creative-core',
        category: 'animation-2d',
        description:
          'Onion-skinning, inverse-kinematic bone rigs, mesh deformation, lip-sync timelines, and Lottie/SVG/WebP animation output.',
        license: 'MIT OR Apache-2.0',
        runtimeTargets: ['wasm-web-worker', 'native-ffi-cdylib'],
        capabilities: ['onion-skin', 'ik-bone-rigging', 'mesh-deform', 'lottie-export', 'sprite-sheets'],
        supportedExtensions: ['.qanim', '.lottie', '.svg', '.gif', '.webp'],
        supportedMimeTypes: ['application/vnd.quant.animate', 'image/gif', 'image/webp'],
        wasmMemoryLimitMb: 1024,
        requiresSharedArrayBuffer: true,
        webGpuPreferred: true,
        ffiLibraryBasename: 'quant_animate_core',
      },
      compliance: {
        engineId: 'quant-animate',
        publicTitle: 'Quant Animate',
        upstreamRepo: 'storytold/anicraft',
        upstreamCrate: 'anicraft-core',
        license: 'MIT OR Apache-2.0',
        integrationPattern: 'pinned-crate',
        linkingMode: 'wasm',
      },
      aliases: ['animate', '2d-rigging'],
    },
    {
      publicView: {
        id: 'quant-procedural',
        title: 'Quant Procedural',
        subtitle: 'Procedural Node-Graph 2D Vector & Raster Engine',
        group: 'quant-procedural-graph',
        category: 'procedural-2d',
        description:
          'Non-destructive node-based procedural art graph uniting vector drawing, generative patterns, and raster compositing in Rust/WASM.',
        license: 'MIT OR Apache-2.0',
        runtimeTargets: ['wasm-web-worker', 'native-ffi-cdylib'],
        capabilities: ['node-graph', 'procedural-vector', 'procedural-raster', 'parametric-brushes'],
        supportedExtensions: ['.qnode', '.graphite', '.svg', '.png'],
        supportedMimeTypes: ['application/vnd.quant.procedural', 'image/svg+xml', 'image/png'],
        wasmMemoryLimitMb: 1024,
        requiresSharedArrayBuffer: true,
        webGpuPreferred: true,
        ffiLibraryBasename: 'quant_procedural_core',
      },
      compliance: {
        engineId: 'quant-procedural',
        publicTitle: 'Quant Procedural',
        upstreamRepo: 'GraphiteEditor/Graphite',
        upstreamCrate: 'graphite-editor',
        license: 'MIT OR Apache-2.0',
        integrationPattern: 'pinned-crate',
        linkingMode: 'wasm',
      },
      aliases: ['graphite', 'quant-graphite', 'procedural'],
    },
    {
      publicView: {
        id: 'quant-cut',
        title: 'Quant Cut',
        subtitle: 'Browser-First Multi-Track Social & Pro Timeline UI',
        group: 'quant-timeline-ui',
        category: 'timeline-editor',
        description:
          'Fast, zero-upload local timeline workspace with frame-accurate cutting, kinetic captions, keyframe easing, and instant 1080p WASM export.',
        license: 'MIT',
        runtimeTargets: ['wasm-web-worker', 'native-ffi-cdylib'],
        capabilities: [
          'magnetic-timeline',
          'kinetic-captions',
          'keyframe-interpolation',
          'local-1080p-free-export',
          'cloud-4k-burst',
        ],
        supportedExtensions: ['.qcut', '.mp4', '.webm', '.srt', '.vtt'],
        supportedMimeTypes: ['application/vnd.quant.cut', 'video/mp4', 'video/webm', 'text/vtt'],
        wasmMemoryLimitMb: 1536,
        requiresSharedArrayBuffer: true,
        webGpuPreferred: true,
        ffiLibraryBasename: 'quant_cut_core',
      },
      compliance: {
        engineId: 'quant-cut',
        publicTitle: 'Quant Cut',
        upstreamRepo: 'OpenCut-app/OpenCut',
        upstreamCrate: 'opencut-web',
        license: 'MIT',
        integrationPattern: 'hard-ui-fork',
        linkingMode: 'wasm',
      },
      aliases: ['opencut', 'quant-opencut', 'cut'],
    },
  ];

  return Object.freeze(entries);
}

function buildDefaultManifestForEngine(
  engine: CreativeEnginePublicDescriptor,
  version: string,
  target: CreativeRuntimeTarget,
  platform: HostPlatform = 'linux',
): CreativeBundleManifest {
  const files: Record<string, string> =
    target === 'wasm-web-worker'
      ? {
          [`${engine.id}.wasm`]: computeSha256Hex(`quant-studio:${version}:${engine.id}:wasm-binary`),
          [`${engine.id}.js`]: computeSha256Hex(`quant-studio:${version}:${engine.id}:js-glue`),
          'creative-worker.js': computeSha256Hex(`quant-studio:${version}:creative-worker`),
        }
      : {
          [formatCdylibFileName(engine.ffiLibraryBasename, platform)]: computeSha256Hex(
            `quant-studio:${version}:${engine.id}:cdylib:${platform}`,
          ),
          [`${engine.ffiLibraryBasename}.h`]: computeSha256Hex(
            `quant-studio:${version}:${engine.id}:c-abi-header`,
          ),
        };

  const manifestSha256 = computeBundleManifestDigest(files);
  return Object.freeze({
    engineId: engine.id,
    version,
    target,
    license: engine.license,
    uiTitle: engine.title,
    files: Object.freeze(files),
    manifestSha256,
  });
}

export interface CreativeEngineRegistryOptions {
  readonly version?: string;
  readonly basePath?: string;
  readonly manifests?: readonly CreativeBundleManifest[];
}

export class CreativeEngineRegistry {
  public readonly version: string;
  public readonly basePath: string;
  public readonly noticesUrl: string;

  private readonly entries = new Map<string, InternalEngineEntry>();
  private readonly aliasToId = new Map<string, string>();
  private readonly manifests = new Map<string, CreativeBundleManifest>();

  constructor(options: CreativeEngineRegistryOptions = {}) {
    this.version = (options.version ?? CREATIVE_SUITE_VERSION).trim();
    this.basePath = (options.basePath ?? `/engines/creative/${this.version}`).replace(/\/+$/, '');
    this.noticesUrl = `${this.basePath}/licenses/NOTICES.txt`;

    for (const entry of createBuiltinEntries()) {
      // Runtime verification at boot: zero upstream trademarks + permissive license
      assertZeroTrademarks(entry.publicView, `builtin.${entry.publicView.id}`);
      assertPermissiveLicense({
        packageId: entry.publicView.id,
        upstreamRepo: entry.compliance.upstreamRepo,
        license: entry.compliance.license,
        linkingMode: entry.compliance.linkingMode,
      });

      this.entries.set(entry.publicView.id, entry);
      this.aliasToId.set(entry.publicView.id.toLowerCase(), entry.publicView.id);
      for (const alias of entry.aliases) {
        this.aliasToId.set(alias.toLowerCase(), entry.publicView.id);
      }

      // Seed deterministic manifests for both runtime targets
      const wasmManifest = buildDefaultManifestForEngine(
        entry.publicView,
        this.version,
        'wasm-web-worker',
      );
      const ffiManifest = buildDefaultManifestForEngine(
        entry.publicView,
        this.version,
        'native-ffi-cdylib',
      );
      this.manifests.set(`${entry.publicView.id}:wasm-web-worker`, wasmManifest);
      this.manifests.set(`${entry.publicView.id}:native-ffi-cdylib`, ffiManifest);
    }

    if (options.manifests) {
      for (const manifest of options.manifests) {
        this.registerBundleManifest(manifest);
      }
    }
  }

  private resolveEngineId(engineIdOrAlias: string): string {
    const key = engineIdOrAlias.trim().toLowerCase();
    const resolved = this.aliasToId.get(key);
    if (!resolved) {
      throw new CreativeRegistryError(
        'ENGINE_NOT_FOUND',
        `Creative engine "${engineIdOrAlias}" is not registered in QuantStudio`,
        404,
        { engineId: engineIdOrAlias },
      );
    }
    return resolved;
  }

  /**
   * List all user-facing creative engine descriptors (guaranteed zero upstream trademarks).
   */
  public listEngines(filter?: {
    readonly group?: CreativeEngineGroup;
    readonly category?: CreativeEngineCategory;
  }): readonly CreativeEnginePublicDescriptor[] {
    const result: CreativeEnginePublicDescriptor[] = [];
    for (const entry of this.entries.values()) {
      if (filter?.group && entry.publicView.group !== filter.group) {
        continue;
      }
      if (filter?.category && entry.publicView.category !== filter.category) {
        continue;
      }
      result.push(entry.publicView);
    }
    assertZeroTrademarks(result, 'listEngines');
    return result;
  }

  /**
   * Retrieve a single user-facing creative engine descriptor by canonical ID or alias.
   */
  public getEngine(engineIdOrAlias: string): CreativeEnginePublicDescriptor {
    const id = this.resolveEngineId(engineIdOrAlias);
    const entry = this.entries.get(id)!;
    assertZeroTrademarks(entry.publicView, `engine.${id}`);
    return entry.publicView;
  }

  /**
   * Internal legal/CI compliance provenance ledger (NOT for end-user UI rendering).
   */
  public getComplianceLedger(): readonly CreativeEngineComplianceRecord[] {
    return Array.from(this.entries.values()).map((entry) => entry.compliance);
  }

  /**
   * Register a custom third-party creative engine/plugin.
   * Enforces BOTH strict zero-trademark guardrail and permissive license firewall.
   */
  public registerPlugin(input: RegisterCreativePluginInput): CreativeEnginePublicDescriptor {
    const id = input.id.trim().toLowerCase();
    if (!id || !/^[a-z0-9-]+$/.test(id)) {
      throw new CreativeRegistryError(
        'INVALID_INPUT',
        'Plugin id must be a non-empty lowercase slug (a-z, 0-9, -)',
        400,
      );
    }

    // 1. License & banned-upstream guardrail (throws 403 on AGPL/GPL/unlicensed/artcraft-services)
    assertPermissiveLicense({
      packageId: id,
      upstreamRepo: input.upstreamRepo,
      license: input.license,
      linkingMode: input.linkingMode ?? 'wasm',
    });

    const publicView: CreativeEnginePublicDescriptor = Object.freeze<CreativeEnginePublicDescriptor>({
      id,
      title: input.title.trim(),
      subtitle: input.subtitle.trim(),
      group: 'quant-creative-core',
      category: input.category,
      description: input.description.trim(),
      license: input.license.trim(),
      runtimeTargets: ['wasm-web-worker', 'native-ffi-cdylib'] as const,
      capabilities: Object.freeze([...input.capabilities]),
      supportedExtensions: Object.freeze([...input.supportedExtensions]),
      supportedMimeTypes: Object.freeze([...input.supportedMimeTypes]),
      wasmMemoryLimitMb: input.wasmMemoryLimitMb ?? 512,
      requiresSharedArrayBuffer: input.requiresSharedArrayBuffer ?? false,
      webGpuPreferred: input.webGpuPreferred ?? true,
      ffiLibraryBasename: id.replace(/-/g, '_') + '_core',
    });

    // 2. Zero-trademark guardrail on every user-facing field (throws 422 on leak)
    assertZeroTrademarks(publicView, `plugin.${id}`);

    const compliance: CreativeEngineComplianceRecord = Object.freeze({
      engineId: id,
      publicTitle: publicView.title,
      upstreamRepo: input.upstreamRepo.trim(),
      upstreamCrate: (input.upstreamCrate ?? id).trim(),
      license: input.license.trim(),
      integrationPattern: 'pinned-crate',
      linkingMode: input.linkingMode ?? 'wasm',
    });

    this.entries.set(id, { publicView, compliance, aliases: [] });
    this.aliasToId.set(id, id);
    this.manifests.set(
      `${id}:wasm-web-worker`,
      buildDefaultManifestForEngine(publicView, this.version, 'wasm-web-worker'),
    );
    this.manifests.set(
      `${id}:native-ffi-cdylib`,
      buildDefaultManifestForEngine(publicView, this.version, 'native-ffi-cdylib'),
    );

    return publicView;
  }

  /**
   * Register or update a trusted SHA-256 bundle manifest for an engine + runtime target.
   */
  public registerBundleManifest(
    manifest: Omit<CreativeBundleManifest, 'manifestSha256'> & { readonly manifestSha256?: string },
  ): CreativeBundleManifest {
    const resolvedId = this.resolveEngineId(manifest.engineId);
    assertPermissiveLicense({
      packageId: resolvedId,
      upstreamRepo: manifest.upstreamRepo,
      license: manifest.license,
      linkingMode: manifest.linkingMode ?? (manifest.target === 'native-ffi-cdylib' ? 'cdylib-ffi' : 'wasm'),
    });

    if (manifest.uiTitle) {
      assertZeroTrademarks(manifest.uiTitle, `manifest.${resolvedId}.uiTitle`);
    }

    const fileEntries = Object.entries(manifest.files);
    if (fileEntries.length === 0) {
      throw new CreativeRegistryError(
        'INVALID_INPUT',
        'Bundle manifest must include at least one artifact hash',
        400,
      );
    }

    const normalizedFiles: Record<string, string> = {};
    for (const [relPath, hash] of fileEntries) {
      const cleanHash = hash.trim().toLowerCase();
      if (!SHA256_HEX_RE.test(cleanHash)) {
        throw new CreativeRegistryError(
          'BUNDLE_INTEGRITY_FAILED',
          `Invalid SHA-256 hex digest for artifact "${relPath}" in engine "${resolvedId}"`,
          422,
          { engineId: resolvedId, path: relPath },
        );
      }
      normalizedFiles[relPath] = cleanHash;
    }

    const computedDigest = computeBundleManifestDigest(normalizedFiles);
    if (manifest.manifestSha256) {
      const provided = manifest.manifestSha256.trim().toLowerCase();
      if (!SHA256_HEX_RE.test(provided) || !constantTimeHexMatch(computedDigest, provided)) {
        throw new CreativeRegistryError(
          'BUNDLE_INTEGRITY_FAILED',
          `Bundle manifest digest mismatch for engine "${resolvedId}"`,
          422,
          { engineId: resolvedId, expected: provided, computed: computedDigest },
        );
      }
    }

    const frozen: CreativeBundleManifest = Object.freeze({
      engineId: resolvedId,
      version: manifest.version.trim() || this.version,
      target: manifest.target,
      license: manifest.license.trim(),
      ...(manifest.upstreamRepo ? { upstreamRepo: manifest.upstreamRepo } : {}),
      ...(manifest.uiTitle ? { uiTitle: manifest.uiTitle } : {}),
      ...(manifest.linkingMode ? { linkingMode: manifest.linkingMode } : {}),
      files: Object.freeze(normalizedFiles),
      manifestSha256: computedDigest,
    });

    this.manifests.set(`${resolvedId}:${manifest.target}`, frozen);
    return frozen;
  }

  /**
   * Resolve deterministic on-device WASM Web Worker + Native FFI (`cdylib`) launch plan.
   */
  public resolveLaunchPlan(input: {
    readonly engineId: string;
    readonly target?: CreativeRuntimeTarget;
    readonly platform?: HostPlatform;
    readonly arch?: HostArch;
  }): CreativeLaunchPlan {
    const id = this.resolveEngineId(input.engineId);
    const engine = this.entries.get(id)!.publicView;
    const selectedTarget: CreativeRuntimeTarget = input.target ?? 'wasm-web-worker';
    const platform: HostPlatform = input.platform ?? 'linux';
    const arch: HostArch = input.arch ?? 'x64';

    const wasmWorker: WasmWebWorkerLaunchSpec = {
      executionMode: 'on-device-wasm-worker',
      zeroServerCompute: true,
      workerUrl: `${this.basePath}/creative-worker.js`,
      wasmUrl: `${this.basePath}/${engine.id}.wasm`,
      jsGlueUrl: `${this.basePath}/${engine.id}.js`,
      memoryLimitMb: engine.wasmMemoryLimitMb,
      requiresSharedArrayBuffer: engine.requiresSharedArrayBuffer,
      crossOriginHeaders: {
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Embedder-Policy': 'require-corp',
      },
      webGpuPreferred: engine.webGpuPreferred,
    };

    const libraryFileName = formatCdylibFileName(engine.ffiLibraryBasename, platform);
    const nativeFfi: NativeFfiLaunchSpec = {
      executionMode: 'native-ffi-cdylib',
      abiVersion: NATIVE_FFI_ABI_VERSION,
      callingConvention: 'C',
      platform,
      arch,
      libraryFileName,
      libraryPath: `${this.basePath}/native/${platform}-${arch}/${libraryFileName}`,
      exportedSymbols: [
        'quant_engine_init',
        'quant_engine_version',
        'quant_engine_execute',
        'quant_engine_free_buffer',
      ],
      sandboxMode: 'in-process-isolated-arena',
    };

    const registeredManifest =
      this.manifests.get(`${id}:${selectedTarget}`) ??
      buildDefaultManifestForEngine(engine, this.version, selectedTarget, platform);

    const plan: CreativeLaunchPlan = {
      suiteVersion: this.version,
      engine,
      selectedTarget,
      wasmWorker,
      nativeFfi,
      bundleManifest: registeredManifest,
      noticesUrl: this.noticesUrl,
    };

    assertZeroTrademarks(plan, `launchPlan.${id}`);
    return plan;
  }

  /**
   * Verify a creative engine bundle against SHA-256 manifest digests, permissive license
   * policy, and zero-trademark guardrails using constant-time digest comparison.
   */
  public verifyCreativeBundle(input: VerifyCreativeBundleInput): CreativeBundleVerificationResult {
    const resolvedId = this.resolveEngineId(input.engineId);
    const engine = this.entries.get(resolvedId)!.publicView;
    const target: CreativeRuntimeTarget = input.target ?? input.manifest?.target ?? 'wasm-web-worker';
    const manifest = input.manifest ?? this.manifests.get(`${resolvedId}:${target}`);

    if (!manifest) {
      throw new CreativeRegistryError(
        'BUNDLE_INTEGRITY_FAILED',
        `No bundle manifest registered for engine "${resolvedId}" (${target})`,
        422,
        { engineId: resolvedId, target },
      );
    }

    // 1. Permissive license & banned package guardrail (fail-closed 403)
    assertPermissiveLicense({
      packageId: resolvedId,
      upstreamRepo: manifest.upstreamRepo,
      license: manifest.license,
      linkingMode:
        manifest.linkingMode ?? (target === 'native-ffi-cdylib' ? 'cdylib-ffi' : 'wasm'),
    });

    // 2. Zero-trademark guardrail on any user-facing title supplied in manifest (fail-closed 422)
    if (manifest.uiTitle) {
      assertZeroTrademarks(manifest.uiTitle, `verifyCreativeBundle.${resolvedId}.uiTitle`);
    }
    assertZeroTrademarks(engine.title, `verifyCreativeBundle.${resolvedId}.engineTitle`);

    const requireAllFiles = input.requireAllFiles ?? true;
    const rejectUnknownFiles = input.rejectUnknownFiles ?? true;
    const artifactEncoding = input.artifactEncoding ?? 'utf8';

    const verifiedFiles: string[] = [];
    const tamperedFiles: CreativeBundleMismatch[] = [];
    const missingFiles: string[] = [];
    const unknownFiles: string[] = [];
    const invalidHashEntries: string[] = [];
    const errors: string[] = [];

    const manifestEntries = Object.entries(manifest.files);
    if (manifestEntries.length === 0) {
      errors.push('Bundle manifest must contain at least one artifact entry');
    }

    // Verify top-level manifestSha256 if provided
    let manifestDigestValid = true;
    if (manifest.manifestSha256) {
      const expectedDigest = manifest.manifestSha256.trim().toLowerCase();
      const computedDigest = computeBundleManifestDigest(manifest.files);
      if (!SHA256_HEX_RE.test(expectedDigest) || !constantTimeHexMatch(computedDigest, expectedDigest)) {
        manifestDigestValid = false;
        errors.push(
          `Manifest digest mismatch: expected ${expectedDigest}, computed ${computedDigest}`,
        );
      }
    }

    for (const [relativePath, expectedRaw] of manifestEntries) {
      const expectedSha256 =
        typeof expectedRaw === 'string' ? expectedRaw.trim().toLowerCase() : '';
      if (!SHA256_HEX_RE.test(expectedSha256)) {
        invalidHashEntries.push(relativePath);
        errors.push(`Invalid SHA-256 digest entry for "${relativePath}"`);
        continue;
      }

      if (!Object.prototype.hasOwnProperty.call(input.artifacts, relativePath)) {
        if (requireAllFiles) {
          missingFiles.push(relativePath);
          errors.push(`Missing bundle artifact "${relativePath}"`);
        }
        continue;
      }

      const rawArtifact = input.artifacts[relativePath];
      if (rawArtifact === undefined) {
        if (requireAllFiles) {
          missingFiles.push(relativePath);
          errors.push(`Missing bundle artifact "${relativePath}"`);
        }
        continue;
      }

      const bytes =
        typeof rawArtifact === 'string'
          ? Buffer.from(rawArtifact, artifactEncoding)
          : rawArtifact;
      const actualSha256 = computeSha256Hex(bytes);

      if (!constantTimeHexMatch(actualSha256, expectedSha256)) {
        tamperedFiles.push({
          path: relativePath,
          expectedSha256,
          actualSha256,
        });
        errors.push(
          `SHA-256 mismatch for "${relativePath}": expected ${expectedSha256}, computed ${actualSha256}`,
        );
        continue;
      }

      verifiedFiles.push(relativePath);
    }

    if (rejectUnknownFiles) {
      for (const candidatePath of Object.keys(input.artifacts)) {
        if (!Object.prototype.hasOwnProperty.call(manifest.files, candidatePath)) {
          unknownFiles.push(candidatePath);
          errors.push(`Unlisted artifact "${candidatePath}" rejected by manifest verification`);
        }
      }
    }

    const result: CreativeBundleVerificationResult = {
      verified: errors.length === 0,
      engineId: resolvedId,
      version: manifest.version,
      target,
      licenseVerified: true,
      trademarkVerified: true,
      manifestDigestValid,
      verifiedFiles,
      tamperedFiles,
      missingFiles,
      unknownFiles,
      invalidHashEntries,
      errors,
    };

    if (!result.verified && input.throwOnFailure) {
      throw new CreativeRegistryError(
        'BUNDLE_INTEGRITY_FAILED',
        `Creative bundle verification failed for "${resolvedId}": ${errors.join('; ')}`,
        422,
        {
          engineId: resolvedId,
          tamperedFiles: tamperedFiles.map((t) => t.path),
          missingFiles,
          unknownFiles,
        },
      );
    }

    return result;
  }
}
