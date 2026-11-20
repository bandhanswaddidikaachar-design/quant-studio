import { afterEach, describe, expect, it } from 'vitest';
import {
  CreativeEngineRegistry,
  CreativeRegistryError,
  FORBIDDEN_UPSTREAM_TRADEMARKS,
  Higgsfield3DAndGameEngine,
  TimelineError,
  TimelineStudioEngine,
  assertPermissiveLicense,
  assertZeroTrademarks,
  computeBundleManifestDigest,
  computeSha256Hex,
  createQuantStudioServer,
  evaluateKeyframe,
  type QuantStudioServerInstance,
} from '../src/index.js';

describe('CreativeEngineRegistry (10 Rust/WASM Core Engines + Graphite + OpenCut)', () => {
  it('registers all 10 permissive Rust/WASM core engines plus Graphite and OpenCut with zero leaked upstream trademarks', () => {
    const registry = new CreativeEngineRegistry();
    const engines = registry.listEngines();

    expect(engines).toHaveLength(12);
    const coreEngines = engines.filter((e) => e.group === 'quant-creative-core');
    expect(coreEngines).toHaveLength(10);

    const titles = engines.map((e) => e.title);
    expect(titles).toEqual([
      'Quant Photo',
      'Quant Light',
      'Quant Vector',
      'Quant Film',
      'Quant Motion',
      'Quant Sound',
      'Quant Design',
      'Quant Publish',
      'Quant CAD',
      'Quant Animate',
      'Quant Procedural',
      'Quant Cut',
    ]);

    // Strict zero-trademark check across entire public payload
    const serialized = JSON.stringify(engines);
    for (const forbidden of FORBIDDEN_UPSTREAM_TRADEMARKS) {
      expect(serialized.toLowerCase()).not.toContain(forbidden.toLowerCase());
    }
    expect(() => assertZeroTrademarks(engines)).not.toThrow();

    // Compliance ledger still traces all 12 permissive upstreams for NOTICES.txt auditing
    const ledger = registry.getComplianceLedger();
    expect(ledger).toHaveLength(12);
    expect(ledger.map((l) => l.upstreamRepo)).toEqual(
      expect.arrayContaining([
        'storytold/photocraft',
        'storytold/lightcraft',
        'storytold/vectorcraft',
        'storytold/filmcraft',
        'storytold/effectcraft',
        'storytold/soundcraft',
        'storytold/figcraft',
        'storytold/designcraft',
        'storytold/cadcraft',
        'storytold/anicraft',
        'GraphiteEditor/Graphite',
        'OpenCut-app/OpenCut',
      ]),
    );
  });

  it('throws TRADEMARK_LEAK_BLOCKED when any user-facing UI string leaks upstream trademarks', () => {
    expect(() => assertZeroTrademarks({ title: 'ArtCraft Studio' })).toThrow(CreativeRegistryError);
    expect(() => assertZeroTrademarks('PhotoCraft Pro Editor')).toThrow(/TRADEMARK_LEAK_BLOCKED|PhotoCraft/i);
    expect(() => assertZeroTrademarks(['Quant Film', 'FilmCraft Legacy'])).toThrow(CreativeRegistryError);
    expect(() => assertZeroTrademarks('AniCraft 2D')).toThrow(CreativeRegistryError);

    const registry = new CreativeEngineRegistry();
    expect(() =>
      registry.registerPlugin({
        id: 'quant-leaky',
        title: 'PhotoCraft Clone',
        subtitle: 'Should fail',
        category: 'raster-photo',
        description: 'Clean desc',
        license: 'MIT',
        upstreamRepo: 'example/permissive-raster',
        capabilities: ['layers'],
        supportedExtensions: ['.png'],
        supportedMimeTypes: ['image/png'],
      }),
    ).toThrow(CreativeRegistryError);
  });

  it('blocks AGPL, GPL, unlicensed plugins, static LGPL, direct Blender linking, and artcraft-services', () => {
    const registry = new CreativeEngineRegistry();

    const blockedCases = [
      { id: 'agpl-plugin', license: 'AGPL-3.0', upstreamRepo: 'vendor/agpl-fx' },
      { id: 'gpl-plugin', license: 'GPL-3.0-only', upstreamRepo: 'vendor/gpl-fx' },
      { id: 'unlicensed-plugin', license: '', upstreamRepo: 'vendor/no-license' },
      { id: 'lgpl-wasm-plugin', license: 'LGPL-2.1-only', upstreamRepo: 'vendor/lgpl-static', linkingMode: 'wasm' as const },
      { id: 'banned-services', license: 'MIT', upstreamRepo: 'storytold/artcraft-services' },
      { id: 'banned-blender', license: 'MIT', upstreamRepo: 'blender/blender', linkingMode: 'cdylib-ffi' as const },
    ];

    for (const c of blockedCases) {
      expect(() =>
        registry.registerPlugin({
          id: c.id,
          title: 'Quant Safe Name',
          subtitle: 'Subtitle',
          category: 'motion-vfx',
          description: 'Description',
          license: c.license,
          upstreamRepo: c.upstreamRepo,
          linkingMode: c.linkingMode,
          capabilities: ['fx'],
          supportedExtensions: ['.fx'],
          supportedMimeTypes: ['application/octet-stream'],
        }),
      ).toThrow(CreativeRegistryError);
    }

    // Dynamic-binary LGPL and external-ipc Blender metadata pass firewall
    expect(() =>
      assertPermissiveLicense({
        packageId: 'ffmpeg-lgpl',
        license: 'LGPL-2.1-only',
        linkingMode: 'dynamic-binary',
      }),
    ).not.toThrow();
    expect(() =>
      assertPermissiveLicense({
        packageId: 'blender-mcp-bridge',
        upstreamRepo: 'blender-external-ipc',
        license: 'MIT',
        linkingMode: 'external-ipc',
      }),
    ).not.toThrow();
  });

  it('resolves WASM Web Worker + native cdylib FFI launch plans and verifies SHA-256 bundles', () => {
    const registry = new CreativeEngineRegistry();

    const winPlan = registry.resolveLaunchPlan({
      engineId: 'quant-film',
      target: 'native-ffi-cdylib',
      platform: 'win32',
      arch: 'x64',
    });
    expect(winPlan.wasmWorker.zeroServerCompute).toBe(true);
    expect(winPlan.wasmWorker.requiresSharedArrayBuffer).toBe(true);
    expect(winPlan.nativeFfi.libraryFileName).toBe('quant_film_core.dll');
    expect(winPlan.nativeFfi.exportedSymbols).toContain('quant_engine_execute');

    const macPlan = registry.resolveLaunchPlan({
      engineId: 'quant-cad',
      target: 'native-ffi-cdylib',
      platform: 'darwin',
      arch: 'arm64',
    });
    expect(macPlan.nativeFfi.libraryFileName).toBe('libquant_cad_core.dylib');

    const wasmBytes = Buffer.from('0061736d01000000-quant-photo-wasm-binary', 'utf8');
    const glueBytes = Buffer.from('export function boot() { return true; }', 'utf8');
    const files = {
      'quant-photo.wasm': computeSha256Hex(wasmBytes),
      'quant-photo.js': computeSha256Hex(glueBytes),
    };
    const manifest = registry.registerBundleManifest({
      engineId: 'quant-photo',
      version: '3.0.0',
      target: 'wasm-web-worker',
      license: 'MIT OR Apache-2.0',
      uiTitle: 'Quant Photo',
      files,
      manifestSha256: computeBundleManifestDigest(files),
    });

    const ok = registry.verifyCreativeBundle({
      engineId: 'quant-photo',
      target: 'wasm-web-worker',
      artifacts: {
        'quant-photo.wasm': wasmBytes,
        'quant-photo.js': glueBytes,
      },
    });
    expect(ok.verified).toBe(true);
    expect(ok.verifiedFiles).toEqual(['quant-photo.wasm', 'quant-photo.js']);
    expect(ok.tamperedFiles).toHaveLength(0);
    expect(manifest.manifestSha256).toHaveLength(64);

    // 1-byte tampered WASM fails closed!
    const tamperedBytes = Buffer.from(wasmBytes);
    tamperedBytes[0] = tamperedBytes[0]! ^ 0xff;
    const tampered = registry.verifyCreativeBundle({
      engineId: 'quant-photo',
      target: 'wasm-web-worker',
      artifacts: {
        'quant-photo.wasm': tamperedBytes,
        'quant-photo.js': glueBytes,
      },
    });
    expect(tampered.verified).toBe(false);
    expect(tampered.tamperedFiles).toHaveLength(1);
    expect(tampered.tamperedFiles[0]?.path).toBe('quant-photo.wasm');
  });
});

