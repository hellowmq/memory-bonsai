<div align="center">

# Memory Bonsai · 记忆盆栽

**Turn your local AI Agents' global memories into a 360° interactive 3D floating-island bonsai — water it to grow, click any leaf or bough to trace back what your Agents understand about *you*.**

[English](./README.md) | [简体中文](./README.zh-CN.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-3d7a5a.svg)](./LICENSE)
[![Three.js](https://img.shields.io/badge/Three.js-r175-000000.svg?logo=threedotjs)](https://threejs.org/)
[![Blender 4.5](https://img.shields.io/badge/Blender-4.5%20LTS-f5792a.svg?logo=blender)](https://www.blender.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178c6.svg?logo=typescript)](https://www.typescriptlang.org/)

<br />

<img src="./docs/media/preview-watering-provenance.gif" alt="Memory Bonsai watering growth and reverse provenance lookup demo" width="880" />

</div>

---

## Why Memory Bonsai?

AI coding and desktop Agents quietly accumulate rich global memories about you — your **aesthetic tastes**, **active tools and hardware**, **creative pursuits**, and **decision tendencies** — buried inside hidden Markdown files and SQLite databases.

**Memory Bonsai** projects those flat, invisible files into a living, sculpted 3D object:

- **Cognitive Projection, Not AI Guardrail Dumps**: Automatically filters out noisy execution guardrails (API-key rules, sandbox workarounds, `/plan` cron logs, empty template placeholders) and surfaces what Agents actually know about *you* across four dimensions: **Decision Tendencies**, **Aesthetic Tastes**, **Active Stack**, and **Creations & Projects**.
- **Bidirectional Reverse Provenance**: Click any root, trunk segment, forked sub-twig rosette, or blossom in the 3D scene — or pick a node in the cognitive tree — to illuminate its full ancestral lineage (`Root → Trunk → Branch → Leaf`) and inspect both the distilled insight and the original local evidence snippet.
- **Zero Project-Directory Scanning**: Reads only fixed, centralized global Agent stores in `~/` in a few milliseconds (`readOnly` SQLite + Markdown parsing), never crawling project repositories.
- **Airy Botanical Separation**: Every leaf memory sits on its own woody forked sub-twig with enforced spatial clearance so neighboring memories never tangle together.

---

## 3 Custom GLSL Shaders on One Blender Asset

The 3D bonsai is modeled in **Blender 4.5 LTS** (`assets/memory-bonsai.blend`), exported with embedded procedural fBm PBR textures (`public/models/memory-bonsai.glb`), and shaded in real time with **three custom `onBeforeCompile` GLSL optical pipelines** over `MeshPhysicalMaterial` + `PMREMGenerator` studio reflections:

<div align="center">
  <img src="./docs/media/preview-shader-themes.gif" alt="Switching between Wabi-Sabi Ink Ceramic, Cyber Jade, and Ghibli Clay GLSL shaders" width="880" />
</div>

<br />

| Wabi-Sabi Ceramic (`zen-ceramic`) | Cyber Jade (`cyber-jade`) | Handcrafted Clay (`ghibli-clay`) |
| :---: | :---: | :---: |
| <img src="./docs/media/theme-zen-ceramic.png" alt="Wabi-Sabi Ceramic shader style" width="280" /> | <img src="./docs/media/theme-cyber-jade.png" alt="Cyber Jade shader style" width="280" /> | <img src="./docs/media/theme-ghibli-clay.png" alt="Handcrafted Clay shader style" width="280" /> |
| Cool mineral-ink crevice shadows, sumi-ink grazing contours, sunlit leaf translucency, washi paper micro-grain, and glazed stoneware `clearcoat`. | Deep contrast with crystalline cyan Fresnel rims, animated vertical spiritual-vein waves boosted on watering, and mirror-gloss obsidian pot glaze. | Smooth anti-aliased 3-band Ghibli cel shading with cool violet shadows, warm cream sunlight highlights, and matte clay surfaces. |

---

## Supported Global Memory Sources & Privacy Model

When running locally via Vite, the read-only adapter in [`server/memoryLoader.mjs`](./server/memoryLoader.mjs) inspects only centralized global user stores (and gracefully falls back to a built-in fictional demo profile if none are present):

| Agent / Tool | Local Global Path Read | Mapped Cognitive Signals |
| :--- | :--- | :--- |
| **Claude Code** | `~/.claude/CLAUDE.md`, `~/.claude/projects/*/memory/MEMORY.md` | Decision preferences, engineering taste, workflow stack |
| **Codex** | `~/.codex/memories/memory_summary.md`, `~/.codex/memories_v2/memory_summary.md` | User profile roots, decision tendencies, creative/research clusters |
| **Antigravity** | `~/.gemini/antigravity/conversation_summaries.db` (read-only) & `~/.gemini/config/skills/` | Active workspace topics & crystallized skill blossoms |
| **WorkBuddy** | `~/.workbuddy/MEMORY.md` | Cross-project tools and long-term workflow notes |

- **100% Local & Loopback-Isolated**: Nothing leaves your machine. No LLM API calls are required, and Vite binds `/api/memories` to `127.0.0.1` with same-origin loopback checks while blocking `*.local.json` from static serving.
- **Built-in Demo Mode (`dist/` & `npm run dev:demo`)**: For **public hosting**, always deploy the static `dist/` bundle (`npm run build`), which contains zero `/api/memories` backend and renders only [`src/demoData.ts`](./src/demoData.ts). For **local isolated preview**, run `npm run dev:demo` or open `?mode=demo`.
- **Out-of-Root Local Override**: Store custom curated trees at `~/.memory-bonsai/bonsai.local.json` (outside the served Vite web root, or override path via `BONSAI_LOCAL_FILE`). If incomplete or malformed, the UI displays a warning and safely falls back to scanning.

---

## Quick Start

### Option A — Use with Agent Skill (Recommended)

This repository serves as both the **Live Demo (`?mode=demo`)** and the **3D Bonsai Scaffold** (`server/memoryLoader.mjs` provides a zero-LLM keyword fallback). For dramatically sharper semantic distillation — turning messy Markdown/SQLite memory logs into clean personal insights mapped onto the exact 3D Blender slot budget — install the bundled Agent Skill [`skills/memory-bonsai/SKILL.md`](./skills/memory-bonsai/SKILL.md):

```bash
# Install for Claude Code, Codex, Antigravity, or cross-agent ~/.agents/skills
mkdir -p ~/.agents/skills && ln -sfn "$(pwd)/skills/memory-bonsai" ~/.agents/skills/memory-bonsai
# Or copy into tool-specific skill directories:
# cp -r skills/memory-bonsai ~/.claude/skills/memory-bonsai
# cp -r skills/memory-bonsai ~/.codex/skills/memory-bonsai
```

Then ask your Agent:
- *"Plant my Memory Bonsai"* — automatically clones/locates the scaffold, distills your global memories into `~/.memory-bonsai/bonsai.local.json` (outside the Vite web root, with AI guardrails & secrets stripped), optionally sets `public/bonsai.config.json`, and launches `http://localhost:5173/`.
- *"Water my Memory Bonsai"* — incrementally syncs newly emerged preferences, tools, and skill blossoms into `~/.memory-bonsai/bonsai.local.json`.

### Option B — Run the Scaffold Directly

#### Prerequisites
- **Node.js 22.13+** (`node:sqlite` is enabled by default since Node 22.13 with zero native C++ build steps; tested on Node 22 & 26)
- Optional: **Blender 4.5 LTS** if you want to edit or regenerate the 3D `.blend` / `.glb` model

#### Run Locally

```bash
git clone https://github.com/hellowmq/memory-bonsai.git
cd memory-bonsai
npm install
npm run dev
```

- **Your real local memories**: `http://localhost:5173/`
- **Isolated Demo Mode** (safe for screen-sharing & recording): `npm run dev:demo` or open `http://localhost:5173/?mode=demo`

### Template Configuration (`public/bonsai.config.json`)

Because style templates and 3D diorama presets are heavy configuration choices rather than high-frequency toggles, the main canvas stays uncluttered. You can choose your preferred template in three ways:
1. **Default Config File**: Edit [`public/bonsai.config.json`](./public/bonsai.config.json) (`"template": "zen-ceramic" | "cyber-jade" | "ghibli-clay"`, plus `modelUrl`, `autoRotate`, and `initialGrowthStage`).
2. **Deep Settings Menu**: Click **`⚙ 配置`** in the top-right controls, pick a shader style, and click **Save & Reload** (stored in `localStorage` and applied on refresh).
3. **URL Override**: Append `?theme=cyber-jade` (or `zen-ceramic` / `ghibli-clay`) for quick comparison or bookmarking.

### Build Static Bundle / Deploy to GitHub Pages

```bash
npm run typecheck
npm run build
```

The generated `dist/` folder uses relative asset paths (`base: './'`) and automatically falls back to Demo Mode when `/api/memories` is absent. A ready-to-use workflow is included at [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml) — enable **Settings → Pages → GitHub Actions** after pushing to `main` to publish your live interactive demo.

---

## Customizing the 3D Model in Blender 4.5

You can open [`assets/memory-bonsai.blend`](./assets/memory-bonsai.blend) directly in Blender to sculpt a pine, sakura, maple, or crystal bonsai of your own, or regenerate the procedural diorama via [`blender/generate_bonsai.py`](./blender/generate_bonsai.py).

Keep the **Named Slot Contract** so Three.js binds cognitive nodes cleanly (place each leaf/blossom object's origin pivot at its twig joint so watering growth unfurls naturally):

| Slot Name Pattern | Count | Cognitive Mapping |
| :--- | :---: | :--- |
| `Root_01` .. `Root_04` | 4 | Core identity & foundational values |
| `Trunk_01` .. `Trunk_04` | 4 | Primary decision tendencies |
| `Branch_01` .. `Branch_04` | 4 | 4 main cognitive boughs (Aesthetic, Stack, Creation, Projects) |
| `Leaf_B1_01` .. `Leaf_B4_06` | 24 | Individual memory tufts on forked sub-twigs (6 per branch) |
| `Blossom_B1_01` .. `Blossom_B4_02` | 8 | Skill / capability blossoms perched on outer twigs (2 per branch) |
| `Island_*`, `Pot_*` | Scenic | Floating cliff, moss terrace, Tokoname tray, stone lantern (*Toro*), satellite shards |

After editing [`assets/memory-bonsai.blend`](./assets/memory-bonsai.blend), re-export `public/models/memory-bonsai.glb`:

```bash
npm run export:model
# Or regenerate the procedural Blender model from scratch:
npm run build:model
```

---

## Project Structure

```text
memory-bonsai/
├── assets/
│   └── memory-bonsai.blend          # Editable Blender 4.5 LTS source scene
├── blender/
│   ├── generate_bonsai.py           # Headless procedural PBR bonsai generator
│   └── export_glb.py                # Re-export helper for manual .blend edits
├── docs/
│   └── media/                       # README previews & GLSL theme screenshots
├── public/
│   ├── bonsai.config.json           # Declarative default style & diorama config
│   └── models/
│       └── memory-bonsai.glb        # Exported glTF binary with packed fBm textures
├── server/
│   └── memoryLoader.mjs             # Read-only global Agent memory distiller (zero-LLM fallback)
├── skills/
│   └── memory-bonsai/
│       └── SKILL.md                 # Agent Skill for semantic memory distillation & watering
├── src/
│   ├── bonsai/
│   │   ├── BonsaiScene.ts           # GLTFLoader, PMREM lighting, raycasting & watering FX
│   │   └── shaders.ts               # 3-mode GLSL shader pipeline (Ink / Cyber / Ghibli)
│   ├── demoData.json                # Fictional unrelated demo cognitive dataset
│   ├── demoData.ts                  # Typed wrapper for static hosting & ?mode=demo
│   ├── main.ts                      # Studio HUD, cognitive tree & provenance drawer
│   ├── templates.ts                 # Atmosphere, lighting & palette presets
│   ├── types.ts                     # Shared cognitive tree TypeScript types
│   └── style.css                    # Adaptive light/dark frosted-glass UI
└── .github/workflows/               # CI check + GitHub Pages deployment
```

## Roadmap

- [ ] **Tauri Desktop Pet Mode**: Package the WebGL stage into a translucent always-on-top macOS/Windows desktop bonsai widget that glows gently when your Agents record a new memory.
- [ ] **Pruning & Weighting**: Right-click a leaf or twig to archive stale memories (`prune`) or reinforce core preferences (`fertilize`).
- [ ] **More Agent Adapters**: Cursor, Windsurf, and OpenCode global memory adapters.

## License

Released under the [MIT License](./LICENSE).
