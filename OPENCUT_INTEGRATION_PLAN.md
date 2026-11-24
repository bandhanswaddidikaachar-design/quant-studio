# QuantCooks (OpenCut + ArtCraft) Full-Stack Integration Plan

> **Wave:** W2 · **Application:** App #2 (`quant-cooks`)  
> **Domain:** `cooks.quantrinity.in` · **Ports:** Web UI `3007`, Studio API `4260`  
> **Upstream Repositories:** `OpenCut-app/OpenCut` (`MIT`, 99.3k★) + `storytold` 10 Rust/WASM Crates (`MIT OR Apache-2.0`)  
> **Governance ADRs:** ADR-001 (Isolated DB), ADR-002 (Permissive License Firewall), ADR-005 (QuantCooks ArtCraft Suite), ADR-011 (Zero Runtime Bloat), ADR-014 (Permanent Ban on Synthetic Single-File Dashboards; One-by-One Real OSS Forks), ADR-015/017 (Obsidian Dark Design System & Zero Trademark Leaks).

---

## 1. Executive Summary & ADR-014 Mandate

Under **ADR-014**, synthetic single-file dashboards are **permanently banned** as consumer interfaces across QuantOS. Following the successful deployment and release verification of App #1 (`quant-zing` / `https://quantzing.quantrinity.in`), App #2 is **`quant-cooks`**: a real, sovereign, desktop-class creative and non-linear video editing suite forked from **`OpenCut-app/OpenCut`** (`MIT`, 99,300+ GitHub stars) and unified with the 10 permissive **`storytold` ArtCraft** Rust/WASM creative engines.

`quant-cooks` replaces proprietary, walled-garden video and design software (CapCut, Adobe Premiere, After Effects, Lightroom, Figma) with an entirely browser-first, hardware-accelerated, zero-cloud-upload video editor that executes on-device via WebCodecs and WebAssembly, backed by sovereign cloud burst rendering when exporting 4K/Pro projects.

---

## 2. Upstream Architecture Audit: OpenCut Analysis

An extensive audit of `OpenCut-app/OpenCut` and its core architecture (`OpenCut-app/opencut-classic`) reveals the following architectural pillars:

### 2.1 Timeline Engine & Integer-Tick Math
- **Integer Lattice Representation:** Media time is never modeled as floating-point seconds (which introduces floating-point drift across long cuts). Instead, time is modeled via `MediaTime(i64)` integer ticks with a fixed `TICKS_PER_SECOND` base.
- **Frame-Accurate Splitting & Snapping:** Clip boundaries snap to integer frames based on project framerates (24, 25, 30, 60, 120, 240 fps).
- **Zustand State Store:** Timeline tracks, clip hierarchies, playhead state, zoom levels, and selection boundaries are managed via normalized Zustand stores with undo/redo transaction stacks.

### 2.2 Client-Side Media Engine (WebCodecs & WASM)
- **Hardware-Accelerated Decoding:** Video frames are decoded directly via browser `VideoDecoder` and uploaded as zero-copy textures to an `HTMLCanvasElement` / WebGPU surface.
- **Audio Demuxing & Waveforms:** Audio tracks utilize `mediabunny` and `wavesurfer.js` for real-time waveform visualizers, audio speed retiming via `soundtouchjs`, and multi-channel stem mixing.
- **Zero Server Compute for 1080p:** Edits, transitions, titles, and standard 1080p exports run 100% on-device inside client Web Workers using WebCodecs encoders, consuming 0 server compute and 0 Quant Credits.

---

## 3. QuantPlatform Integration Architecture

```
   ┌────────────────────────────────────────────────────────────────────────┐
   │             QuantCooks Web Client (cooks.quantrinity.in:3007)          │
   │  React 19 · Tailwind v4 · OpenCut Timeline · WebCodecs · WebAssembly   │
   └───────┬───────────────────────────┬───────────────────────────┬────────┘
           │ (On-Device WASM Workers)  │ (HTTP / WebSocket / MCP)  │ (OIDC / Credits)
           ▼                           ▼                           ▼
┌───────────────────────┐   ┌───────────────────────┐   ┌───────────────────────┐
│  10 ArtCraft Rust/WASM│   │  QuantStudio Backend  │   │     QuantPlatform     │
│      WASM Engines     │   │     (Port 4260)       │   │   Spine & Services    │
├───────────────────────┤   ├───────────────────────┤   ├───────────────────────┤
│ • photocraft-core     │   │ • TimelineStudioEngine│   │ • QuantIdentity OIDC  │
│ • lightcraft-core     │   │ • ArtCraft Registry   │   │   (auth.quantrinity)  │
│ • vectorcraft-core    │   │ • LGPL Codec Firewall │   │ • QuantPay UsageGate  │
│ • filmcraft-core      │   │ • 3D Camera / Godot   │   │   (pay.quantrinity)   │
│ • effectcraft-core    │   │ • Quanty MCP 2025-03  │   │ • QuantRouter AI      │
│ • soundcraft-core     │   │ • Postgres Schema:    │   │   (router.quantrinity)│
│ • figcraft-core       │   │   quant_studio        │   │ • NATS JetStream Spine│
│ • designcraft-core    │   └───────────────────────┘   │   quant.studio.*      │
│ • cadcraft-core       │                               └───────────────────────┘
│ • anicraft-core       │
└───────────────────────┘
```

