/**
 * QuantStudio (QuantCooks) — Non-Linear Multi-Track Video/Audio/Caption Timeline Engine
 * (`TimelineStudioEngine`, modeled on `OpenCut` MIT + `Quant Film` Rust/WASM core)
 *
 * Features:
 *  - Multi-track timeline (`VIDEO | AUDIO | MOTION | CAPTION`) with integer frame math
 *  - Deterministic clip insertion & interval overlap detection (`409 CLIP_OVERLAP`)
 *  - Exact frame-accurate `splitClip` and `trimClip` with contiguous source offsets & keyframe splitting
 *  - Keyframe interpolation (`evaluateKeyframe`: `LINEAR`, `EASE_IN`, `EASE_OUT`, `EASE_IN_OUT`, `STEP`, `CUBIC_BEZIER`)
 *  - Kinetic caption track generator (frame-aligned word cues + pop animation keyframes + SRT/WebVTT)
 *  - Export & Codec Policy Engine (`planExport`):
 *      * Local WASM <= 1080p export = `0` Quant Credits (free on-device)
 *      * Cloud 4K / Pro burst export estimates Quant Credits for `QuantPay` `UsageGate`
 *      * STRICT LGPL-ONLY CODEC GUARDRAIL: allows `vp9`, `av1` (`svt-av1`), `openh264`,
 *        `opus`, `aac-fdk-free`, `flac`; FAILS CLOSED (`403 BANNED_GPL_CODEC`) on GPL
 *        encoders (`libx264`, `libx265`, `xvid`, etc.)
 *
 * Zero external runtime dependencies — Node 24 built-ins only (`node:crypto`).
 */

import { randomUUID } from 'node:crypto';

export type TrackType = 'VIDEO' | 'AUDIO' | 'MOTION' | 'CAPTION';
export type EasingMode =
  | 'LINEAR'
  | 'EASE_IN'
  | 'EASE_OUT'
  | 'EASE_IN_OUT'
  | 'STEP'
  | 'CUBIC_BEZIER';

export type TimelineErrorCode =
  | 'INVALID_INPUT'
  | 'TIMELINE_NOT_FOUND'
  | 'TRACK_NOT_FOUND'
  | 'CLIP_NOT_FOUND'
  | 'CLIP_OVERLAP'
  | 'INVALID_SPLIT_POINT'
  | 'INVALID_TRIM_BOUNDS'
  | 'BANNED_GPL_CODEC'
  | 'UNSUPPORTED_CODEC';

export class TimelineError extends Error {
  public readonly code: TimelineErrorCode;
  public readonly statusCode: number;
  public readonly details?: Readonly<Record<string, unknown>>;

  constructor(
    code: TimelineErrorCode,
    message: string,
    statusCode: number,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'TimelineError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details ? Object.freeze({ ...details }) : undefined;
  }
}

export interface Keyframe {
  readonly frame: number; // Clip-relative frame offset >= 0
  readonly value: number;
  readonly easing?: EasingMode;
  readonly bezier?: readonly [number, number, number, number];
}