describe('TimelineStudioEngine (OpenCut + Quant Film Multi-Track NLE & LGPL Codec Firewall)', () => {
  it('supports multi-track insertion, overlap detection, exact frame-accurate splitClip, trimClip, keyframes, and kinetic captions', () => {
    const engine = new TimelineStudioEngine();
    const tl = engine.createTimeline({ title: 'Launch Reel', fps: 30, width: 1920, height: 1080 });
    expect(tl.tracks.map((t) => t.type)).toEqual(['VIDEO', 'MOTION', 'AUDIO', 'CAPTION']);

    const videoTrackId = tl.tracks[0]!.id;
    const clip1 = engine.insertClip(tl.id, {
      trackId: videoTrackId,
      assetId: 'asset_broll_01',
      name: 'Hero Intro',
      startFrame: 0,
      durationFrames: 120,
      sourceInFrame: 15,
      keyframes: {
        opacity: [
          { frame: 0, value: 0, easing: 'LINEAR' },
          { frame: 120, value: 1, easing: 'LINEAR' },
        ],
      },
    });
    expect(clip1.endFrame).toBe(120);
    expect(clip1.sourceOutFrame).toBe(135);

    // Overlap rejection (409 CLIP_OVERLAP)
    let overlapErr: unknown;
    try {
      engine.insertClip(tl.id, {
        trackId: videoTrackId,
        assetId: 'asset_broll_02',
        startFrame: 60,
        durationFrames: 60,
      });
    } catch (e) {
      overlapErr = e;
    }
    expect(overlapErr).toBeInstanceOf(TimelineError);
    expect((overlapErr as TimelineError).code).toBe('CLIP_OVERLAP');
    expect((overlapErr as TimelineError).statusCode).toBe(409);

    // Exact frame-accurate splitClip at frame 45
    const split = engine.splitClip(tl.id, clip1.id, { splitFrame: 45 });
    expect(split.leftClip.startFrame).toBe(0);
    expect(split.leftClip.durationFrames).toBe(45);
    expect(split.leftClip.sourceInFrame).toBe(15);
    expect(split.leftClip.sourceOutFrame).toBe(60);
    expect(split.rightClip.startFrame).toBe(45);
    expect(split.rightClip.durationFrames).toBe(75);
    expect(split.rightClip.sourceInFrame).toBe(60);
    expect(split.rightClip.sourceOutFrame).toBe(135);
    expect(split.leftClip.durationFrames + split.rightClip.durationFrames).toBe(120);

    // Interpolated boundary keyframe continuity at split frame (45/120 = 0.375)
    expect(engine.evaluateClipProperty(tl.id, split.leftClip.id, 'opacity', 45)).toBeCloseTo(
      0.375,
      5,
    );
    expect(engine.evaluateClipProperty(tl.id, split.rightClip.id, 'opacity', 45)).toBeCloseTo(
      0.375,
      5,
    );

    // Exact frame-accurate trimClip on rightClip (trim 10 frames from start, 15 frames from end)
    const trimmed = engine.trimClip(tl.id, split.rightClip.id, {
      trimStartFrames: 10,
      trimEndFrames: 15,
    });
    expect(trimmed.startFrame).toBe(55);
    expect(trimmed.durationFrames).toBe(50);
    expect(trimmed.endFrame).toBe(105);
    expect(trimmed.sourceInFrame).toBe(70);
    expect(trimmed.sourceOutFrame).toBe(120);

    // Keyframe easing math verification
    const linearVal = evaluateKeyframe(
      [
        { frame: 0, value: 0, easing: 'LINEAR' },
        { frame: 100, value: 100 },
      ],
      25,
    );
    expect(linearVal).toBeCloseTo(25, 6);

    const easeInVal = evaluateKeyframe(
      [
        { frame: 0, value: 0, easing: 'EASE_IN' },
        { frame: 100, value: 100 },
      ],
      50,
    );
    const easeOutVal = evaluateKeyframe(
      [
        { frame: 0, value: 0, easing: 'EASE_OUT' },
        { frame: 100, value: 100 },
      ],
      50,
    );
    const easeInOutVal = evaluateKeyframe(
      [
        { frame: 0, value: 0, easing: 'EASE_IN_OUT' },
        { frame: 100, value: 100 },
      ],
      50,
    );
    expect(easeInVal).toBeCloseTo(12.5, 6);
    expect(easeOutVal).toBeCloseTo(87.5, 6);
    expect(easeInOutVal).toBeCloseTo(50, 6);

    // Kinetic captions generation
    const captions = engine.generateKineticCaptions(tl.id, {
      style: 'VIRAL_POP',
      maxWordsPerCue: 2,
      segments: [{ text: 'Build sovereign creative tools fast', startMs: 0, endMs: 3000 }],
    });
    expect(captions.clips.length).toBe(3);
    expect(captions.clips[0]?.keyframes['scale']?.length).toBeGreaterThanOrEqual(3);
    expect(captions.srt).toContain('Build sovereign');
    expect(captions.vtt).toContain('WEBVTT');
  });

  it('enforces LGPL-only codec firewall (403 BANNED_GPL_CODEC on libx264/libx265/xvid) and 0-credit local vs paid cloud 4K estimates', () => {
    const engine = new TimelineStudioEngine();
    const tl = engine.createTimeline({ title: 'Codec Guardrail Demo', fps: 30 });
    engine.insertClip(tl.id, {
      trackType: 'VIDEO',
      assetId: 'clip_4k_raw',
      startFrame: 0,
      durationFrames: 900, // 30s
    });

    // Local WASM 1080p AV1 + Opus = 0 Quant Credits (free on-device)
    const localAv1 = engine.planExport(tl.id, {
      videoCodec: 'av1',
      audioCodec: 'opus',
      target: 'LOCAL_WASM',
      width: 1920,
      height: 1080,
    });
    expect(localAv1.estimatedCredits).toBe(0);
    expect(localAv1.billingTier).toBe('FREE_ON_DEVICE');
    expect(localAv1.requiresQuantPayUsageGate).toBe(false);
    expect(localAv1.codecCompliance.gplFreeVerified).toBe(true);
    expect(localAv1.ffmpegArgs).toContain('libsvtav1');

    // Local WASM 1080p VP9 + FLAC also allowed & free
    const localVp9 = engine.planExport(tl.id, {
      videoCodec: 'vp9',
      audioCodec: 'flac',
      width: 1920,
      height: 1080,
    });
    expect(localVp9.estimatedCredits).toBe(0);
    expect(localVp9.ffmpegArgs).toContain('libvpx-vp9');

    // Cloud 4K burst estimates positive Quant Credits for QuantPay UsageGate
    const cloud4k = engine.planExport(tl.id, {
      videoCodec: 'svt-av1',
      audioCodec: 'aac-fdk-free',
      target: 'CLOUD_PRO',
      width: 3840,
      height: 2160,
      fps: 60,
    });
    expect(cloud4k.billingTier).toBe('CLOUD_PRO_BURST');
    expect(cloud4k.estimatedCredits).toBeGreaterThan(0);
    expect(cloud4k.requiresQuantPayUsageGate).toBe(true);
    expect(cloud4k.usageGate?.failClosed).toBe(true);
    expect(cloud4k.usageGate?.meterName).toBe('studio.cloud_render.credits');

    // GPL encoders MUST fail closed with 403 BANNED_GPL_CODEC
    for (const banned of ['libx264', 'libx265', 'xvid']) {
      let caught: unknown;
      try {
        engine.planExport(tl.id, { videoCodec: banned, audioCodec: 'opus' });
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(TimelineError);
      expect((caught as TimelineError).code).toBe('BANNED_GPL_CODEC');
      expect((caught as TimelineError).statusCode).toBe(403);
    }
  });
});

describe('Higgsfield3DAndGameEngine (TripoSR MIT + Cinematic AI Camera Rig + 1-Click Game Exporters)', () => {
  it('generates editable glTF 2.0 3D scene graph, deterministic camera rigs (all 5 presets), and real Godot/Bevy/glTF/QuantMax/External-MCP exports', () => {
    const studio3d = new Higgsfield3DAndGameEngine();

    const scene = studio3d.createSceneFromPrompt({
      prompt: 'Obsidian cyberpunk samurai mech standing in neon rain',
      title: 'Samurai Mech',
      style: 'CYBERPUNK',
      sourceImageUrl: 'https://assets.quantrinity.in/refs/mech.png',
    });

    expect(scene.gltfVersion).toBe('2.0');
    expect(scene.tripoSrJob.engine).toBe('TripoSR');
    expect(scene.tripoSrJob.license).toBe('MIT');
    expect(scene.tripoSrJob.inputMode).toBe('image-to-3d');
    expect(scene.materials.length).toBeGreaterThanOrEqual(3);
    expect(scene.lights.length).toBeGreaterThanOrEqual(2);
    expect(scene.nodes.some((n) => n.kind === 'MESH' && n.name === 'HeroSubject')).toBe(true);

    // Verify all 5 presets produce deterministic finite 3D position/target keyframes
    const presets = [
      'ORBIT_360',
      'DOLLY_ZOOM',
      'CRANE_REVEAL',
      'BULLET_TIME',
      'FPV_FLYTHROUGH',
    ] as const;

    for (const preset of presets) {
      const { cameraRig } = studio3d.applyCameraPreset(scene.id, {
        preset,
        keyframeCount: 9,
      });
      expect(cameraRig.preset).toBe(preset);
      expect(cameraRig.keyframes).toHaveLength(9);
      for (const kf of cameraRig.keyframes) {
        expect(kf.position.every((n) => Number.isFinite(n))).toBe(true);
        expect(kf.target.every((n) => Number.isFinite(n))).toBe(true);
        expect(kf.fovDeg).toBeGreaterThan(10);
      }
      if (preset === 'DOLLY_ZOOM') {
        // Hitchcock vertigo: FOV increases as distance decreases
        expect(cameraRig.keyframes[8]!.fovDeg).toBeGreaterThan(cameraRig.keyframes[0]!.fovDeg);
      }
      if (preset === 'BULLET_TIME') {
        // Mid-arc bank roll is non-zero
        expect(cameraRig.keyframes[4]!.rollDeg).toBeGreaterThan(0);
      }
    }

    // Apply BULLET_TIME finally so exports include camera rig animation
    studio3d.applyCameraPreset(scene.id, { preset: 'BULLET_TIME', keyframeCount: 13 });

    // 1. Godot 4 .tscn
    const godot = studio3d.exportScene(scene.id, 'GODOT_TSCN');
    expect(godot.license).toBe('MIT');
    expect(godot.fileExtension).toBe('.tscn');
    expect(godot.content).toContain('[gd_scene load_steps=');
    expect(godot.content).toContain('format=3');
    expect(godot.content).toContain('type="StandardMaterial3D"');
    expect(godot.content).toContain('type="MeshInstance3D"');
    expect(godot.content).toContain('type="Camera3D"');
    expect(godot.content).toContain('type="AnimationPlayer"');
    expect(godot.content).toContain('"BULLET_TIME"');

    // 2. Bevy .scn.ron
    const bevy = studio3d.exportScene(scene.id, 'BEVY_RON');
    expect(bevy.license).toBe('MIT OR Apache-2.0');
    expect(bevy.fileExtension).toBe('.scn.ron');
    expect(bevy.content).toContain('bevy_transform::components::transform::Transform');
    expect(bevy.content).toContain('quant_studio::camera_rig::CameraRigTrack');

    // 3. Babylon.js / glTF 2.0 JSON
    const gltfExport = studio3d.exportScene(scene.id, 'BABYLON_GLTF');
    expect(gltfExport.license).toBe('Apache-2.0');
    const parsedGltf = JSON.parse(gltfExport.content) as Record<string, unknown>;
    expect((parsedGltf['asset'] as { version: string }).version).toBe('2.0');
    expect(Array.isArray(parsedGltf['nodes'])).toBe(true);
    expect(Array.isArray(parsedGltf['materials'])).toBe(true);
    expect(Array.isArray(parsedGltf['animations'])).toBe(true);

    // 4. QuantMax MiniGame playable bundle
    const qmax = studio3d.exportScene(scene.id, 'QUANTMAX_MINIGAME');
    const parsedQmax = JSON.parse(qmax.content) as Record<string, unknown>;
    expect(parsedQmax['runtime']).toBe('quickjs-babylon-sandbox');
    expect(parsedQmax['distributionTargets']).toEqual(['QuantStore', 'QuantChat', 'QuantMax']);

    // 5. External Blender MCP Bridge (ZERO GPL linking!)
    const blenderBridge = studio3d.exportScene(scene.id, 'EXTERNAL_BLENDER_MCP_BRIDGE');
    expect(blenderBridge.directCodeLinking).toBe(false);
    expect(blenderBridge.gplIsolationVerified).toBe(true);
    const parsedBridge = JSON.parse(blenderBridge.content) as {
      directCodeLinking: boolean;
      gplIsolationVerified: boolean;
      exchangeFormats: string[];
      interchangeArtifacts: { usdaSnippet: string };
    };
    expect(parsedBridge.directCodeLinking).toBe(false);
    expect(parsedBridge.gplIsolationVerified).toBe(true);
    expect(parsedBridge.exchangeFormats).toEqual(['gltf-2.0', 'usd-usda']);
    expect(parsedBridge.interchangeArtifacts.usdaSnippet).toContain('#usda 1.0');
  });
});

describe('QuantStudio HTTP API & Fail-Closed MCP Server (Live End-to-End)', () => {
  let instance: QuantStudioServerInstance | null = null;

  afterEach(async () => {
    if (instance) {
      await instance.close();
      instance = null;
    }
  });

  it('serves all HTTP routes, blocks GPL libx264 with 403, and enforces fail-closed 403 APPROVAL_REQUIRED on studio_cloud_render', async () => {
    let fakeNow = Date.parse('2026-11-20T12:00:00.000Z');
    instance = createQuantStudioServer({ now: () => fakeNow });
    const { url } = await instance.listen(0, '127.0.0.1');

    // 1. GET /health
    const healthRes = await fetch(`${url}/health`);
    expect(healthRes.status).toBe(200);
    const healthBody = (await healthRes.json()) as {
      status: string;
      engineCount: number;
      coreRustEngineCount: number;
      gplFreePolicy: boolean;
    };
    expect(healthBody.status).toBe('ok');
    expect(healthBody.engineCount).toBe(12);
    expect(healthBody.coreRustEngineCount).toBe(10);
    expect(healthBody.gplFreePolicy).toBe(true);

    // 2. GET /v1/engines (0 leaked upstream trademarks)
    const enginesRes = await fetch(`${url}/v1/engines`);
    expect(enginesRes.status).toBe(200);
    const enginesText = await enginesRes.text();
    for (const forbidden of FORBIDDEN_UPSTREAM_TRADEMARKS) {
      expect(enginesText.toLowerCase()).not.toContain(forbidden.toLowerCase());
    }
    const enginesJson = JSON.parse(enginesText) as { total: number };
    expect(enginesJson.total).toBe(12);

    // 3. POST /v1/engines/verify (valid 200 vs tampered 422)
    const sampleWasm = Buffer.from('quant-animate-wasm-v3', 'utf8');
    const sampleHash = computeSha256Hex(sampleWasm);
    const manifestFiles = { 'quant-animate.wasm': sampleHash };

    const verifyOkRes = await fetch(`${url}/v1/engines/verify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        engineId: 'quant-animate',
        target: 'wasm-web-worker',
        artifactEncoding: 'base64',
        manifest: {
          engineId: 'quant-animate',
          version: '3.0.0',
          target: 'wasm-web-worker',
          license: 'MIT OR Apache-2.0',
          uiTitle: 'Quant Animate',
          files: manifestFiles,
          manifestSha256: computeBundleManifestDigest(manifestFiles),
        },
        artifacts: {
          'quant-animate.wasm': sampleWasm.toString('base64'),
        },
      }),
    });
    expect(verifyOkRes.status).toBe(200);
    const verifyOkJson = (await verifyOkRes.json()) as { verified: boolean };
    expect(verifyOkJson.verified).toBe(true);

    const verifyTamperedRes = await fetch(`${url}/v1/engines/verify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        engineId: 'quant-animate',
        target: 'wasm-web-worker',
        artifactEncoding: 'base64',
        manifest: {
          engineId: 'quant-animate',
          version: '3.0.0',
          target: 'wasm-web-worker',
          license: 'MIT OR Apache-2.0',
          uiTitle: 'Quant Animate',
          files: manifestFiles,
        },
        artifacts: {
          'quant-animate.wasm': Buffer.from('TAMPERED-WASM', 'utf8').toString('base64'),
        },
      }),
    });
    expect(verifyTamperedRes.status).toBe(422);

    // 4. Multi-track timeline + clip insert + split + export-plan (LGPL allowed vs GPL libx264 403)
    const tlRes = await fetch(`${url}/v1/timelines`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-quant-user-id': 'usr_founder' },
      body: JSON.stringify({ title: 'QuantCooks Keynote', fps: 30 }),
    });
    expect(tlRes.status).toBe(201);
    const { timeline: createdTl } = (await tlRes.json()) as {
      timeline: { id: string; tracks: Array<{ id: string; type: string }> };
    };

    const clipRes = await fetch(`${url}/v1/timelines/${createdTl.id}/clips`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        trackType: 'VIDEO',
        assetId: 'keynote_master_4k',
        startFrame: 0,
        durationFrames: 300,
      }),
    });
    expect(clipRes.status).toBe(201);
    const { clip } = (await clipRes.json()) as { clip: { id: string } };

    const splitRes = await fetch(`${url}/v1/timelines/${createdTl.id}/clips/${clip.id}/split`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ splitFrame: 120 }),
    });
    expect(splitRes.status).toBe(200);
    const splitBody = (await splitRes.json()) as {
      leftClip: { durationFrames: number };
      rightClip: { durationFrames: number };
    };
    expect(splitBody.leftClip.durationFrames).toBe(120);
    expect(splitBody.rightClip.durationFrames).toBe(180);

    // LGPL av1 local export -> 200 & 0 credits
    const av1Res = await fetch(`${url}/v1/timelines/${createdTl.id}/export-plan`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ videoCodec: 'av1', audioCodec: 'opus', target: 'LOCAL_WASM' }),
    });
    expect(av1Res.status).toBe(200);
    const { exportPlan: av1Plan } = (await av1Res.json()) as {
      exportPlan: { estimatedCredits: number; videoCodec: string };
    };
    expect(av1Plan.estimatedCredits).toBe(0);
    expect(av1Plan.videoCodec).toBe('av1');

    // GPL libx264 export -> 403 BANNED_GPL_CODEC!
    const gplRes = await fetch(`${url}/v1/timelines/${createdTl.id}/export-plan`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ videoCodec: 'libx264', audioCodec: 'opus' }),
    });
    expect(gplRes.status).toBe(403);
    const gplBody = (await gplRes.json()) as { error: { code: string } };
    expect(gplBody.error.code).toBe('BANNED_GPL_CODEC');

    // 5. Higgsfield 3D HTTP endpoints (create scene -> BULLET_TIME camera -> Godot .tscn & glTF 2.0 export)
    const sceneRes = await fetch(`${url}/v1/3d/scenes`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Futuristic obsidian Formula-E hypercar on wet tarmac',
        style: 'CYBERPUNK',
      }),
    });
    expect(sceneRes.status).toBe(201);
    const { scene } = (await sceneRes.json()) as { scene: { id: string } };

    const camRes = await fetch(`${url}/v1/3d/scenes/${scene.id}/camera`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ preset: 'BULLET_TIME', keyframeCount: 11 }),
    });
    expect(camRes.status).toBe(200);
    const camBody = (await camRes.json()) as {
      cameraRig: { preset: string; keyframes: unknown[] };
    };
    expect(camBody.cameraRig.preset).toBe('BULLET_TIME');
    expect(camBody.cameraRig.keyframes).toHaveLength(11);

    const godotExportRes = await fetch(`${url}/v1/3d/scenes/${scene.id}/export`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ target: 'GODOT_TSCN' }),
    });
    expect(godotExportRes.status).toBe(200);
    const godotExportBody = (await godotExportRes.json()) as {
      export: { content: string; fileExtension: string };
    };
    expect(godotExportBody.export.fileExtension).toBe('.tscn');
    expect(godotExportBody.export.content).toContain('[gd_scene load_steps=');

    const gltfExportRes = await fetch(`${url}/v1/3d/scenes/${scene.id}/export`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ target: 'BABYLON_GLTF' }),
    });
    expect(gltfExportRes.status).toBe(200);
    const gltfExportBody = (await gltfExportRes.json()) as { export: { content: string } };
    expect(JSON.parse(gltfExportBody.export.content).asset.version).toBe('2.0');

    // 6. GET /mcp manifest check
    const mcpRes = await fetch(`${url}/mcp`);
    expect(mcpRes.status).toBe(200);
    const mcpManifest = (await mcpRes.json()) as {
      tools: Array<{ name: string; riskLevel: string; approvalRequired: boolean }>;
    };
    expect(mcpManifest.tools.map((t) => [t.name, t.riskLevel, t.approvalRequired])).toEqual([
      ['studio_list_engines', 'read', false],
      ['studio_generate_3d_scene', 'write', false],
      ['studio_cloud_render', 'destructive', true],
    ]);

    // 7. POST /mcp/invoke — read & write tools succeed
    const mcpListRes = await fetch(`${url}/mcp/invoke`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ toolName: 'studio_list_engines', arguments: {} }),
    });
    expect(mcpListRes.status).toBe(200);
    const mcpListBody = (await mcpListRes.json()) as { result: { total: number } };
    expect(mcpListBody.result.total).toBe(12);

    const mcpGenRes = await fetch(`${url}/mcp/invoke`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-quant-user-id': 'usr_founder' },
      body: JSON.stringify({
        toolName: 'studio_generate_3d_scene',
        arguments: { prompt: 'Floating volcanic crystal temple', cameraPreset: 'ORBIT_360' },
      }),
    });
    expect(mcpGenRes.status).toBe(200);
    const mcpGenBody = (await mcpGenRes.json()) as {
      result: { scene: { id: string }; cameraRig: { preset: string } };
    };
    expect(mcpGenBody.result.scene.id).toMatch(/^scn_/);
    expect(mcpGenBody.result.cameraRig.preset).toBe('ORBIT_360');

    // 8. POST /mcp/invoke — studio_cloud_render FAILS CLOSED 403 APPROVAL_REQUIRED without grant
    const unapprovedRes = await fetch(`${url}/mcp/invoke`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-quant-user-id': 'usr_founder' },
      body: JSON.stringify({
        toolName: 'studio_cloud_render',
        arguments: { timelineId: createdTl.id, videoCodec: 'av1', audioCodec: 'opus' },
      }),
    });
    expect(unapprovedRes.status).toBe(403);
    const unapprovedBody = (await unapprovedRes.json()) as {
      error: { code: string; reason: string };
    };
    expect(unapprovedBody.error.code).toBe('APPROVAL_REQUIRED');
    expect(unapprovedBody.error.reason).toBe('MISSING_APPROVAL_GRANT');

    // Forged grant -> 403 APPROVAL_REQUIRED
    const forgedRes = await fetch(`${url}/mcp/invoke`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-quant-user-id': 'usr_founder' },
      body: JSON.stringify({
        toolName: 'studio_cloud_render',
        approvalGrantId: 'apg_forged_1234',
        arguments: { timelineId: createdTl.id },
      }),
    });
    expect(forgedRes.status).toBe(403);

    // Issue valid approval grant -> GPL codec STILL blocked 403 BANNED_GPL_CODEC!
    const gplGrant = instance.issueApprovalGrant({
      actorId: 'usr_founder',
      timelineId: createdTl.id,
      approvedBy: 'founder_biometric',
    });
    const mcpGplRes = await fetch(`${url}/mcp/invoke`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-quant-user-id': 'usr_founder' },
      body: JSON.stringify({
        toolName: 'studio_cloud_render',
        approvalGrantId: gplGrant.approvalGrantId,
        arguments: { timelineId: createdTl.id, videoCodec: 'libx264', audioCodec: 'opus' },
      }),
    });
    expect(mcpGplRes.status).toBe(403);
    expect(((await mcpGplRes.json()) as { error: { code: string } }).error.code).toBe(
      'BANNED_GPL_CODEC',
    );

    // Valid grant + LGPL AV1 4K cloud render succeeds -> 200
    const approvedRes = await fetch(`${url}/mcp/invoke`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-quant-user-id': 'usr_founder' },
      body: JSON.stringify({
        toolName: 'studio_cloud_render',
        approvalGrantId: gplGrant.approvalGrantId,
        arguments: {
          timelineId: createdTl.id,
          videoCodec: 'av1',
          audioCodec: 'opus',
          width: 3840,
          height: 2160,
        },
      }),
    });
    expect(approvedRes.status).toBe(200);
    const approvedBody = (await approvedRes.json()) as {
      ok: boolean;
      result: { status: string; exportPlan: { estimatedCredits: number; billingTier: string } };
    };
    expect(approvedBody.ok).toBe(true);
    expect(approvedBody.result.status).toBe('QUEUED_FOR_CLOUD_RENDER');
    expect(approvedBody.result.exportPlan.billingTier).toBe('CLOUD_PRO_BURST');
    expect(approvedBody.result.exportPlan.estimatedCredits).toBeGreaterThan(0);

    // Replaying single-use grant fails closed 403 APPROVAL_GRANT_ALREADY_USED
    const replayRes = await fetch(`${url}/mcp/invoke`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-quant-user-id': 'usr_founder' },
      body: JSON.stringify({
        toolName: 'studio_cloud_render',
        approvalGrantId: gplGrant.approvalGrantId,
        arguments: { timelineId: createdTl.id, videoCodec: 'av1', audioCodec: 'opus' },
      }),
    });
    expect(replayRes.status).toBe(403);
    expect(((await replayRes.json()) as { error: { reason: string } }).error.reason).toBe(
      'APPROVAL_GRANT_ALREADY_USED',
    );

    // Expired grant fails closed 403 APPROVAL_GRANT_EXPIRED
    const shortGrant = instance.issueApprovalGrant({
      actorId: 'usr_founder',
      timelineId: createdTl.id,
      approvedBy: 'founder_biometric',
      ttlMs: 1000,
    });
    fakeNow += 2000;
    const expiredRes = await fetch(`${url}/mcp/invoke`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-quant-user-id': 'usr_founder' },
      body: JSON.stringify({
        toolName: 'studio_cloud_render',
        approvalGrantId: shortGrant.approvalGrantId,
        arguments: { timelineId: createdTl.id, videoCodec: 'av1', audioCodec: 'opus' },
      }),
    });
    expect(expiredRes.status).toBe(403);
    expect(((await expiredRes.json()) as { error: { reason: string } }).error.reason).toBe(
      'APPROVAL_GRANT_EXPIRED',
    );
  });
});