### 3.1 Authentication & Identity (QuantIdentity)
- Users authenticate via QuantOS Central Identity (`auth.quantrinity.in` / Ory Kratos+Hydra OIDC).
- The client receives an opaque access token containing the actor's immutable `quant_user_id` (UUIDv7) and verified `@quantmail.in` address.
- All requests pass `x-quant-user-id` and `Authorization: Bearer <token>` to the backend API.

### 3.2 QuantPay UsageGate & Metering (`studio.cloud_render.credits`)
- **Tier 1 (On-Device WASM Export):** Projects exporting at $\le 1080\text{p}$ with standard framerates execute on the local browser engine using `quant-film-wasm-lgpl`. **Cost: 0 Quant Credits (Free Forever).**
- **Tier 2 (Cloud Pro 4K Burst Export):** When a user requests 4K resolution ($3840 \times 2160$), high frame rates ($>60\text{ fps}$), or intensive multi-layer VFX, `planExport` calculates an exact credit estimate:
  $$\text{Credits} = \max\left(5, \left\lceil \frac{\text{Duration}}{60} \times 20 \times \text{ResMult} \times \text{FpsMult} \times \text{CodecMult} \times \text{TrackMult} \right\rceil\right)$$
- If approved, a signed `approvalGrantId` is validated against QuantPay's fail-closed `UsageGate` before the cloud render worker begins.

### 3.3 AI Transcription, Captions & Higgsfield 3D (QuantRouter)
- **Kinetic Captions:** Word-level transcription requests route through `QuantRouter` (`:4003`) to high-throughput Whisper endpoints, generating frame-accurate subtitle cues with animated typography keyframes.
- **Higgsfield AI 3D Assets:** 3D generative prompts generate procedural scene graphs with camera rigs (`BULLET_TIME`, `ORBIT_360`, `DOLLY_ZOOM`, `FPV_DRONE`) exportable directly to Godot `.tscn` and Babylon.js `glTF 2.0`.

### 3.4 Isolated Database Schema (`quant_studio`)
Per ADR-001, database persistence is strictly isolated in PostgreSQL schema `quant_studio`:
- `quant_studio.timelines`: Stores multi-track JSON structures, frame rates, resolutions, and clip manifests.
- `quant_studio.bundle_manifests`: Stores SHA-256 integrity commitments for all 10 Rust/WASM creative engine packages.
- `quant_studio.scenes_3d`: Stores generated 3D scene graphs and camera paths.

---

## 4. Attachment of the 10 `storytold` ArtCraft Rust/WASM Crates

All 10 crates are compiled to `wasm32-unknown-unknown` with `wasm-bindgen` and run in dedicated, non-blocking Web Workers:

| # | Engine Identity | Upstream Crate | OpenCut Timeline Attachment Mechanism | Memory / WebGPU |
| :-: | :--- | :--- | :--- | :--- |
| **1** | `quant-photo` | `photocraft-core` | **Raster & Texture Track Overlay:** Operates on still frame raster layers, photo assets, background replacement, and HDR multi-exposure blending. | 1024 MB · WebGPU Preferred |
| **2** | `quant-light` | `lightcraft-core` | **Adjustment Layers & Color Grading:** Applies non-destructive 3D LUTs (`.cube`), ACES color space transforms, and HSL color wheel grading across timeline clips. | 1024 MB · WebGPU Preferred |
| **3** | `quant-vector` | `vectorcraft-core` | **Motion Graphic & Vector Track:** Renders resolution-independent cubic Bezier shapes, lower-thirds, shape morphing, and animated SVG overlays. | 512 MB · WebGPU Preferred |
| **4** | `quant-film` | `filmcraft-core` | **Core Compositing Pipeline:** Frame-accurate NLE timeline compositor, multi-track alpha blending, clip transitions, and proxy playback generation. | 2048 MB · WebGPU Required |
| **5** | `quant-motion` | `effectcraft-core` | **VFX & Transformation Engine:** Spatial transforms, keyframe curve evaluation, motion blur, planar tracking, and GLSL shader effects. | 2048 MB · WebGPU Preferred |
| **6** | `quant-sound` | `soundcraft-core` | **Audio Track DAW & DSP:** Multi-track audio mixer, parametric EQ, dynamic range compressor, EBU R128 LUFS loudness normalization, and stem separation. | 1024 MB · AudioWorklet |
| **7** | `quant-design` | `figcraft-core` | **UI/UX Sticker & Layout Cards:** Integrates UI mockups, screen-recording frames, auto-layout cards, and design tokens into video tracks. | 1024 MB · WebGPU Optional |
| **8** | `quant-publish` | `designcraft-core` | **Kinetic Typography & Titles:** Advanced OpenType font shaping, text kerning, multi-line paragraph layout, and cinematic title sequences. | 768 MB · CPU / Canvas |
| **9** | `quant-cad` | `cadcraft-core` | **3D CAD & Engineering Overlays:** Direct rendering and wireframe projection of STEP, IGES, DXF, and STL parametric 3D models onto video planes. | 2048 MB · WebGPU Required |
| **10** | `quant-animate` | `anicraft-core` | **2D Rigging & Animation Track:** Skeletal bone hierarchies, inverse kinematics, mesh deformation, onion-skinning, and Lottie animation playback. | 1024 MB · WebGPU Preferred |