export interface TimelineClip {
  readonly id: string;
  readonly trackId: string;
  readonly trackType: TrackType;
  readonly assetId: string;
  readonly name: string;
  readonly startFrame: number;
  readonly durationFrames: number;
  readonly endFrame: number;
  readonly startMs: number;
  readonly durationMs: number;
  readonly endMs: number;
  readonly sourceInFrame: number;
  readonly sourceOutFrame: number;
  readonly keyframes: Readonly<Record<string, readonly Keyframe[]>>;
  readonly captionText?: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface TimelineTrack {
  readonly id: string;
  readonly name: string;
  readonly type: TrackType;
  readonly index: number;
  readonly muted: boolean;
  readonly locked: boolean;
  clips: TimelineClip[];
}

export interface TimelineProject {
  readonly id: string;
  readonly title: string;
  readonly ownerId: string;
  readonly fps: number;
  readonly width: number;
  readonly height: number;
  readonly sampleRateHz: number;
  readonly tracks: TimelineTrack[];
  readonly totalDurationFrames: number;
  readonly totalDurationMs: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateTimelineInput {
  readonly title: string;
  readonly ownerId?: string;
  readonly fps?: number;
  readonly width?: number;
  readonly height?: number;
  readonly sampleRateHz?: number;
  readonly defaultTracks?: boolean;
}

export interface AddTrackInput {
  readonly name: string;
  readonly type: TrackType;
}

export interface InsertClipInput {
  readonly trackId?: string;
  readonly trackType?: TrackType;
  readonly assetId: string;
  readonly name?: string;
  readonly startFrame?: number;
  readonly startMs?: number;
  readonly durationFrames?: number;
  readonly durationMs?: number;
  readonly sourceInFrame?: number;
  readonly keyframes?: Readonly<Record<string, readonly Keyframe[]>>;
  readonly captionText?: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly allowOverlap?: boolean;
}

export interface ClipOverlapConflict {
  readonly trackId: string;
  readonly clipAId: string;
  readonly clipBId: string;
  readonly overlapStartFrame: number;
  readonly overlapEndFrame: number;
  readonly overlapFrames: number;
}

export interface SplitClipInput {
  readonly splitFrame?: number;
  readonly splitMs?: number;
}

export interface SplitClipResult {
  readonly originalClipId: string;
  readonly trackId: string;
  readonly splitFrame: number;
  readonly splitMs: number;
  readonly leftClip: TimelineClip;
  readonly rightClip: TimelineClip;
}

export interface TrimClipInput {
  readonly newStartFrame?: number;
  readonly newEndFrame?: number;
  readonly trimStartFrames?: number;
  readonly trimEndFrames?: number;
  readonly newDurationFrames?: number;
  readonly allowOverlap?: boolean;
}

export interface CaptionSegmentInput {
  readonly text: string;
  readonly startMs: number;
  readonly endMs: number;
  readonly speaker?: string;
}

export type KineticCaptionStyle =
  | 'VIRAL_POP'
  | 'HIGHLIGHT_WORD'
  | 'MINIMAL_CINEMA'
  | 'KARAOKE_BOUNCE';

export interface GenerateKineticCaptionsInput {
  readonly segments: readonly CaptionSegmentInput[];
  readonly trackId?: string;
  readonly style?: KineticCaptionStyle;
  readonly maxWordsPerCue?: number;
}

export interface KineticCaptionsResult {
  readonly timelineId: string;
  readonly trackId: string;
  readonly style: KineticCaptionStyle;
  readonly clips: readonly TimelineClip[];
  readonly srt: string;
  readonly vtt: string;
}

// -----------------------------------------------------------------------------
// LGPL-Only Codec Policy Firewall
// -----------------------------------------------------------------------------

export type AllowedVideoCodec = 'vp9' | 'av1' | 'svt-av1' | 'openh264';
export type AllowedAudioCodec = 'opus' | 'aac-fdk-free' | 'flac';
export type ExportTargetMode = 'LOCAL_WASM' | 'CLOUD_PRO';
export type ExportContainer = 'mp4' | 'webm' | 'mkv';

interface CodecDescriptor {
  readonly canonical: string;
  readonly ffmpegEncoder: string;
  readonly license: string;
  readonly computeWeight: number;
  readonly defaultContainer: ExportContainer;
}

const ALLOWED_VIDEO_CODECS: Readonly<Record<AllowedVideoCodec, CodecDescriptor>> = Object.freeze({
  vp9: {
    canonical: 'vp9',
    ffmpegEncoder: 'libvpx-vp9',
    license: 'BSD-3-Clause',
    computeWeight: 1.2,
    defaultContainer: 'webm',
  },
  av1: {
    canonical: 'av1',
    ffmpegEncoder: 'libsvtav1',
    license: 'BSD-3-Clause-Clear',
    computeWeight: 1.4,
    defaultContainer: 'mp4',
  },
  'svt-av1': {
    canonical: 'svt-av1',
    ffmpegEncoder: 'libsvtav1',
    license: 'BSD-3-Clause-Clear',
    computeWeight: 1.4,
    defaultContainer: 'mp4',
  },
  openh264: {
    canonical: 'openh264',
    ffmpegEncoder: 'libopenh264',
    license: 'BSD-2-Clause',
    computeWeight: 1.0,
    defaultContainer: 'mp4',
  },
});

const ALLOWED_AUDIO_CODECS: Readonly<Record<AllowedAudioCodec, CodecDescriptor>> = Object.freeze({
  opus: {
    canonical: 'opus',
    ffmpegEncoder: 'libopus',
    license: 'BSD-3-Clause',
    computeWeight: 1.0,
    defaultContainer: 'webm',
  },
  'aac-fdk-free': {
    canonical: 'aac-fdk-free',
    ffmpegEncoder: 'aac',
    license: 'LGPL-2.1-only (native FFmpeg LGPL AAC)',
    computeWeight: 1.0,
    defaultContainer: 'mp4',
  },
  flac: {
    canonical: 'flac',
    ffmpegEncoder: 'flac',
    license: 'BSD-3-Clause',
    computeWeight: 1.05,
    defaultContainer: 'mkv',
  },
});

export const BANNED_GPL_CODECS = new Set<string>([
  'libx264',
  'x264',
  'h264_gpl',
  'libx265',
  'x265',
  'hevc_gpl',
  'xvid',
  'libxvid',
  'libfaac',
  'ffmpeg-gpl',
  'libfdk_aac_nonfree',
  'libmp3lame_gpl',
]);

export interface PlanExportInput {
  readonly videoCodec?: string;
  readonly audioCodec?: string;
  readonly container?: ExportContainer;
  readonly target?: ExportTargetMode;
  readonly width?: number;
  readonly height?: number;
  readonly fps?: number;
  readonly bitrateKbps?: number;
}

export interface QuantPayUsageGateEstimate {
  readonly meterName: 'studio.cloud_render.credits';
  readonly currency: 'QUANT_CREDITS';
  readonly estimatedCredits: number;
  readonly failClosed: true;
  readonly approvalRequiredForMcp: boolean;
  readonly breakdown: {
    readonly durationSeconds: number;
    readonly resolutionMultiplier: number;
    readonly fpsMultiplier: number;
    readonly codecMultiplier: number;
    readonly trackComplexityMultiplier: number;
  };
}

export interface TimelineExportPlan {
  readonly timelineId: string;
  readonly target: ExportTargetMode;
  readonly billingTier: 'FREE_ON_DEVICE' | 'CLOUD_PRO_BURST';
  readonly estimatedCredits: number;
  readonly requiresQuantPayUsageGate: boolean;
  readonly usageGate: QuantPayUsageGateEstimate | null;
  readonly executionEngine: 'quant-film-wasm-lgpl' | 'quant-cloud-render-lgpl';
  readonly width: number;
  readonly height: number;
  readonly fps: number;
  readonly durationFrames: number;
  readonly durationSeconds: number;
  readonly container: ExportContainer;
  readonly videoCodec: AllowedVideoCodec;
  readonly audioCodec: AllowedAudioCodec;
  readonly ffmpegArgs: readonly string[];
  readonly codecCompliance: {
    readonly policy: 'LGPL_AND_PERMISSIVE_ONLY';
    readonly gplFreeVerified: true;
    readonly videoCodecLicense: string;
    readonly audioCodecLicense: string;
  };
}

// -----------------------------------------------------------------------------
// Keyframe Math & Cubic Bezier Easing
// -----------------------------------------------------------------------------

function cubicBezierAxis(t: number, p1: number, p2: number): number {
  const u = 1 - t;
  return 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t;
}

function solveCubicBezierY(xTarget: number, x1: number, y1: number, x2: number, y2: number): number {
  let lo = 0;
  let hi = 1;
  let t = xTarget;
  for (let i = 0; i < 20; i++) {
    t = (lo + hi) * 0.5;
    const x = cubicBezierAxis(t, x1, x2);
    if (Math.abs(x - xTarget) < 1e-6) {
      break;
    }
    if (x < xTarget) {
      lo = t;
    } else {
      hi = t;
    }
  }
  return cubicBezierAxis(t, y1, y2);
}

/**
 * Compute eased factor in `[0, 1]` for normalized progress `t` in `[0, 1]`.
 */
export function applyEasing(
  t: number,
  easing: EasingMode = 'LINEAR',
  bezier?: readonly [number, number, number, number],
): number {
  const clamped = Math.max(0, Math.min(1, t));
  switch (easing) {
    case 'LINEAR':
      return clamped;
    case 'EASE_IN':
      return clamped * clamped * clamped;
    case 'EASE_OUT': {
      const inv = 1 - clamped;
      return 1 - inv * inv * inv;
    }
    case 'EASE_IN_OUT':
      return clamped < 0.5
        ? 4 * clamped * clamped * clamped
        : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
    case 'STEP':
      return clamped >= 1 ? 1 : 0;
    case 'CUBIC_BEZIER': {
      const [x1, y1, x2, y2] = bezier ?? [0.25, 0.1, 0.25, 1.0];
      return solveCubicBezierY(clamped, x1, y1, x2, y2);
    }
  }
}

/**
 * Evaluate a sorted or unsorted keyframe track at `frame` using linear or eased interpolation.
 */
export function evaluateKeyframe(keyframes: readonly Keyframe[], frame: number): number {
  if (!keyframes || keyframes.length === 0) {
    throw new TimelineError(
      'INVALID_INPUT',
      'At least one keyframe is required to evaluate interpolation',
      400,
    );
  }
  if (!Number.isFinite(frame)) {
    throw new TimelineError('INVALID_INPUT', 'Evaluation frame must be a finite number', 400);
  }

  const sorted = [...keyframes].sort((a, b) => a.frame - b.frame);
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;

  if (frame <= first.frame) {
    return first.value;
  }
  if (frame >= last.frame) {
    return last.value;
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const k0 = sorted[i]!;
    const k1 = sorted[i + 1]!;
    if (frame === k0.frame) {
      return k0.value;
    }
    if (frame === k1.frame) {
      return k1.value;
    }
    if (frame > k0.frame && frame < k1.frame) {
      const span = k1.frame - k0.frame;
      if (span <= 0) {
        return k1.value;
      }
      const normalizedT = (frame - k0.frame) / span;
      const easedT = applyEasing(normalizedT, k0.easing ?? 'LINEAR', k0.bezier);
      return k0.value + (k1.value - k0.value) * easedT;
    }
  }

  return last.value;
}

// -----------------------------------------------------------------------------
// Frame / Timecode Formatting Helpers
// -----------------------------------------------------------------------------

function framesToMs(frames: number, fps: number): number {
  return Math.round((frames * 1000 * 1000) / fps) / 1000;
}

function msToFrames(ms: number, fps: number): number {
  return Math.round((ms * fps) / 1000);
}

function formatSubtitleTimestamp(ms: number, separator: ',' | '.'): string {
  const safeMs = Math.max(0, Math.round(ms));
  const hours = Math.floor(safeMs / 3_600_000);
  const minutes = Math.floor((safeMs % 3_600_000) / 60_000);
  const seconds = Math.floor((safeMs % 60_000) / 1000);
  const millis = safeMs % 1000;
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const pad3 = (n: number) => String(n).padStart(3, '0');
  return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}${separator}${pad3(millis)}`;
}

function normalizeKeyframesMap(
  input?: Readonly<Record<string, readonly Keyframe[]>>,
): Readonly<Record<string, readonly Keyframe[]>> {
  if (!input) {
    return Object.freeze({});
  }
  const out: Record<string, readonly Keyframe[]> = {};
  for (const [prop, list] of Object.entries(input)) {
    const cleaned = [...list]
      .filter((k) => Number.isFinite(k.frame) && Number.isFinite(k.value))
      .sort((a, b) => a.frame - b.frame)
      .map((k) =>
        Object.freeze({
          frame: k.frame,
          value: k.value,
          ...(k.easing ? { easing: k.easing } : {}),
          ...(k.bezier ? { bezier: Object.freeze([...k.bezier]) as readonly [number, number, number, number] } : {}),
        }),
      );
    out[prop] = Object.freeze(cleaned);
  }
  return Object.freeze(out);
}

/**
 * Validate video and audio codecs strictly against QuantOS LGPL-only policy.
 * Throws `403 BANNED_GPL_CODEC` on GPL encoders (`libx264`, `libx265`, `xvid`, etc.).
 */
export function assertLgplCodecPolicy(
  videoCodecRaw: string,
  audioCodecRaw: string,
): {
  videoCodec: AllowedVideoCodec;
  audioCodec: AllowedAudioCodec;
  videoDescriptor: CodecDescriptor;
  audioDescriptor: CodecDescriptor;
} {
  const vNorm = videoCodecRaw.trim().toLowerCase();
  const aNorm = audioCodecRaw.trim().toLowerCase();

  if (BANNED_GPL_CODECS.has(vNorm)) {
    throw new TimelineError(
      'BANNED_GPL_CODEC',
      `Video codec "${vNorm}" is a GPL-licensed encoder and is strictly blocked by QuantOS LGPL-only FFmpeg policy. Use vp9, av1 (svt-av1), or openh264.`,
      403,
      { codec: vNorm, kind: 'video', allowed: Object.keys(ALLOWED_VIDEO_CODECS) },
    );
  }
  if (BANNED_GPL_CODECS.has(aNorm)) {
    throw new TimelineError(
      'BANNED_GPL_CODEC',
      `Audio codec "${aNorm}" is blocked by QuantOS LGPL-only FFmpeg policy. Use opus, aac-fdk-free, or flac.`,
      403,
      { codec: aNorm, kind: 'audio', allowed: Object.keys(ALLOWED_AUDIO_CODECS) },
    );
  }

  if (!Object.prototype.hasOwnProperty.call(ALLOWED_VIDEO_CODECS, vNorm)) {
    throw new TimelineError(
      'UNSUPPORTED_CODEC',
      `Unsupported video codec "${vNorm}". Allowed LGPL/permissive video codecs: ${Object.keys(ALLOWED_VIDEO_CODECS).join(', ')}`,
      400,
      { codec: vNorm, kind: 'video', allowed: Object.keys(ALLOWED_VIDEO_CODECS) },
    );
  }

  if (!Object.prototype.hasOwnProperty.call(ALLOWED_AUDIO_CODECS, aNorm)) {
    throw new TimelineError(
      'UNSUPPORTED_CODEC',
      `Unsupported audio codec "${aNorm}". Allowed LGPL/permissive audio codecs: ${Object.keys(ALLOWED_AUDIO_CODECS).join(', ')}`,
      400,
      { codec: aNorm, kind: 'audio', allowed: Object.keys(ALLOWED_AUDIO_CODECS) },
    );
  }

  const videoCodec = vNorm as AllowedVideoCodec;
  const audioCodec = aNorm as AllowedAudioCodec;
  return {
    videoCodec,
    audioCodec,
    videoDescriptor: ALLOWED_VIDEO_CODECS[videoCodec],
    audioDescriptor: ALLOWED_AUDIO_CODECS[audioCodec],
  };
}

// -----------------------------------------------------------------------------
// TimelineStudioEngine
// -----------------------------------------------------------------------------

interface MutableTimeline {
  readonly id: string;
  readonly title: string;
  readonly ownerId: string;
  readonly fps: number;
  readonly width: number;
  readonly height: number;
  readonly sampleRateHz: number;
  readonly tracks: TimelineTrack[];
  readonly createdAt: string;
  updatedAt: string;
}

export interface TimelineStudioEngineOptions {
  readonly now?: () => number;
}

export class TimelineStudioEngine {
  private readonly now: () => number;
  private readonly timelines = new Map<string, MutableTimeline>();

  constructor(options: TimelineStudioEngineOptions = {}) {
    this.now = options.now ?? (() => Date.now());
  }

  private getMutableTimeline(timelineId: string): MutableTimeline {
    const tl = this.timelines.get(timelineId);
    if (!tl) {
      throw new TimelineError(
        'TIMELINE_NOT_FOUND',
        `Timeline "${timelineId}" not found`,
        404,
        { timelineId },
      );
    }
    return tl;
  }

  private toSnapshot(tl: MutableTimeline): TimelineProject {
    let maxEndFrame = 0;
    for (const track of tl.tracks) {
      for (const clip of track.clips) {
        if (clip.endFrame > maxEndFrame) {
          maxEndFrame = clip.endFrame;
        }
      }
    }
    return {
      id: tl.id,
      title: tl.title,
      ownerId: tl.ownerId,
      fps: tl.fps,
      width: tl.width,
      height: tl.height,
      sampleRateHz: tl.sampleRateHz,
      tracks: tl.tracks.map((tr) => ({
        ...tr,
        clips: [...tr.clips],
      })),
      totalDurationFrames: maxEndFrame,
      totalDurationMs: framesToMs(maxEndFrame, tl.fps),
      createdAt: tl.createdAt,
      updatedAt: tl.updatedAt,
    };
  }

  private buildClip(
    params: {
      id: string;
      trackId: string;
      trackType: TrackType;
      assetId: string;
      name: string;
      startFrame: number;
      durationFrames: number;
      sourceInFrame: number;
      keyframes?: Readonly<Record<string, readonly Keyframe[]>>;
      captionText?: string;
      metadata?: Readonly<Record<string, unknown>>;
    },
    fps: number,
  ): TimelineClip {
    const endFrame = params.startFrame + params.durationFrames;
    const sourceOutFrame = params.sourceInFrame + params.durationFrames;
    return Object.freeze({
      id: params.id,
      trackId: params.trackId,
      trackType: params.trackType,
      assetId: params.assetId,
      name: params.name,
      startFrame: params.startFrame,
      durationFrames: params.durationFrames,
      endFrame,
      startMs: framesToMs(params.startFrame, fps),
      durationMs: framesToMs(params.durationFrames, fps),
      endMs: framesToMs(endFrame, fps),
      sourceInFrame: params.sourceInFrame,
      sourceOutFrame,
      keyframes: normalizeKeyframesMap(params.keyframes),
      ...(params.captionText !== undefined ? { captionText: params.captionText } : {}),
      ...(params.metadata !== undefined ? { metadata: Object.freeze({ ...params.metadata }) } : {}),
    });
  }

  public getTimelineCount(): number {
    return this.timelines.size;
  }

  /**
   * Create a new multi-track timeline project.
   */
  public createTimeline(input: CreateTimelineInput): TimelineProject {
    const title = input.title?.trim();
    if (!title) {
      throw new TimelineError('INVALID_INPUT', 'Timeline title is required', 400);
    }

    const fps = input.fps ?? 30;
    if (!Number.isFinite(fps) || fps <= 0 || fps > 240) {
      throw new TimelineError('INVALID_INPUT', 'Timeline fps must be between 1 and 240', 400);
    }

    const width = input.width ?? 1920;
    const height = input.height ?? 1080;
    if (
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      width < 128 ||
      height < 128 ||
      width > 7680 ||
      height > 4320
    ) {
      throw new TimelineError(
        'INVALID_INPUT',
        'Timeline width/height must be valid integers between 128x128 and 7680x4320',
        400,
      );
    }

    const nowIso = new Date(this.now()).toISOString();
    const id = `tl_${randomUUID().replace(/-/g, '').slice(0, 16)}`;

    const tracks: TimelineTrack[] =
      input.defaultTracks === false
        ? []
        : [
            { id: `trk_v1_${id.slice(-6)}`, name: 'Video 1', type: 'VIDEO', index: 0, muted: false, locked: false, clips: [] },
            { id: `trk_m1_${id.slice(-6)}`, name: 'Motion 1', type: 'MOTION', index: 1, muted: false, locked: false, clips: [] },
            { id: `trk_a1_${id.slice(-6)}`, name: 'Audio 1', type: 'AUDIO', index: 2, muted: false, locked: false, clips: [] },
            { id: `trk_c1_${id.slice(-6)}`, name: 'Captions 1', type: 'CAPTION', index: 3, muted: false, locked: false, clips: [] },
          ];

    const tl: MutableTimeline = {
      id,
      title,
      ownerId: input.ownerId?.trim() || 'studio-creator',
      fps,
      width,
      height,
      sampleRateHz: input.sampleRateHz ?? 48_000,
      tracks,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.timelines.set(id, tl);
    return this.toSnapshot(tl);
  }

  public getTimeline(timelineId: string): TimelineProject {
    return this.toSnapshot(this.getMutableTimeline(timelineId));
  }

  public addTrack(timelineId: string, input: AddTrackInput): TimelineTrack {
    const tl = this.getMutableTimeline(timelineId);
    const name = input.name?.trim();
    if (!name) {
      throw new TimelineError('INVALID_INPUT', 'Track name is required', 400);
    }
    const validTypes: readonly TrackType[] = ['VIDEO', 'AUDIO', 'MOTION', 'CAPTION'];
    if (!validTypes.includes(input.type)) {
      throw new TimelineError(
        'INVALID_INPUT',
        `Track type must be one of: ${validTypes.join(', ')}`,
        400,
      );
    }

    const track: TimelineTrack = {
      id: `trk_${randomUUID().replace(/-/g, '').slice(0, 12)}`,
      name,
      type: input.type,
      index: tl.tracks.length,
      muted: false,
      locked: false,
      clips: [],
    };
    tl.tracks.push(track);
    tl.updatedAt = new Date(this.now()).toISOString();
    return { ...track, clips: [] };
  }

  /**
   * Find all interval overlaps across a track or entire timeline.
   */
  public findOverlaps(timelineId: string, trackId?: string): readonly ClipOverlapConflict[] {
    const tl = this.getMutableTimeline(timelineId);
    const targets = trackId ? tl.tracks.filter((t) => t.id === trackId) : tl.tracks;
    const conflicts: ClipOverlapConflict[] = [];

    for (const track of targets) {
      const sorted = [...track.clips].sort((a, b) => a.startFrame - b.startFrame);
      for (let i = 0; i < sorted.length; i++) {
        const a = sorted[i]!;
        for (let j = i + 1; j < sorted.length; j++) {
          const b = sorted[j]!;
          if (b.startFrame >= a.endFrame) {
            break;
          }
          const overlapStart = Math.max(a.startFrame, b.startFrame);
          const overlapEnd = Math.min(a.endFrame, b.endFrame);
          if (overlapEnd > overlapStart) {
            conflicts.push({
              trackId: track.id,
              clipAId: a.id,
              clipBId: b.id,
              overlapStartFrame: overlapStart,
              overlapEndFrame: overlapEnd,
              overlapFrames: overlapEnd - overlapStart,
            });
          }
        }
      }
    }
    return conflicts;
  }

  private assertNoOverlapOnTrack(
    track: TimelineTrack,
    startFrame: number,
    endFrame: number,
    ignoreClipId?: string,
  ): void {
    const overlappingIds: string[] = [];
    for (const existing of track.clips) {
      if (ignoreClipId && existing.id === ignoreClipId) {
        continue;
      }
      if (startFrame < existing.endFrame && existing.startFrame < endFrame) {
        overlappingIds.push(existing.id);
      }
    }
    if (overlappingIds.length > 0) {
      throw new TimelineError(
        'CLIP_OVERLAP',
        `Clip interval [${startFrame}, ${endFrame}) overlaps existing clip(s) on track "${track.id}": ${overlappingIds.join(', ')}`,
        409,
        {
          trackId: track.id,
          startFrame,
          endFrame,
          overlappingClipIds: overlappingIds,
        },
      );
    }
  }

  /**
   * Insert a clip onto a track with integer-frame snapping and overlap detection.
   */
  public insertClip(timelineId: string, input: InsertClipInput): TimelineClip {
    const tl = this.getMutableTimeline(timelineId);
    const assetId = input.assetId?.trim();
    if (!assetId) {
      throw new TimelineError('INVALID_INPUT', 'Clip assetId is required', 400);
    }

    let track: TimelineTrack | undefined;
    if (input.trackId) {
      track = tl.tracks.find((t) => t.id === input.trackId);
    } else if (input.trackType) {
      track = tl.tracks.find((t) => t.type === input.trackType);
    } else {
      track = tl.tracks[0];
    }

    if (!track) {
      throw new TimelineError(
        'TRACK_NOT_FOUND',
        `Target track not found in timeline "${timelineId}"`,
        404,
        { trackId: input.trackId ?? null, trackType: input.trackType ?? null },
      );
    }

    const startFrame =
      input.startFrame !== undefined
        ? Math.trunc(input.startFrame)
        : input.startMs !== undefined
          ? msToFrames(input.startMs, tl.fps)
          : 0;

    const durationFrames =
      input.durationFrames !== undefined
        ? Math.trunc(input.durationFrames)
        : input.durationMs !== undefined
          ? msToFrames(input.durationMs, tl.fps)
          : 0;

    if (startFrame < 0) {
      throw new TimelineError('INVALID_INPUT', 'Clip startFrame must be >= 0', 400);
    }
    if (durationFrames < 1) {
      throw new TimelineError('INVALID_INPUT', 'Clip durationFrames must be >= 1', 400);
    }

    const sourceInFrame = input.sourceInFrame !== undefined ? Math.trunc(input.sourceInFrame) : 0;
    if (sourceInFrame < 0) {
      throw new TimelineError('INVALID_INPUT', 'Clip sourceInFrame must be >= 0', 400);
    }

    const endFrame = startFrame + durationFrames;
    if (input.allowOverlap !== true) {
      this.assertNoOverlapOnTrack(track, startFrame, endFrame);
    }

    const clip = this.buildClip(
      {
        id: `clip_${randomUUID().replace(/-/g, '').slice(0, 14)}`,
        trackId: track.id,
        trackType: track.type,
        assetId,
        name: input.name?.trim() || assetId,
        startFrame,
        durationFrames,
        sourceInFrame,
        keyframes: input.keyframes,
        captionText: input.captionText,
        metadata: input.metadata,
      },
      tl.fps,
    );

    track.clips.push(clip);
    track.clips.sort((a, b) => a.startFrame - b.startFrame);
    tl.updatedAt = new Date(this.now()).toISOString();
    return clip;
  }

  private findClipLocation(
    tl: MutableTimeline,
    clipId: string,
  ): { track: TimelineTrack; clipIndex: number; clip: TimelineClip } {
    for (const track of tl.tracks) {
      const idx = track.clips.findIndex((c) => c.id === clipId);
      if (idx !== -1) {
        return { track, clipIndex: idx, clip: track.clips[idx]! };
      }
    }
    throw new TimelineError(
      'CLIP_NOT_FOUND',
      `Clip "${clipId}" not found in timeline "${tl.id}"`,
      404,
      { timelineId: tl.id, clipId },
    );
  }

  /**
   * Frame-accurate clip split preserving exact total frame count, contiguous source
   * in/out offsets, and interpolated boundary keyframes across left & right clips.
   */
  public splitClip(
    timelineId: string,
    clipId: string,
    splitPoint: number | SplitClipInput,
  ): SplitClipResult {
    const tl = this.getMutableTimeline(timelineId);
    const { track, clipIndex, clip } = this.findClipLocation(tl, clipId);

    const splitFrame =
      typeof splitPoint === 'number'
        ? Math.trunc(splitPoint)
        : splitPoint.splitFrame !== undefined
          ? Math.trunc(splitPoint.splitFrame)
          : splitPoint.splitMs !== undefined
            ? msToFrames(splitPoint.splitMs, tl.fps)
            : NaN;

    if (!Number.isInteger(splitFrame) || splitFrame <= clip.startFrame || splitFrame >= clip.endFrame) {
      throw new TimelineError(
        'INVALID_SPLIT_POINT',
        `Split frame ${splitFrame} must lie strictly inside clip bounds (${clip.startFrame}, ${clip.endFrame})`,
        400,
        { clipId, startFrame: clip.startFrame, endFrame: clip.endFrame, splitFrame },
      );
    }

    const leftDurationFrames = splitFrame - clip.startFrame;
    const rightDurationFrames = clip.endFrame - splitFrame;

    // Split per-property keyframes at clip-relative `leftDurationFrames`
    const leftKeyframes: Record<string, Keyframe[]> = {};
    const rightKeyframes: Record<string, Keyframe[]> = {};

    for (const [prop, list] of Object.entries(clip.keyframes)) {
      if (list.length === 0) {
        continue;
      }
      const boundaryValue = evaluateKeyframe(list, leftDurationFrames);
      const leftList = list.filter((k) => k.frame < leftDurationFrames);
      const rightList = list
        .filter((k) => k.frame > leftDurationFrames)
        .map((k) => ({ ...k, frame: k.frame - leftDurationFrames }));
      const exactAtCut = list.find((k) => k.frame === leftDurationFrames);

      leftList.push({
        frame: leftDurationFrames,
        value: exactAtCut ? exactAtCut.value : boundaryValue,
        ...(exactAtCut?.easing ? { easing: exactAtCut.easing } : {}),
      });
      rightList.unshift({
        frame: 0,
        value: exactAtCut ? exactAtCut.value : boundaryValue,
        ...(exactAtCut?.easing ? { easing: exactAtCut.easing } : {}),
      });

      leftKeyframes[prop] = leftList;
      rightKeyframes[prop] = rightList;
    }

    const leftClip = this.buildClip(
      {
        id: `${clip.id}_L`,
        trackId: track.id,
        trackType: track.type,
        assetId: clip.assetId,
        name: `${clip.name} (Part 1)`,
        startFrame: clip.startFrame,
        durationFrames: leftDurationFrames,
        sourceInFrame: clip.sourceInFrame,
        keyframes: leftKeyframes,
        captionText: clip.captionText,
        metadata: clip.metadata,
      },
      tl.fps,
    );

    const rightClip = this.buildClip(
      {
        id: `${clip.id}_R`,
        trackId: track.id,
        trackType: track.type,
        assetId: clip.assetId,
        name: `${clip.name} (Part 2)`,
        startFrame: splitFrame,
        durationFrames: rightDurationFrames,
        sourceInFrame: clip.sourceInFrame + leftDurationFrames,
        keyframes: rightKeyframes,
        captionText: clip.captionText,
        metadata: clip.metadata,
      },
      tl.fps,
    );

    track.clips.splice(clipIndex, 1, leftClip, rightClip);
    track.clips.sort((a, b) => a.startFrame - b.startFrame);
    tl.updatedAt = new Date(this.now()).toISOString();

    return {
      originalClipId: clip.id,
      trackId: track.id,
      splitFrame,
      splitMs: framesToMs(splitFrame, tl.fps),
      leftClip,
      rightClip,
    };
  }

  /**
   * Frame-accurate clip in/out trim with source offset adjustment and neighbor collision checks.
   */
  public trimClip(timelineId: string, clipId: string, input: TrimClipInput): TimelineClip {
    const tl = this.getMutableTimeline(timelineId);
    const { track, clipIndex, clip } = this.findClipLocation(tl, clipId);

    const nextStartFrame =
      input.newStartFrame !== undefined
        ? Math.trunc(input.newStartFrame)
        : input.trimStartFrames !== undefined
          ? clip.startFrame + Math.trunc(input.trimStartFrames)
          : clip.startFrame;

    const nextEndFrame =
      input.newEndFrame !== undefined
        ? Math.trunc(input.newEndFrame)
        : input.newDurationFrames !== undefined
          ? nextStartFrame + Math.trunc(input.newDurationFrames)
          : input.trimEndFrames !== undefined
            ? clip.endFrame - Math.trunc(input.trimEndFrames)
            : clip.endFrame;

    if (nextStartFrame < 0 || nextEndFrame <= nextStartFrame) {
      throw new TimelineError(
        'INVALID_TRIM_BOUNDS',
        `Invalid trim interval [${nextStartFrame}, ${nextEndFrame}) for clip "${clipId}"`,
        400,
        { clipId, nextStartFrame, nextEndFrame },
      );
    }

    const startDelta = nextStartFrame - clip.startFrame;
    const nextSourceInFrame = clip.sourceInFrame + startDelta;
    if (nextSourceInFrame < 0) {
      throw new TimelineError(
        'INVALID_TRIM_BOUNDS',
        `Trimming start before media head results in negative sourceInFrame (${nextSourceInFrame})`,
        400,
        { clipId, nextSourceInFrame },
      );
    }

    if (input.allowOverlap !== true) {
      this.assertNoOverlapOnTrack(track, nextStartFrame, nextEndFrame, clip.id);
    }

    const nextDurationFrames = nextEndFrame - nextStartFrame;

    // Re-base keyframes relative to trimmed in-point and clamp to new clip duration
    const trimmedKeyframes: Record<string, Keyframe[]> = {};
    for (const [prop, list] of Object.entries(clip.keyframes)) {
      if (list.length === 0) {
        continue;
      }
      const adjusted: Keyframe[] = [];
      for (const kf of list) {
        const shiftedFrame = kf.frame - startDelta;
        if (shiftedFrame >= 0 && shiftedFrame <= nextDurationFrames) {
          adjusted.push({ ...kf, frame: shiftedFrame });
        }
      }
      if (adjusted.length === 0) {
        adjusted.push(
          { frame: 0, value: evaluateKeyframe(list, startDelta) },
          { frame: nextDurationFrames, value: evaluateKeyframe(list, startDelta + nextDurationFrames) },
        );
      }
      trimmedKeyframes[prop] = adjusted;
    }

    const updated = this.buildClip(
      {
        id: clip.id,
        trackId: track.id,
        trackType: track.type,
        assetId: clip.assetId,
        name: clip.name,
        startFrame: nextStartFrame,
        durationFrames: nextDurationFrames,
        sourceInFrame: nextSourceInFrame,
        keyframes: trimmedKeyframes,
        captionText: clip.captionText,
        metadata: clip.metadata,
      },
      tl.fps,
    );

    track.clips.splice(clipIndex, 1, updated);
    track.clips.sort((a, b) => a.startFrame - b.startFrame);
    tl.updatedAt = new Date(this.now()).toISOString();
    return updated;
  }

  /**
   * Evaluate a clip's keyframed property at a given timeline frame.
   */
  public evaluateClipProperty(
    timelineId: string,
    clipId: string,
    property: string,
    timelineFrame: number,
  ): number {
    const tl = this.getMutableTimeline(timelineId);
    const { clip } = this.findClipLocation(tl, clipId);
    const trackKeyframes = clip.keyframes[property];
    if (!trackKeyframes || trackKeyframes.length === 0) {
      throw new TimelineError(
        'INVALID_INPUT',
        `Clip "${clipId}" has no keyframes for property "${property}"`,
        400,
      );
    }
    const localFrame = timelineFrame - clip.startFrame;
    return evaluateKeyframe(trackKeyframes, localFrame);
  }

  /**
   * Generate word-synced kinetic captions on a CAPTION track with pop/ease keyframes
   * and standard SRT + WebVTT outputs.
   */
  public generateKineticCaptions(
    timelineId: string,
    input: GenerateKineticCaptionsInput,
  ): KineticCaptionsResult {
    const tl = this.getMutableTimeline(timelineId);
    if (!input.segments || input.segments.length === 0) {
      throw new TimelineError('INVALID_INPUT', 'At least one caption segment is required', 400);
    }

    const style: KineticCaptionStyle = input.style ?? 'VIRAL_POP';
    const maxWordsPerCue = Math.max(1, Math.min(12, Math.trunc(input.maxWordsPerCue ?? 3)));

    let captionTrack = input.trackId
      ? tl.tracks.find((t) => t.id === input.trackId && t.type === 'CAPTION')
      : tl.tracks.find((t) => t.type === 'CAPTION');

    if (!captionTrack) {
      captionTrack = {
        id: `trk_cap_${randomUUID().replace(/-/g, '').slice(0, 10)}`,
        name: 'Kinetic Captions',
        type: 'CAPTION',
        index: tl.tracks.length,
        muted: false,
        locked: false,
        clips: [],
      };
      tl.tracks.push(captionTrack);
    }

    const createdClips: TimelineClip[] = [];
    const srtBlocks: string[] = [];
    const vttBlocks: string[] = ['WEBVTT', ''];
    let cueIndex = 1;

    for (const seg of input.segments) {
      const words = seg.text.trim().split(/\s+/).filter(Boolean);
      if (words.length === 0 || seg.endMs <= seg.startMs) {
        continue;
      }

      const chunks: string[] = [];
      for (let i = 0; i < words.length; i += maxWordsPerCue) {
        chunks.push(words.slice(i, i + maxWordsPerCue).join(' '));
      }

      const segStartFrame = msToFrames(seg.startMs, tl.fps);
      const segEndFrame = Math.max(segStartFrame + chunks.length, msToFrames(seg.endMs, tl.fps));
      const totalSegFrames = segEndFrame - segStartFrame;

      let cursorFrame = segStartFrame;
      for (let i = 0; i < chunks.length; i++) {
        const chunkText = chunks[i]!;
        const remainingChunks = chunks.length - i;
        const remainingFrames = segEndFrame - cursorFrame;
        const chunkFrames = Math.max(1, Math.floor(remainingFrames / remainingChunks));
        const peakFrame = Math.max(1, Math.min(4, Math.floor(chunkFrames * 0.25)));
        const settleFrame = Math.max(peakFrame, Math.min(8, Math.floor(chunkFrames * 0.5)));

        const keyframes: Record<string, readonly Keyframe[]> =
          style === 'MINIMAL_CINEMA'
            ? {
                opacity: [
                  { frame: 0, value: 0, easing: 'EASE_OUT' },
                  { frame: peakFrame, value: 1, easing: 'LINEAR' },
                  { frame: chunkFrames, value: 1 },
                ],
              }
            : {
                scale: [
                  { frame: 0, value: 0.85, easing: 'EASE_OUT' },
                  { frame: peakFrame, value: 1.08, easing: 'EASE_IN_OUT' },
                  { frame: settleFrame, value: 1.0, easing: 'LINEAR' },
                  { frame: chunkFrames, value: 1.0 },
                ],
                opacity: [
                  { frame: 0, value: 0, easing: 'EASE_OUT' },
                  { frame: peakFrame, value: 1, easing: 'LINEAR' },
                  { frame: chunkFrames, value: 1 },
                ],
                translateY: [
                  { frame: 0, value: 18, easing: 'EASE_OUT' },
                  { frame: settleFrame, value: 0, easing: 'LINEAR' },
                  { frame: chunkFrames, value: 0 },
                ],
              };

        const clip = this.insertClip(timelineId, {
          trackId: captionTrack.id,
          assetId: `caption:${style.toLowerCase()}:${cueIndex}`,
          name: `Caption #${cueIndex}`,
          startFrame: cursorFrame,
          durationFrames: chunkFrames,
          captionText: chunkText,
          keyframes,
          metadata: {
            style,
            speaker: seg.speaker ?? null,
            cueIndex,
            segmentTotalFrames: totalSegFrames,
          },
          allowOverlap: false,
        });

        createdClips.push(clip);
        srtBlocks.push(
          `${cueIndex}\n${formatSubtitleTimestamp(clip.startMs, ',')} --> ${formatSubtitleTimestamp(clip.endMs, ',')}\n${chunkText}\n`,
        );
        vttBlocks.push(
          `${formatSubtitleTimestamp(clip.startMs, '.')} --> ${formatSubtitleTimestamp(clip.endMs, '.')}\n${chunkText}\n`,
        );

        cursorFrame += chunkFrames;
        cueIndex += 1;
      }
    }

    return {
      timelineId: tl.id,
      trackId: captionTrack.id,
      style,
      clips: createdClips,
      srt: srtBlocks.join('\n').trim(),
      vtt: vttBlocks.join('\n').trim(),
    };
  }

  /**
   * Plan a timeline export with strict LGPL-only codec firewall and local-free vs cloud credit metering.
   */
  public planExport(timelineId: string, input: PlanExportInput = {}): TimelineExportPlan {
    const tl = this.getMutableTimeline(timelineId);
    const snapshot = this.toSnapshot(tl);

    const videoCodecRaw = input.videoCodec ?? 'av1';
    const audioCodecRaw = input.audioCodec ?? 'opus';

    // STRICT LGPL-ONLY CODEC GUARDRAIL — FAILS CLOSED 403 BANNED_GPL_CODEC on libx264/libx265/xvid!
    const { videoCodec, audioCodec, videoDescriptor, audioDescriptor } = assertLgplCodecPolicy(
      videoCodecRaw,
      audioCodecRaw,
    );

    const width = input.width ?? tl.width;
    const height = input.height ?? tl.height;
    const fps = input.fps ?? tl.fps;
    if (width < 128 || height < 128 || fps <= 0) {
      throw new TimelineError('INVALID_INPUT', 'Export width, height, and fps must be positive', 400);
    }

    const isAbove1080p = width * height > 1920 * 1080;
    const target: ExportTargetMode =
      input.target ?? (isAbove1080p ? 'CLOUD_PRO' : 'LOCAL_WASM');

    // Enforce Cloud Pro burst automatically when exporting > 1080p (e.g. 4K 3840x2160)
    const effectiveTarget: ExportTargetMode =
      target === 'LOCAL_WASM' && isAbove1080p ? 'CLOUD_PRO' : target;

    const container: ExportContainer = input.container ?? videoDescriptor.defaultContainer;
    const durationFrames = Math.max(snapshot.totalDurationFrames, tl.fps); // minimum 1s floor for billing calculation
    const durationSeconds = Math.max(1, Math.ceil(durationFrames / tl.fps));

    const activeTrackCount = tl.tracks.filter((t) => t.clips.length > 0).length;
    const totalClips = tl.tracks.reduce((acc, t) => acc + t.clips.length, 0);

    const ffmpegArgs = [
      '-hide_banner',
      '-y',
      '-r',
      String(fps),
      '-s',
      `${width}x${height}`,
      '-c:v',
      videoDescriptor.ffmpegEncoder,
      '-c:a',
      audioDescriptor.ffmpegEncoder,
      ...(input.bitrateKbps ? ['-b:v', `${Math.trunc(input.bitrateKbps)}k`] : []),
      '-movflags',
      '+faststart',
      `output.${container}`,
    ];

    if (effectiveTarget === 'LOCAL_WASM') {
      return {
        timelineId: tl.id,
        target: 'LOCAL_WASM',
        billingTier: 'FREE_ON_DEVICE',
        estimatedCredits: 0,
        requiresQuantPayUsageGate: false,
        usageGate: null,
        executionEngine: 'quant-film-wasm-lgpl',
        width,
        height,
        fps,
        durationFrames: snapshot.totalDurationFrames,
        durationSeconds: Math.round((snapshot.totalDurationFrames / tl.fps) * 1000) / 1000,
        container,
        videoCodec,
        audioCodec,
        ffmpegArgs,
        codecCompliance: {
          policy: 'LGPL_AND_PERMISSIVE_ONLY',
          gplFreeVerified: true,
          videoCodecLicense: videoDescriptor.license,
          audioCodecLicense: audioDescriptor.license,
        },
      };
    }

    // Cloud 4K / Pro burst credit estimation for QuantPay UsageGate
    const pixels = width * height;
    const resolutionMultiplier =
      pixels >= 3840 * 2160 ? 3.0 : pixels >= 2560 * 1440 ? 1.8 : 1.0;
    const fpsMultiplier = fps > 30 ? 1.5 : 1.0;
    const codecMultiplier = videoDescriptor.computeWeight;
    const trackComplexityMultiplier =
      1 + Math.min(1.5, activeTrackCount * 0.1 + totalClips * 0.02);

    const baseCreditsPerMinute = 20;
    const estimatedCredits = Math.max(
      5,
      Math.ceil(
        (durationSeconds / 60) *
          baseCreditsPerMinute *
          resolutionMultiplier *
          fpsMultiplier *
          codecMultiplier *
          trackComplexityMultiplier,
      ),
    );

    const usageGate: QuantPayUsageGateEstimate = {
      meterName: 'studio.cloud_render.credits',
      currency: 'QUANT_CREDITS',
      estimatedCredits,
      failClosed: true,
      approvalRequiredForMcp: true,
      breakdown: {
        durationSeconds,
        resolutionMultiplier,
        fpsMultiplier,
        codecMultiplier,
        trackComplexityMultiplier: Math.round(trackComplexityMultiplier * 1000) / 1000,
      },
    };

    return {
      timelineId: tl.id,
      target: 'CLOUD_PRO',
      billingTier: 'CLOUD_PRO_BURST',
      estimatedCredits,
      requiresQuantPayUsageGate: true,
      usageGate,
      executionEngine: 'quant-cloud-render-lgpl',
      width,
      height,
      fps,
      durationFrames: snapshot.totalDurationFrames,
      durationSeconds: Math.round((snapshot.totalDurationFrames / tl.fps) * 1000) / 1000,
      container,
      videoCodec,
      audioCodec,
      ffmpegArgs,
      codecCompliance: {
        policy: 'LGPL_AND_PERMISSIVE_ONLY',
        gplFreeVerified: true,
        videoCodecLicense: videoDescriptor.license,
        audioCodecLicense: audioDescriptor.license,
      },
    };
  }
}
