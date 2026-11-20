-- QuantStudio (QuantCooks) Isolated PostgreSQL Schema (ADR-001)
-- Covers: Creative Engine WASM Bundle Manifests, OpenCut Timelines, Higgsfield 3D Scenes & Exports
CREATE SCHEMA IF NOT EXISTS quant_studio;

CREATE TABLE IF NOT EXISTS quant_studio.bundle_manifests (
  engine_id TEXT NOT NULL,
  version TEXT NOT NULL,
  target TEXT NOT NULL,
  spdx_license TEXT NOT NULL,
  manifest_sha256 TEXT NOT NULL,
  files_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (engine_id, version, target)
);

CREATE TABLE IF NOT EXISTS quant_studio.timelines (
  timeline_id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  title TEXT NOT NULL,
  fps SMALLINT NOT NULL DEFAULT 30,
  width INTEGER NOT NULL DEFAULT 1920,
  height INTEGER NOT NULL DEFAULT 1080,
  tracks_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS quant_studio.scenes_3d (
  scene_id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  prompt TEXT NOT NULL,
  style TEXT NOT NULL,
  scene_graph_json JSONB NOT NULL,
  camera_rig_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