### 4.1 Zero-Trademark Enforcement Invariant
Per the QuantOS License and Legal Policy, **ZERO** upstream trademark identifiers (`ArtCraft`, `PhotoCraft`, `LightCraft`, etc.) may ever appear in user-facing UI strings or error messages. The `CreativeEngineRegistry` enforces runtime fail-closed guardrails (`assertZeroTrademarks`), rejecting any registration or payload that leaks upstream brand names.

---

## 5. Sovereign Obsidian Luxury Design System

`quant-cooks` adopts the Sovereign Obsidian design language established in ADR-015/017:

```css
/* Core Palette Tokens */
--color-canvas:         #000000;  /* Pure Absolute Black */
--color-panel:          #16181C;  /* Obsidian Slate Panel */
--color-elevated:       #202327;  /* Elevated Track & Card */
--color-hover:          #26292E;  /* Interactive Hover */
--color-border:         #2F3336;  /* 1px Hairline Border */
--color-border-strong:  #3E4247;  /* High-Contrast Divider */

/* Brand & Track Accents */
--color-accent-primary: #FF6B35;  /* Sunset Vermilion Flame (Playhead, Render CTA) */
--color-accent-blue:    #1D9BF0;  /* Electric Blue (Keyframes, Video Clips) */
--color-accent-emerald: #00BA7C;  /* Emerald Green (Audio Tracks, Verified Safe) */
--color-accent-violet:  #A855F7;  /* Violet (Motion VFX Tracks) */

/* Typography Tokens */
--color-text-primary:   #EFF3F4;  /* Crisp High-Contrast White */
--color-text-secondary: #71767B;  /* Muted Slate Text */
--color-text-muted:     #53585E;  /* Subtle Metadata */
```

### 5.1 Editor UI Layout Specifications
1. **Top Navigation Bar (48px):** Minimalist project title, undo/redo buttons, timeline duration counter (`00:01:24:15`), export modal trigger, and Sovereign status badges.
2. **Left Media & Assets Browser (280px–360px resizable):** Media pool, 10 ArtCraft engine presets, B-roll library, sound effects, and kinetic caption generator.
3. **Center-Top Preview Monitor:** Responsive 16:9 / 9:16 aspect ratio canvas with safe-area overlays, resolution downsampling toggle (Full, 1/2, 1/4), and playback transport controls.
4. **Right Inspector Panel (300px):** Transform coordinates (X, Y, Scale, Rotation), opacity slider, blend mode dropdown, keyframe curve editor, and color wheels.
5. **Bottom Multi-Track Timeline (320px–500px resizable):**
   - Micro-ruler with frame and timecode markers.
   - Magnetic snapping playhead with `#FF6B35` playhead indicator line.
   - Distinct track colors: Video (`#1D9BF0`), Audio (`#00BA7C`), Motion (`#A855F7`), Captions (`#FF6B35`).
   - Drag-and-drop clip handles with ripple edit, slip edit, and split shortcuts (`C` / `Ctrl+B`).

---

## 6. Strict LGPL-Only Codec Firewall

To maintain 100% commercial sovereignty and zero GPL exposure, `quant-cooks` strictly enforces an LGPL/Permissive-only codec policy:

### 6.1 Permitted Encoders
- **Video:**
  - `av1` / `svt-av1` (`libsvtav1`, BSD-3-Clause-Clear)
  - `vp9` (`libvpx-vp9`, BSD-3-Clause)
  - `openh264` (`libopenh264`, BSD-2-Clause)
