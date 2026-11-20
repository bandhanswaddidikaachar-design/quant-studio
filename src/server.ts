/**
 * QuantStudio (QuantCooks) HTTP API & Quanty MCP Server (Default Port: 4260)
 *
 * Exposes:
 *  - Health telemetry (`GET /health`)
 *  - Creative Engine Registry (`GET /v1/engines`, `GET /v1/engines/:engineId/launch-plan`,
 *    `POST /v1/engines/verify`) — 10 Rust/WASM core engines + Graphite + OpenCut,
 *    zero leaked upstream trademarks, SHA-256 bundle verification
 *  - OpenCut Multi-Track Timeline NLE (`POST /v1/timelines`, `GET /v1/timelines/:id`,
 *    `POST /v1/timelines/:id/clips`, `POST /v1/timelines/:id/clips/:clipId/split`,
 *    `POST /v1/timelines/:id/clips/:clipId/trim`, `POST /v1/timelines/:id/captions`,
 *    `POST /v1/timelines/:id/export-plan`) — strict LGPL-only codec firewall (`403 BANNED_GPL_CODEC`)
 *  - Higgsfield 3D & Game Pipeline (`POST /v1/3d/scenes`, `GET /v1/3d/scenes/:id`,
 *    `POST /v1/3d/scenes/:id/camera`, `POST /v1/3d/scenes/:id/export`)
 *  - Typed Quanty MCP endpoint (`GET /mcp`, `POST /mcp/invoke`) with fail-closed
 *    `403 APPROVAL_REQUIRED` gating on destructive `studio_cloud_render`
 *
 * Zero external runtime dependencies — Node 24 built-ins only (`node:http`, `node:crypto`, `node:url`).
 */

import { randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { pathToFileURL } from 'node:url';
import {
  CREATIVE_SUITE_VERSION,
  CreativeEngineRegistry,
  CreativeRegistryError,
  type CreativeEngineCategory,
  type CreativeEngineGroup,
  type CreativeRuntimeTarget,
  type HostArch,
  type HostPlatform,
  type VerifyCreativeBundleInput,
} from './artcraft-registry.js';
import {
  Higgsfield3DAndGameEngine,
  Studio3DError,
  type ApplyCameraPresetInput,
  type CreateSceneFromPromptInput,
  type SceneExportTarget,
} from './higgsfield-3d-pipeline.js';
import {
  TimelineError,
  TimelineStudioEngine,
  type CreateTimelineInput,
  type GenerateKineticCaptionsInput,
  type InsertClipInput,
  type PlanExportInput,
  type SplitClipInput,
  type TrimClipInput,
} from './opencut-timeline.js';
import { renderQuantStudioHtml } from './quant-studio-ui.js';

export const DEFAULT_QUANT_STUDIO_PORT = 4260;

const MAX_JSON_BODY_BYTES = 4 * 1024 * 1024; // 4 MiB (accommodates base64 WASM manifest verify calls)
const DEFAULT_APPROVAL_TTL_MS = 5 * 60 * 1000; // 5 minutes

export interface StudioApprovalGrantRecord {
  readonly approvalGrantId: string;
  readonly toolName: 'studio_cloud_render';
  readonly actorId: string;
  readonly timelineId: string;
  readonly approvedBy: string;
  readonly maxCredits?: number;
  readonly issuedAt: string;
  readonly expiresAt: string;
  readonly expiresAtMs: number;
  usedAt: string | null;
}

export interface IssueStudioApprovalGrantInput {
  readonly toolName?: 'studio_cloud_render';
  readonly actorId: string;
  readonly timelineId: string;
  readonly approvedBy: string;
  readonly maxCredits?: number;
  readonly ttlMs?: number;
}

export interface QuantStudioServerDeps {
  readonly registry?: CreativeEngineRegistry;
  readonly timeline?: TimelineStudioEngine;
  readonly studio3d?: Higgsfield3DAndGameEngine;
  readonly now?: () => number;
}

export interface QuantStudioServerInstance {
  readonly server: Server;
  readonly registry: CreativeEngineRegistry;
  readonly timeline: TimelineStudioEngine;
  readonly studio3d: Higgsfield3DAndGameEngine;
  readonly issueApprovalGrant: (input: IssueStudioApprovalGrantInput) => StudioApprovalGrantRecord;
  readonly listen: (
    port?: number,
    host?: string,
  ) => Promise<{ port: number; host: string; url: string }>;
  readonly close: () => Promise<void>;
}

interface McpInvokePayload {
  toolName?: string;
  tool?: string;
  actorId?: string;
  arguments?: Record<string, unknown>;
  args?: Record<string, unknown>;
  approvalGrantId?: string;
}

function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'x-powered-by': 'QuantStudio/3.0',
  });
  res.write(body);
  res.end();
}

