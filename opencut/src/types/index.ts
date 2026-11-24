export type TrackType = 'VIDEO' | 'AUDIO' | 'MOTION' | 'CAPTION';
export type EasingMode = 'LINEAR' | 'EASE_IN' | 'EASE_OUT' | 'EASE_IN_OUT' | 'STEP' | 'CUBIC_BEZIER';

export interface Keyframe {
  readonly frame: number;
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

export interface CreativeEngineDescriptor {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly category: string;
  readonly license: string;
  readonly wasmMemoryLimitMb: number;
  readonly requiresSharedArrayBuffer: boolean;
  readonly webGpuPreferred: boolean;
}