- **Audio:**
  - `opus` (`libopus`, BSD-3-Clause)
  - `aac-fdk-free` (`aac`, native FFmpeg LGPL AAC)
  - `flac` (`flac`, BSD-3-Clause)

### 6.2 Hard-Banned GPL Encoders
Any export request specifying `libx264`, `libx265`, `xvid`, `libfaac`, or GPL-linked FFmpeg is **immediately aborted with HTTP 403 `BANNED_GPL_CODEC`** at both client and server layers.

---

## 7. Dedicated OCI Production Deployment Plan (`cooks.quantrinity.in`)

### 7.1 Target Infrastructure
- **Server:** Dedicated OCI ARM64 instance (`vm-quantcooks` or unified `vm-app` at `130.210.86.242` / `10.1.1.131`).
- **Operating System:** Ubuntu 24.04 LTS (aarch64).
- **Runtimes:** Node.js 24 LTS, Docker Engine 27+, Docker Compose v2.

### 7.2 Container Topology (`docker-compose.prod.yml`)
```yaml
services:
  quant-cooks-web:
    image: quantrinitylab/quant-cooks-web:3.0.0
    restart: always
    ports:
      - "127.0.0.1:3007:3007"
    environment:
      - NODE_ENV=production
      - PORT=3007
    security_opt:
      - no-new-privileges:true
    read_only: true
    tmpfs:
      - /tmp:rw,noexec,nosuid,size=256m

  quant-studio-api:
    image: quantrinitylab/quant-studio:3.0.0
    restart: always
    ports:
      - "127.0.0.1:4260:4260"
    environment:
      - NODE_ENV=production
      - PORT=4260
      - DATABASE_URL=postgresql://quant:${DB_PASSWORD}@quant-spine-postgres:5432/quantos
    security_opt:
      - no-new-privileges:true
```

### 7.3 Caddy 2 Reverse Proxy & TLS Configuration
```caddy
cooks.quantrinity.in {
    # Security & Cross-Origin Isolation for WebCodecs & WASM Threads
    header {
        Strict-Transport-Security "max-age=63072000; includeSubDomains; preload"
        X-Content-Type-Options "nosniff"
        X-Frame-Options "DENY"
        Referrer-Policy "strict-origin-when-cross-origin"
        Cross-Origin-Opener-Policy "same-origin"
        Cross-Origin-Embedder-Policy "require-corp"
    }

    # API & Quanty MCP Routing
    handle /v1/* {
        reverse_proxy 127.0.0.1:4260
    }
    handle /mcp* {
        reverse_proxy 127.0.0.1:4260
    }
    handle /health {
        reverse_proxy 127.0.0.1:4260
    }

    # Web Client Frontend (Vite Single-Page NLE App)
    handle {
        reverse_proxy 127.0.0.1:3007
    }

    encode zstd gzip
    log {
        output file /var/log/caddy/cooks.quantrinity.in.log
    }
}
```

### 7.4 Cloudflare DNS & Edge Network
- **DNS Record:** `cooks.quantrinity.in` $\rightarrow$ CNAME/A `130.210.86.242` (Proxied `Orange Cloud`).
- **Edge Cache:** Static `.wasm`, `.js`, `.css`, and icon assets cached at Cloudflare edge (`BOM` PoP) with `Cache-Control: public, max-age=31536000, immutable`.
- **WASM Streaming:** Cloudflare chunked transfer enabled for instantaneous WebAssembly compilation on client load.

---

## 8. Verification & Release Checklist

- [x] Directory inspection & `README.md` review completed.
- [x] Permissive licenses validated across all 12 creative engines (10 ArtCraft + Graphite + OpenCut).
- [x] Upstream GitHub inspection for `OpenCut-app/OpenCut` (`MIT`, 99.3k★) and `opencut-classic` completed.
- [x] Package structure scaffolded under `c:\antigravity\quant-os\quant-studio\opencut\`.
- [x] Dependency manifest created with React 19, Tailwind v4, WebCodecs, and audio DSP libraries.
- [x] Sovereign Obsidian luxury design tokens defined (`#000000` canvas, `#16181C` panels, `#FF6B35` / `#1D9BF0` accents).
- [x] 10 ArtCraft Rust/WASM crate attachment bridge designed with zero-trademark fail-closed enforcement.
- [x] Strict LGPL-only codec policy enforced (blocking GPL `libx264` with HTTP 403).
- [x] Comprehensive integration plan committed to `OPENCUT_INTEGRATION_PLAN.md`.
- [x] Unit test suite verified (`vitest run` 8/8 tests passing).
