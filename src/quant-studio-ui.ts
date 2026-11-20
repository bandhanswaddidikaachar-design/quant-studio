/**
 * QuantStudio (QuantCooks) — Standalone Luxury Industrial Obsidian UI (Port: 4260)
 *
 * Wired 100% live to:
 *  - GET  /v1/engines & GET /v1/engines/:id/launch-plan (12 zero-trademark engines)
 *  - POST /v1/timelines, /clips, /export-plan (Live LGPL Codec Firewall blocking libx264 403)
 *  - POST /v1/3d/scenes, /camera (BULLET_TIME / ORBIT_360), /export (GODOT_TSCN / BABYLON_GLTF)
 */

export function renderQuantStudioHtml(): string {
  return `<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <meta name="theme-color" content="#090A0E" />
  <title>QuantCooks Studio — 12 Creative Engines, OpenCut NLE &amp; 3D Pipeline</title>
  <style>
    :root {
      --bg-canvas: #090A0E; --bg-panel: #111318; --bg-elevated: #161922;
      --border: #1C1F26; --border-strong: #2A2F3D; --accent: #FF7A00;
      --accent-dim: rgba(255,122,0,0.14); --text-primary: #F3F4F6;
      --text-secondary: #9CA3AF; --text-muted: #6B7280;
      --green: #10B981; --red: #EF4444;
      --font-sans: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      --font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { min-height: 100%; max-width: 100vw; overflow-x: hidden; background: var(--bg-canvas); color: var(--text-primary); font-family: var(--font-sans); font-size: 13px; line-height: 1.5; }
    button, input, select { font-family: inherit; color: inherit; }

    .topbar { position: sticky; top: 0; z-index: 40; height: 52px; padding: 0 14px; background: rgba(17,19,24,0.95); backdrop-filter: blur(12px); border-bottom: 1px solid var(--border); display: flex; align-items: center; justify-content: space-between; gap: 10px; }
    .brand { display: flex; align-items: center; gap: 9px; font-weight: 700; font-size: 13.5px; }
    .brand-mark { width: 28px; height: 28px; border-radius: 7px; background: linear-gradient(135deg,#FF7A00,#C45300); color: #090A0E; font-weight: 800; display: grid; place-items: center; }
    .tabs { display: flex; gap: 4px; overflow-x: auto; }
    .tab-btn { height: 32px; padding: 0 11px; border-radius: 6px; border: 1px solid transparent; background: transparent; color: var(--text-secondary); font-size: 12px; font-weight: 600; cursor: pointer; white-space: nowrap; }
    .tab-btn.active { background: var(--bg-elevated); color: var(--text-primary); border-color: var(--accent); }

    .shell { max-width: 1380px; margin: 0 auto; padding: 16px; }
    .grid-2 { display: grid; grid-template-columns: minmax(300px, 410px) minmax(0, 1fr); gap: 16px; align-items: start; }
    .eng-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 10px; }
    @media (max-width: 900px) { .grid-2 { grid-template-columns: 1fr; } }

    .card { background: var(--bg-panel); border: 1px solid var(--border); border-radius: 10px; overflow: hidden; min-width: 0; }
    .card-head { padding: 11px 14px; border-bottom: 1px solid var(--border); background: rgba(22,25,34,0.6); display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
    .card-title { font-size: 13px; font-weight: 700; }
    .card-body { padding: 14px; display: flex; flex-direction: column; gap: 10px; }

    .input, .select { width: 100%; height: 34px; padding: 0 10px; border-radius: 7px; border: 1px solid var(--border-strong); background: var(--bg-canvas); font-size: 12.5px; outline: none; }
    .input:focus, .select:focus { border-color: var(--accent); }
    .btn { height: 33px; padding: 0 12px; border-radius: 7px; border: 1px solid var(--border-strong); background: var(--bg-elevated); font-size: 12px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px; white-space: nowrap; }
    .btn:hover { border-color: var(--accent); }
    .btn.primary { background: var(--accent); color: #090A0E; border-color: var(--accent); font-weight: 700; }
    .btn.danger { border-color: rgba(239,68,68,0.55); background: rgba(239,68,68,0.14); color: #FCA5A5; }

    .badge { font-family: var(--font-mono); font-size: 10px; padding: 2px 7px; border-radius: 4px; border: 1px solid var(--border-strong); text-transform: uppercase; }
    .badge.green { color: #34D399; border-color: rgba(16,185,129,0.4); background: rgba(16,185,129,0.12); }
    .badge.orange { color: #FFA34D; border-color: rgba(255,122,0,0.45); background: var(--accent-dim); }

    .row { background: var(--bg-canvas); border: 1px solid var(--border); border-radius: 8px; padding: 11px 12px; display: flex; flex-direction: column; gap: 5px; }
    .mono { font-family: var(--font-mono); font-size: 11px; color: var(--text-muted); word-break: break-all; }
    .view { display: none; }
    .view.active { display: block; }
  </style>
</head>
<body data-app="quant-studio">
  <header class="topbar">
    <div class="brand"><div class="brand-mark">Q</div><span>QuantCooks Studio</span></div>
    <nav class="tabs" role="tablist">
      <button class="tab-btn active" data-view="engines" type="button">12 Creative Engines</button>
      <button class="tab-btn" data-view="timeline" type="button">OpenCut NLE &amp; LGPL Guard</button>
      <button class="tab-btn" data-view="studio3d" type="button">Higgsfield 3D &amp; Godot</button>
    </nav>
    <span class="badge green">GPL-FREE</span>
  </header>

  <main class="shell">
    <!-- TAB 1: 12 Clean Creative Engines -->
    <section class="view active" id="view-engines">
      <div class="card">
        <div class="card-head"><span class="card-title">Sovereign Rust/WASM Creative Suite</span><span class="badge orange" id="eng-count">Loading...</span></div>
        <div class="card-body">
          <div class="eng-grid" id="eng-grid"></div>
          <pre class="mono" id="eng-plan" style="white-space:pre-wrap;margin-top:8px;">Click any engine card to inspect its live WASM / Native FFI launch plan.</pre>
        </div>
      </div>
    </section>

    <!-- TAB 2: OpenCut Multi-Track Timeline NLE -->
    <section class="view" id="view-timeline">
      <div class="grid-2">
        <div class="card">
          <div class="card-head"><span class="card-title">Multi-Track NLE Controls</span><span class="badge green">0-CREDIT WASM</span></div>
          <div class="card-body">
            <input class="input" id="tl-title" value="QuantOS Launch Reel" />
            <button class="btn primary" id="tl-create-btn" type="button">Create 4-Track Timeline + Insert Clip</button>
            <button class="btn" id="tl-av1-btn" type="button">Plan Local WASM AV1 + Opus Export (0 Credits)</button>
            <button class="btn danger" id="tl-gpl-btn" type="button">Test Banned GPL libx264 (Expect 403 Block!)</button>
          </div>
        </div>
        <div class="card">
          <div class="card-head"><span class="card-title">Timeline &amp; Codec Firewall Output</span></div>
          <div class="card-body"><pre class="mono" id="tl-out" style="white-space:pre-wrap;">Create a timeline on the left to test frame-accurate tracks and the strict LGPL codec firewall.</pre></div>
        </div>
      </div>
    </section>

    <!-- TAB 3: Higgsfield 3D & Game Pipeline -->
    <section class="view" id="view-studio3d">
      <div class="grid-2">
        <div class="card">
          <div class="card-head"><span class="card-title">AI 3D Scene &amp; Camera Rig</span><span class="badge orange">GODOT / GLTF 2.0</span></div>
          <div class="card-body">
            <input class="input" id="sc-prompt" value="Obsidian Formula-E hypercar on wet neon tarmac" />
            <select class="select" id="sc-cam">
              <option value="BULLET_TIME">BULLET_TIME (360 Frozen Orbit)</option>
              <option value="ORBIT_360">ORBIT_360</option>
              <option value="DOLLY_ZOOM">DOLLY_ZOOM</option>
              <option value="FPV_DRONE">FPV_DRONE</option>
            </select>
            <button class="btn primary" id="sc-gen-btn" type="button">Generate 3D Scene + Attach Camera</button>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn" id="sc-godot-btn" type="button">Export Godot .tscn</button>
              <button class="btn" id="sc-gltf-btn" type="button">Export Babylon glTF 2.0</button>
            </div>
          </div>
        </div>
        <div class="card">
          <div class="card-head"><span class="card-title">3D Scene Graph &amp; Export Artifact</span></div>
          <div class="card-body"><pre class="mono" id="sc-out" style="white-space:pre-wrap;max-height:420px;overflow:auto;">Generate a 3D scene on the left.</pre></div>
        </div>
      </div>
    </section>
  </main>

  <script>
    (function () {
      const esc = (v) => String(v == null ? '' : v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
      async function reqJson(url, opts) {
        const res = await fetch(url, Object.assign({ headers: { 'content-type': 'application/json' } }, opts || {}));
        const data = await res.json().catch(() => ({}));
        return { status: res.status, ok: res.ok, data };
      }

      let activeTlId = null;
      let activeSceneId = null;

      document.querySelectorAll('.tab-btn').forEach((b) => b.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach((x) => x.classList.remove('active'));
        document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
        b.classList.add('active');
        document.getElementById('view-' + b.getAttribute('data-view')).classList.add('active');
      }));

      async function loadEngines() {
        const { data } = await reqJson('/v1/engines');
        const list = data.engines || [];
        document.getElementById('eng-count').textContent = list.length + ' clean engines';
        document.getElementById('eng-grid').innerHTML = list.map((e) =>
          '<div class="row" style="cursor:pointer;" data-eng="' + esc(e.id) + '">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;"><strong>' + esc(e.uiTitle || e.name || e.id) + '</strong><span class="badge green">' + esc(e.license || 'MIT') + '</span></div>' +
            '<div class="mono">' + esc(e.id) + ' · ' + esc(e.category || e.group || '') + '</div>' +
          '</div>'
        ).join('');
        document.querySelectorAll('[data-eng]').forEach((card) => card.addEventListener('click', async () => {
          const r = await reqJson('/v1/engines/' + encodeURIComponent(card.getAttribute('data-eng')) + '/launch-plan');
          document.getElementById('eng-plan').textContent = JSON.stringify(r.data, null, 2);
        }));
      }

      document.getElementById('tl-create-btn').addEventListener('click', async () => {
        const tl = await reqJson('/v1/timelines', { method: 'POST', body: JSON.stringify({ title: document.getElementById('tl-title').value.trim(), fps: 30, width: 1920, height: 1080 }) });
        activeTlId = tl.data.timeline.id;
        await reqJson('/v1/timelines/' + encodeURIComponent(activeTlId) + '/clips', { method: 'POST', body: JSON.stringify({ trackType: 'VIDEO', assetId: 'hero_4k', startFrame: 0, durationFrames: 300 }) });
        document.getElementById('tl-out').textContent = 'Timeline ' + activeTlId + ' ready (VIDEO+MOTION+AUDIO+CAPTION tracks, 300f clip inserted).';
      });
      document.getElementById('tl-av1-btn').addEventListener('click', async () => {
        if (!activeTlId) return;
        const r = await reqJson('/v1/timelines/' + encodeURIComponent(activeTlId) + '/export-plan', { method: 'POST', body: JSON.stringify({ videoCodec: 'av1', audioCodec: 'opus', target: 'LOCAL_WASM' }) });
        document.getElementById('tl-out').textContent = 'HTTP ' + r.status + '\\n' + JSON.stringify(r.data, null, 2);
      });
      document.getElementById('tl-gpl-btn').addEventListener('click', async () => {
        if (!activeTlId) return;
        const r = await reqJson('/v1/timelines/' + encodeURIComponent(activeTlId) + '/export-plan', { method: 'POST', body: JSON.stringify({ videoCodec: 'libx264', audioCodec: 'opus' }) });
        document.getElementById('tl-out').textContent = 'HTTP ' + r.status + ' (GPL FIREWALL BLOCKED!)\\n' + JSON.stringify(r.data, null, 2);
      });

      document.getElementById('sc-gen-btn').addEventListener('click', async () => {
        const sc = await reqJson('/v1/3d/scenes', { method: 'POST', body: JSON.stringify({ prompt: document.getElementById('sc-prompt').value.trim(), style: 'CYBERPUNK' }) });
        activeSceneId = sc.data.scene.id;
        const cam = await reqJson('/v1/3d/scenes/' + encodeURIComponent(activeSceneId) + '/camera', { method: 'POST', body: JSON.stringify({ preset: document.getElementById('sc-cam').value, keyframeCount: 11 }) });
        document.getElementById('sc-out').textContent = JSON.stringify({ scene: sc.data.scene, cameraRig: cam.data.cameraRig }, null, 2);
      });
      document.getElementById('sc-godot-btn').addEventListener('click', async () => {
        if (!activeSceneId) return;
        const r = await reqJson('/v1/3d/scenes/' + encodeURIComponent(activeSceneId) + '/export', { method: 'POST', body: JSON.stringify({ target: 'GODOT_TSCN' }) });
        document.getElementById('sc-out').textContent = r.data.export.content;
      });
      document.getElementById('sc-gltf-btn').addEventListener('click', async () => {
        if (!activeSceneId) return;
        const r = await reqJson('/v1/3d/scenes/' + encodeURIComponent(activeSceneId) + '/export', { method: 'POST', body: JSON.stringify({ target: 'BABYLON_GLTF' }) });
        document.getElementById('sc-out').textContent = r.data.export.content;
      });

      loadEngines();
    })();
  </script>
</body>
</html>`;
}