async function readJsonBody<T>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > MAX_JSON_BODY_BYTES) {
      throw new TimelineError(
        'INVALID_INPUT',
        `Request body exceeds ${MAX_JSON_BODY_BYTES} byte limit`,
        413,
      );
    }
    chunks.push(buf);
  }

  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) {
    return {} as T;
  }

  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new TimelineError('INVALID_INPUT', 'Request body must be valid JSON', 400);
  }
}

function getHeaderString(req: IncomingMessage, name: string): string | undefined {
  const raw = req.headers[name.toLowerCase()];
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return raw.trim();
  }
  if (Array.isArray(raw) && raw[0] && raw[0].trim().length > 0) {
    return raw[0].trim();
  }
  return undefined;
}

function resolveActorId(
  req: IncomingMessage,
  url: URL,
  bodyActorId?: string,
): string | undefined {
  return (
    getHeaderString(req, 'x-quant-user-id') ??
    url.searchParams.get('actorId')?.trim() ??
    (typeof bodyActorId === 'string' && bodyActorId.trim().length > 0
      ? bodyActorId.trim()
      : undefined)
  );
}

export function getQuantStudioMcpManifest() {
  return {
    service: 'quant-studio',
    product: 'QuantCooks',
    protocolVersion: '2025-03-26',
    natsPrefix: 'quant.studio',
    endpoint: '/mcp',
    invokeEndpoint: '/mcp/invoke',
    tools: [
      {
        name: 'studio_list_engines',
        category: 'read',
        riskLevel: 'read',
        approvalRequired: false,
        description:
          'List registered permissive Rust/WASM creative engines in QuantStudio with launch metadata and zero upstream trademarks.',
        inputSchema: {
          type: 'object',
          required: [],
          properties: {
            group: {
              type: 'string',
              enum: ['quant-creative-core', 'quant-procedural-graph', 'quant-timeline-ui'],
            },
            category: { type: 'string' },
          },
        },
      },
      {
        name: 'studio_generate_3d_scene',
        category: 'write',
        riskLevel: 'write',
        approvalRequired: false,
        description:
          'Generate an editable glTF 2.0 3D scene graph, PBR materials, lights, and TripoSR (MIT) reconstruction job spec from a prompt or image.',
        inputSchema: {
          type: 'object',
          required: ['prompt'],
          properties: {
            prompt: { type: 'string' },
            title: { type: 'string' },
            style: {
              type: 'string',
              enum: ['PHOTOREAL', 'CYBERPUNK', 'STYLIZED', 'LOW_POLY', 'ARCHITECTURAL'],
            },
            sourceImageUrl: { type: 'string' },
            cameraPreset: {
              type: 'string',
              enum: ['ORBIT_360', 'DOLLY_ZOOM', 'CRANE_REVEAL', 'BULLET_TIME', 'FPV_FLYTHROUGH'],
            },
          },
        },
      },
      {
        name: 'studio_cloud_render',
        category: 'destructive',
        riskLevel: 'destructive',
        approvalRequired: true,
        description:
          'Dispatch a billable Cloud 4K/Pro burst render job billed via QuantPay UsageGate. Fails closed with 403 APPROVAL_REQUIRED without a valid approvalGrantId.',
        inputSchema: {
          type: 'object',
          required: ['timelineId'],
          properties: {
            timelineId: { type: 'string' },
            videoCodec: { type: 'string', enum: ['vp9', 'av1', 'svt-av1', 'openh264'] },
            audioCodec: { type: 'string', enum: ['opus', 'aac-fdk-free', 'flac'] },
            width: { type: 'integer' },
            height: { type: 'integer' },
            fps: { type: 'number' },
            approvalGrantId: { type: 'string' },
          },
        },
      },
    ],
  } as const;
}

export function createQuantStudioServer(
  deps: QuantStudioServerDeps = {},
): QuantStudioServerInstance {
  const now = deps.now ?? (() => Date.now());
  const registry = deps.registry ?? new CreativeEngineRegistry();
  const timeline = deps.timeline ?? new TimelineStudioEngine({ now });
  const studio3d = deps.studio3d ?? new Higgsfield3DAndGameEngine({ now });
  const approvalGrants = new Map<string, StudioApprovalGrantRecord>();

  const issueApprovalGrant = (
    input: IssueStudioApprovalGrantInput,
  ): StudioApprovalGrantRecord => {
    const actorId = input.actorId?.trim();
    const timelineId = input.timelineId?.trim();
    const approvedBy = input.approvedBy?.trim();
    if (!actorId || !timelineId || !approvedBy) {
      throw new TimelineError(
        'INVALID_INPUT',
        'actorId, timelineId, and approvedBy are required to issue a studio_cloud_render approval grant',
        400,
      );
    }

    const nowMs = now();
    const ttlMs = input.ttlMs ?? DEFAULT_APPROVAL_TTL_MS;
    const approvalGrantId = `apg_studio_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const record: StudioApprovalGrantRecord = {
      approvalGrantId,
      toolName: input.toolName ?? 'studio_cloud_render',
      actorId,
      timelineId,
      approvedBy,
      ...(input.maxCredits !== undefined ? { maxCredits: input.maxCredits } : {}),
      issuedAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + ttlMs).toISOString(),
      expiresAtMs: nowMs + ttlMs,
      usedAt: null,
    };
    approvalGrants.set(approvalGrantId, record);
    return record;
  };

  const server = createServer(async (req, res) => {
    const method = req.method ?? 'GET';
    const parsedUrl = new URL(req.url ?? '/', 'http://localhost');
    const pathname = parsedUrl.pathname;

    try {
      // GET / — Standalone QuantCooks Studio Luxury Obsidian Web UI
      if ((method === 'GET' || method === 'HEAD') && (pathname === '/' || pathname === '')) {
        const html = renderQuantStudioHtml();
        res.writeHead(200, {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'no-store',
          'x-powered-by': 'QuantStudio/3.0',
        });
        if (method === 'HEAD') res.end();
        else { res.write(html); res.end(); }
        return;
      }

      // GET /health
      if (method === 'GET' && pathname === '/health') {
        const engines = registry.listEngines();
        sendJson(res, 200, {
          status: 'ok',
          service: 'quant-studio',
          product: 'QuantCooks',
          suiteVersion: CREATIVE_SUITE_VERSION,
          engineCount: engines.length,
          coreRustEngineCount: engines.filter((e) => e.group === 'quant-creative-core').length,
          timelineCount: timeline.getTimelineCount(),
          sceneCount: studio3d.getSceneCount(),
          gplFreePolicy: true,
          timestamp: new Date(now()).toISOString(),
        });
        return;
      }

      // GET /v1/engines
      if (method === 'GET' && pathname === '/v1/engines') {
        const group = parsedUrl.searchParams.get('group')?.trim() as CreativeEngineGroup | undefined;
        const category = parsedUrl.searchParams.get('category')?.trim() as
          | CreativeEngineCategory
          | undefined;
        const engines = registry.listEngines({
          ...(group ? { group } : {}),
          ...(category ? { category } : {}),
        });
        sendJson(res, 200, {
          suiteVersion: registry.version,
          total: engines.length,
          noticesUrl: registry.noticesUrl,
          engines,
        });
        return;
      }

      // GET /v1/engines/:engineId/launch-plan
      const launchPlanMatch = /^\/v1\/engines\/([^/]+)\/launch-plan$/.exec(pathname);
      if (method === 'GET' && launchPlanMatch) {
        const engineId = decodeURIComponent(launchPlanMatch[1] ?? '');
        const target = (parsedUrl.searchParams.get('target')?.trim() || undefined) as
          | CreativeRuntimeTarget
          | undefined;
        const platform = (parsedUrl.searchParams.get('platform')?.trim() || undefined) as
          | HostPlatform
          | undefined;
        const arch = (parsedUrl.searchParams.get('arch')?.trim() || undefined) as
          | HostArch
          | undefined;
        const launchPlan = registry.resolveLaunchPlan({ engineId, target, platform, arch });
        sendJson(res, 200, { launchPlan });
        return;
      }

      // POST /v1/engines/verify
      if (method === 'POST' && pathname === '/v1/engines/verify') {
        const body = await readJsonBody<VerifyCreativeBundleInput>(req);
        if (!body.engineId || !body.artifacts || typeof body.artifacts !== 'object') {
          sendJson(res, 400, {
            error: {
              code: 'INVALID_INPUT',
              message: 'engineId and artifacts map are required for SHA-256 bundle verification',
            },
          });
          return;
        }
        const verification = registry.verifyCreativeBundle({
          ...body,
          throwOnFailure: false,
        });
        if (!verification.verified) {
          sendJson(res, 422, {
            verified: false,
            verification,
            error: {
              code: 'BUNDLE_INTEGRITY_FAILED',
              message: `Creative bundle integrity verification failed: ${verification.errors.join('; ')}`,
            },
          });
          return;
        }
        sendJson(res, 200, { verified: true, verification });
        return;
      }

      // POST /v1/timelines
      if (method === 'POST' && pathname === '/v1/timelines') {
        const body = await readJsonBody<CreateTimelineInput>(req);
        const actorId = resolveActorId(req, parsedUrl, body.ownerId);
        const created = timeline.createTimeline({
          ...body,
          ownerId: actorId ?? body.ownerId,
        });
        sendJson(res, 201, { timeline: created });
        return;
      }

      // GET /v1/timelines/:id
      const timelineGetMatch = /^\/v1\/timelines\/([^/]+)$/.exec(pathname);
      if (method === 'GET' && timelineGetMatch) {
        const timelineId = decodeURIComponent(timelineGetMatch[1] ?? '');
        const project = timeline.getTimeline(timelineId);
        sendJson(res, 200, { timeline: project });
        return;
      }

      // POST /v1/timelines/:id/clips
      const clipInsertMatch = /^\/v1\/timelines\/([^/]+)\/clips$/.exec(pathname);
      if (method === 'POST' && clipInsertMatch) {
        const timelineId = decodeURIComponent(clipInsertMatch[1] ?? '');
        const body = await readJsonBody<InsertClipInput>(req);
        const clip = timeline.insertClip(timelineId, body);
        sendJson(res, 201, { clip, timeline: timeline.getTimeline(timelineId) });
        return;
      }

      // POST /v1/timelines/:id/clips/:clipId/split
      const clipSplitMatch = /^\/v1\/timelines\/([^/]+)\/clips\/([^/]+)\/split$/.exec(pathname);
      if (method === 'POST' && clipSplitMatch) {
        const timelineId = decodeURIComponent(clipSplitMatch[1] ?? '');
        const clipId = decodeURIComponent(clipSplitMatch[2] ?? '');
        const body = await readJsonBody<SplitClipInput>(req);
        const result = timeline.splitClip(timelineId, clipId, body);
        sendJson(res, 200, result);
        return;
      }

      // POST /v1/timelines/:id/clips/:clipId/trim
      const clipTrimMatch = /^\/v1\/timelines\/([^/]+)\/clips\/([^/]+)\/trim$/.exec(pathname);
      if (method === 'POST' && clipTrimMatch) {
        const timelineId = decodeURIComponent(clipTrimMatch[1] ?? '');
        const clipId = decodeURIComponent(clipTrimMatch[2] ?? '');
        const body = await readJsonBody<TrimClipInput>(req);
        const clip = timeline.trimClip(timelineId, clipId, body);
        sendJson(res, 200, { clip });
        return;
      }

      // POST /v1/timelines/:id/captions
      const captionsMatch = /^\/v1\/timelines\/([^/]+)\/captions$/.exec(pathname);
      if (method === 'POST' && captionsMatch) {
        const timelineId = decodeURIComponent(captionsMatch[1] ?? '');
        const body = await readJsonBody<GenerateKineticCaptionsInput>(req);
        const captions = timeline.generateKineticCaptions(timelineId, body);
        sendJson(res, 201, { captions });
        return;
      }

      // POST /v1/timelines/:id/export-plan
      const exportPlanMatch = /^\/v1\/timelines\/([^/]+)\/export-plan$/.exec(pathname);
      if (method === 'POST' && exportPlanMatch) {
        const timelineId = decodeURIComponent(exportPlanMatch[1] ?? '');
        const body = await readJsonBody<PlanExportInput>(req);
        const exportPlan = timeline.planExport(timelineId, body);
        sendJson(res, 200, { exportPlan });
        return;
      }

      // POST /v1/3d/scenes
      if (method === 'POST' && pathname === '/v1/3d/scenes') {
        const body = await readJsonBody<CreateSceneFromPromptInput>(req);
        const actorId = resolveActorId(req, parsedUrl, body.ownerId);
        const scene = studio3d.createSceneFromPrompt({
          ...body,
          ownerId: actorId ?? body.ownerId,
        });
        sendJson(res, 201, { scene });
        return;
      }

      // GET /v1/3d/scenes/:id
      const sceneGetMatch = /^\/v1\/3d\/scenes\/([^/]+)$/.exec(pathname);
      if (method === 'GET' && sceneGetMatch) {
        const sceneId = decodeURIComponent(sceneGetMatch[1] ?? '');
        const scene = studio3d.getScene(sceneId);
        sendJson(res, 200, { scene });
        return;
      }

      // POST /v1/3d/scenes/:id/camera
      const sceneCamMatch = /^\/v1\/3d\/scenes\/([^/]+)\/camera$/.exec(pathname);
      if (method === 'POST' && sceneCamMatch) {
        const sceneId = decodeURIComponent(sceneCamMatch[1] ?? '');
        const body = await readJsonBody<ApplyCameraPresetInput>(req);
        const result = studio3d.applyCameraPreset(sceneId, body);
        sendJson(res, 200, result);
        return;
      }

      // POST /v1/3d/scenes/:id/export
      const sceneExportMatch = /^\/v1\/3d\/scenes\/([^/]+)\/export$/.exec(pathname);
      if (method === 'POST' && sceneExportMatch) {
        const sceneId = decodeURIComponent(sceneExportMatch[1] ?? '');
        const body = await readJsonBody<{ target?: SceneExportTarget }>(req);
        if (!body.target) {
          sendJson(res, 400, {
            error: { code: 'INVALID_INPUT', message: 'Export target is required' },
          });
          return;
        }
        const exported = studio3d.exportScene(sceneId, body.target);
        sendJson(res, 200, { export: exported });
        return;
      }

      // GET /mcp
      if (method === 'GET' && pathname === '/mcp') {
        sendJson(res, 200, getQuantStudioMcpManifest());
        return;
      }

      // POST /mcp/invoke
      if (method === 'POST' && pathname === '/mcp/invoke') {
        const body = await readJsonBody<McpInvokePayload>(req);
        const toolName = (body.toolName ?? body.tool ?? '').trim();
        const args = (body.arguments ?? body.args ?? {}) as Record<string, unknown>;
        const actorFromArgs =
          typeof args['actorId'] === 'string' ? args['actorId'] : undefined;
        const actorId =
          resolveActorId(req, parsedUrl, body.actorId ?? actorFromArgs) ?? 'studio-anonymous';

        if (toolName === 'studio_list_engines') {
          const group =
            typeof args['group'] === 'string'
              ? (args['group'] as CreativeEngineGroup)
              : undefined;
          const category =
            typeof args['category'] === 'string'
              ? (args['category'] as CreativeEngineCategory)
              : undefined;
          const engines = registry.listEngines({
            ...(group ? { group } : {}),
            ...(category ? { category } : {}),
          });
          sendJson(res, 200, {
            ok: true,
            toolName: 'studio_list_engines',
            riskLevel: 'read',
            result: { total: engines.length, engines },
          });
          return;
        }

        if (toolName === 'studio_generate_3d_scene') {
          const prompt = typeof args['prompt'] === 'string' ? args['prompt'] : '';
          let scene = studio3d.createSceneFromPrompt({
            prompt,
            title: typeof args['title'] === 'string' ? args['title'] : undefined,
            style: typeof args['style'] === 'string' ? (args['style'] as CreateSceneFromPromptInput['style']) : undefined,
            sourceImageUrl:
              typeof args['sourceImageUrl'] === 'string' ? args['sourceImageUrl'] : undefined,
            ownerId: actorId,
          });
          let cameraRig = null;
          if (typeof args['cameraPreset'] === 'string' && args['cameraPreset'].trim()) {
            const camResult = studio3d.applyCameraPreset(scene.id, {
              preset: args['cameraPreset'].trim() as ApplyCameraPresetInput['preset'],
            });
            cameraRig = camResult.cameraRig;
            scene = camResult.scene;
          }
          sendJson(res, 200, {
            ok: true,
            toolName: 'studio_generate_3d_scene',
            riskLevel: 'write',
            result: { scene, cameraRig },
          });
          return;
        }

        if (toolName === 'studio_cloud_render') {
          const timelineId =
            typeof args['timelineId'] === 'string' ? args['timelineId'].trim() : '';
          const grantIdFromArgs =
            typeof args['approvalGrantId'] === 'string' ? args['approvalGrantId'] : undefined;
          const approvalGrantId = (body.approvalGrantId ?? grantIdFromArgs ?? '').trim();
          const nowMs = now();

          const rejectApproval = (reason: string) => {
            sendJson(res, 403, {
              error: {
                code: 'APPROVAL_REQUIRED',
                message: `Destructive MCP tool "studio_cloud_render" requires a valid approvalGrantId (${reason})`,
                reason,
                toolName: 'studio_cloud_render',
                riskLevel: 'destructive',
                approvalCard: {
                  toolName: 'studio_cloud_render',
                  riskLevel: 'destructive',
                  actorId,
                  timelineId: timelineId || null,
                  issuedAt: new Date(nowMs).toISOString(),
                  expiresAt: new Date(nowMs + DEFAULT_APPROVAL_TTL_MS).toISOString(),
                },
              },
            });
          };

          // Fail closed on missing/invalid/expired/replayed/mismatched approvalGrantId
          if (!approvalGrantId) {
            rejectApproval('MISSING_APPROVAL_GRANT');
            return;
          }

          const grant = approvalGrants.get(approvalGrantId);
          if (!grant) {
            rejectApproval('UNKNOWN_APPROVAL_GRANT');
            return;
          }
          if (grant.usedAt !== null) {
            rejectApproval('APPROVAL_GRANT_ALREADY_USED');
            return;
          }
          if (nowMs >= grant.expiresAtMs) {
            rejectApproval('APPROVAL_GRANT_EXPIRED');
            return;
          }
          if (!timelineId) {
            sendJson(res, 400, {
              error: { code: 'INVALID_INPUT', message: 'arguments.timelineId is required' },
            });
            return;
          }
          if (
            grant.toolName !== 'studio_cloud_render' ||
            grant.actorId !== actorId ||
            grant.timelineId !== timelineId
          ) {
            rejectApproval('APPROVAL_GRANT_SCOPE_MISMATCH');
            return;
          }

          // Validate timeline + LGPL-only codec firewall + compute QuantPay credit estimate
          const exportPlan = timeline.planExport(timelineId, {
            target: 'CLOUD_PRO',
            videoCodec: typeof args['videoCodec'] === 'string' ? args['videoCodec'] : 'av1',
            audioCodec: typeof args['audioCodec'] === 'string' ? args['audioCodec'] : 'opus',
            width: typeof args['width'] === 'number' ? args['width'] : 3840,
            height: typeof args['height'] === 'number' ? args['height'] : 2160,
            fps: typeof args['fps'] === 'number' ? args['fps'] : undefined,
          });

          if (grant.maxCredits !== undefined && exportPlan.estimatedCredits > grant.maxCredits) {
            rejectApproval('ESTIMATED_CREDITS_EXCEED_APPROVAL_CAP');
            return;
          }

          // Consume single-use grant
          grant.usedAt = new Date(nowMs).toISOString();

          const jobId = `rnd_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
          sendJson(res, 200, {
            ok: true,
            toolName: 'studio_cloud_render',
            riskLevel: 'destructive',
            approvalGrantId: grant.approvalGrantId,
            result: {
              jobId,
              status: 'QUEUED_FOR_CLOUD_RENDER',
              timelineId,
              approvedBy: grant.approvedBy,
              exportPlan,
            },
          });
          return;
        }

        sendJson(res, 404, {
          error: {
            code: 'UNKNOWN_TOOL',
            message: `MCP tool "${toolName}" is not registered on quant-studio`,
          },
        });
        return;
      }

      sendJson(res, 404, {
        error: { code: 'NOT_FOUND', message: `Route ${method} ${pathname} not found` },
      });
    } catch (err) {
      if (
        err instanceof CreativeRegistryError ||
        err instanceof TimelineError ||
        err instanceof Studio3DError
      ) {
        sendJson(res, err.statusCode, {
          error: {
            code: err.code,
            message: err.message,
            ...(err.details ? { details: err.details } : {}),
          },
        });
        return;
      }
      sendJson(res, 500, {
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: err instanceof Error ? err.message : 'Unexpected server error',
        },
      });
    }
  });

  return {
    server,
    registry,
    timeline,
    studio3d,
    issueApprovalGrant,
    listen: (
      port = Number(process.env.PORT ?? DEFAULT_QUANT_STUDIO_PORT),
      host = '127.0.0.1',
    ) =>
      new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => {
          server.off('error', reject);
          const addr = server.address();
          const boundPort = typeof addr === 'object' && addr ? addr.port : port;
          resolve({ port: boundPort, host, url: `http://${host}:${boundPort}` });
        });
      }),
    close: () =>
      new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? DEFAULT_QUANT_STUDIO_PORT);
  const instance = createQuantStudioServer();
  instance.listen(port, '0.0.0.0').then(({ url }) => {
    console.log(
      `[quant-studio] QuantCooks Creative Suite + OpenCut + Higgsfield 3D API listening on ${url}`,
    );
  });
}
