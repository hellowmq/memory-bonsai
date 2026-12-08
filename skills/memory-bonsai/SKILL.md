---
name: memory-bonsai
description: >-
  Distill a user's local global AI Agent memories (Claude Code, Codex, Antigravity,
  WorkBuddy) into an interactive 3D Memory Bonsai (`~/.memory-bonsai/bonsai.local.json`), configure
  the preferred GLSL shader template (`public/bonsai.config.json`), and launch or
  incrementally "water" the local Memory Bonsai 3D studio. Use when the user asks to
  plant, generate, visualize, update, or water their Memory Bonsai, or turn their AI
  memories into a 3D bonsai tree.
---

# Memory Bonsai · Agent Skill

Turn the [`memory-bonsai`](https://github.com/hellowmq/memory-bonsai) scaffold into **your user's personal living 3D cognitive bonsai** using semantic distillation instead of brittle keyword heuristics.

## Architecture Mental Model

- **Repository (`memory-bonsai`) = 3D Visualization Scaffold + Static Live Demo**:
  - Holds the Blender 4.5 asset (`public/models/memory-bonsai.glb`), Three.js `onBeforeCompile` GLSL shaders (`zen-ceramic`, `cyber-jade`, `ghibli-clay`), `?mode=demo` static preview, and a zero-LLM keyword fallback in `server/memoryLoader.mjs`.
- **This Skill = Semantic Cognitive Distiller**:
  - When `~/.memory-bonsai/bonsai.local.json` (stored **outside** the Vite project web root so it is never exposed statically) exists, `server/memoryLoader.mjs` automatically serves it with zero code edits.
  - Because an LLM Agent reads nuance far better than regex rules, this Skill lets you strip out noisy AI execution guardrails, distill *who the user actually is*, and pack those insights cleanly into the exact 3D Blender slot budget.

---

## Workflow 1: Plant (First-Time Setup)

Use when the user asks to *plant / create / generate / set up* their Memory Bonsai for the first time.

### Step 1: Locate or Clone the Scaffold
1. Check if the current working directory (or a nearby workspace like `~/memory-bonsai`, `~/Projects/memory-bonsai`, etc.) is already a `memory-bonsai` checkout (`package.json` with `"name": "memory-bonsai"`).
2. If not found, clone into a directory confirmed or appropriate for user projects:
   ```bash
   git clone https://github.com/hellowmq/memory-bonsai.git
   cd memory-bonsai
   npm install
   ```

### Step 2: Read Global Agent Memory Stores (Read-Only)
Inspect **only** centralized global memory locations under `~/` (read-only; skip missing paths silently; **do NOT crawl project source repositories** unless the user explicitly points to a specific personal note file):

| Agent / Tool | Global Paths to Inspect |
| :--- | :--- |
| **Claude Code** | `~/.claude/CLAUDE.md`, `~/.claude/projects/*/memory/MEMORY.md` |
| **Codex** | `~/.codex/memories/memory_summary.md`, `~/.codex/memories_v2/memory_summary.md` |
| **Antigravity** | `~/.gemini/antigravity/conversation_summaries.db` (SQLite read-only, e.g. `node:sqlite` `{ readOnly: true }`), `~/.gemini/config/skills/`, `~/.agents/skills/` |
| **WorkBuddy** | `~/.workbuddy/MEMORY.md` |

### Step 3: Distill & Sanitize (Hard Privacy + Anti-Guardrail Rules)

**MUST EXCLUDE (never include in `~/.memory-bonsai/bonsai.local.json`):**
- Secrets, API keys, tokens, passwords, private IP addresses, SSH config, emails, phone numbers, or other PII.
- AI assistant execution guardrails & safety locks (e.g., `"Never bypass permissions"`, `"Do not run rm -rf"`, sandbox rules, tool-usage instructions, release checklists).
- Cron/automation boilerplate, transient debug logs, or empty template headings (`_(optional)_`).

**MUST DISTILL (focus strictly on *who the user is*):**
- **Roots (`roots`, 3–4 nodes)**: Long-term identity, work rhythm, core values.
- **Trunk (`trunk`, 4 nodes)**: Recurring engineering, product, or life decision tendencies.
- **4 Cognitive Branches (`branches`)**:
  1. `branch-aesthetic` (`dimension: "aesthetic"`): Visual taste, typography, audio/tactile feel, UI craft.
  2. `branch-stack` (`dimension: "stack"`): Daily editors, languages, hardware, trusted tools.
  3. `branch-creation` (`dimension: "creation"`): Creative experiments, writing, research themes, hobbies.
  4. `branch-projects` (`dimension: "creation"`): Flagship long-term builds and active initiatives.
- **Leaves (`leaves`, 3–6 per branch)**: Concrete, punchy personal preferences or memories (`stage` staggered across `2`, `3`, `4` so watering reveals new growth!).
- **Blossoms (`blossoms`, 1–2 per branch)**: Crystallized skills, workflows, or signature capabilities (`stage: 5`).

**Sanitization Rules:**
- Always rewrite `sourceFile` paths using `~/` (never `/Users/<username>/...` or `/home/<username>/...`).
- Always store the curated file at `~/.memory-bonsai/bonsai.local.json` (outside the Vite web root — never place private data inside `public/` or the repo root).

### Step 4: Write `~/.memory-bonsai/bonsai.local.json` & Optional Template Config
1. Ensure `~/.memory-bonsai` exists (`mkdir -p ~/.memory-bonsai`) and write the distilled JSON to `~/.memory-bonsai/bonsai.local.json` matching the exact schema below.
2. Optionally, if the user specifies a preferred shader aesthetic (or wants a recommendation), update `<repo-root>/public/bonsai.config.json`:
   ```json
   {
     "template": "zen-ceramic",
     "modelUrl": "./models/memory-bonsai.glb",
     "autoRotate": true,
     "initialGrowthStage": 3
   }
   ```
   Valid `template` values: `"zen-ceramic"` (侘寂陶盆), `"cyber-jade"` (赛博琉璃), `"ghibli-clay"` (手作粘土).

### Step 5: Validate & Launch
1. Run the Pre-Launch Validation Checklist below.
2. Start the Vite studio (`npm run dev` in `<repo-root>`) and share `http://localhost:5173/` with the user (remind them `http://localhost:5173/?mode=demo` remains available anytime for safe screen-sharing).

---

## Workflow 2: Water (Incremental Cognitive Sync)

Use when the user says *"water my Memory Bonsai / 给记忆盆栽浇水 / 同步最新记忆"*.

1. Read existing `~/.memory-bonsai/bonsai.local.json`.
2. Re-scan global memory stores (`~/.claude`, `~/.codex`, `~/.gemini`, `~/.workbuddy`) for **newly appeared** preferences, decisions, tools, skills, or projects not yet represented in `~/.memory-bonsai/bonsai.local.json`.
3. **Preserve stability**: Keep existing `id`s and `parentId` links for unchanged nodes; update `evidence` / `content` only when a memory genuinely evolved.
4. **Sprout new growth**: Add new discoveries (staying within the `<= 6` leaves and `<= 2` blossoms budget per branch; prune or consolidate oldest low-weight leaf if full) with `stage: 4` (leaves) or `stage: 5` (blossoms) and update `meta.totalNodes` and `meta.generatedAt`.
5. Validate `~/.memory-bonsai/bonsai.local.json` and report the exact new nodes added so the user can click **`💧 浇水同步`** in the browser to watch them unfurl.

---

## Strict `BonsaiTreeData` Schema & Blender Slot Budget

The Blender asset (`public/models/memory-bonsai.glb`) exposes fixed named slots (`Root_01..04`, `Trunk_01..04`, `Branch_01..04`, `Leaf_B1..4_01..06`, `Blossom_B1..4_01..02`). Adhering to these exact IDs, enums, and counts ensures every node binds cleanly in 3D:

- **Enums**:
  - `role`: `"root" | "trunk" | "branch" | "leaf" | "blossom"`
  - `dimension`: `"decision" | "aesthetic" | "stack" | "creation"`
  - `source`: `"claude" | "antigravity" | "codex" | "workbuddy"`
- **Title length**: Keep `title` concise (**6–16 Chinese chars** or **2–5 English words**) so the cognitive tree remains scannable.
- **Stage progression** (controls watering reveal from `initialGrowthStage: 3` up to `5`):
  - `roots`: `stage: 1`
  - `trunk`: `stage: 1..3`
  - `branches`: `stage: 2`
  - `leaves`: stagger across `2`, `3`, `4` (at least 4–6 leaves at `stage: 4` so watering from stage 3→4 visibly sprouts new foliage)
  - `blossoms`: `stage: 5`

```json
{
  "meta": {
    "seed": 20261208,
    "scanMs": 12,
    "generatedAt": "2026-12-08T00:00:00.000Z",
    "totalNodes": 33,
    "filteredOutCount": 80,
    "isDemo": false,
    "sources": [
      {
        "id": "claude",
        "label": "Claude Code 全局记忆",
        "path": "~/.claude/CLAUDE.md",
        "available": true,
        "count": 10
      }
    ]
  },
  "roots": [
    {
      "id": "root-1",
      "title": "6-16 char core trait",
      "content": "1-2 sentence distilled understanding of this foundational trait.",
      "evidence": "Short sanitized excerpt paraphrasing or quoting the local memory signal.",
      "role": "root",
      "dimension": "decision",
      "source": "claude",
      "sourceFile": "~/.claude/CLAUDE.md",
      "section": "核心底色",
      "parentId": null,
      "weight": 0.96,
      "stage": 1,
      "tags": ["价值观"]
    }
  ],
  "trunk": [
    {
      "id": "trunk-1",
      "title": "Decision habit title",
      "content": "Distilled decision pattern.",
      "evidence": "Sanitized supporting evidence.",
      "role": "trunk",
      "dimension": "decision",
      "source": "codex",
      "sourceFile": "~/.codex/memories/memory_summary.md",
      "section": "决策倾向",
      "parentId": "root-1",
      "weight": 0.92,
      "stage": 1,
      "tags": ["决策"]
    }
  ],
  "branches": [
    {
      "id": "branch-aesthetic",
      "title": "审美与体验偏好",
      "content": "Summary of visual, tactile, and UX sensibilities.",
      "evidence": "Combined aesthetic evidence.",
      "role": "branch",
      "dimension": "aesthetic",
      "source": "codex",
      "sourceFile": "~/.codex/memories_v2/memory_summary.md",
      "section": "审美偏好",
      "parentId": "trunk-1",
      "weight": 0.92,
      "stage": 2,
      "tags": ["审美"],
      "leaves": [
        {
          "id": "leaf-aes-1",
          "title": "Concrete aesthetic leaf",
          "content": "Distilled preference description.",
          "evidence": "Sanitized memory excerpt.",
          "role": "leaf",
          "dimension": "aesthetic",
          "source": "codex",
          "sourceFile": "~/.codex/memories_v2/memory_summary.md",
          "section": "审美与体验偏好",
          "parentId": "branch-aesthetic",
          "weight": 0.9,
          "stage": 2,
          "tags": ["视觉"]
        }
      ],
      "blossoms": [
        {
          "id": "blossom-aes-1",
          "title": "Crystallized skill",
          "content": "Capability or skill built on this bough.",
          "evidence": "Sanitized skill/memory source.",
          "role": "blossom",
          "dimension": "aesthetic",
          "source": "antigravity",
          "sourceFile": "~/.gemini/config/skills/",
          "section": "能力花蕾",
          "parentId": "branch-aesthetic",
          "weight": 0.94,
          "stage": 5,
          "tags": ["Skill"]
        }
      ]
    }
  ]
}
```

Ensure all four branch objects (`branch-aesthetic`, `branch-stack`, `branch-creation`, `branch-projects`) are present in `branches`.

---

## Pre-Launch Validation Checklist

Run this quick Node verification before starting or announcing the studio:

```bash
node -e '
const fs = require("fs");
const os = require("os");
const path = require("path");
const p = path.join(os.homedir(), ".memory-bonsai", "bonsai.local.json");
const d = JSON.parse(fs.readFileSync(p, "utf8"));
const okRoots = d.roots.length >= 1 && d.roots.length <= 4;
const okTrunk = d.trunk.length >= 1 && d.trunk.length <= 4;
const okBranches = d.branches.length === 4 &&
  d.branches.every(b => b.leaves.length <= 6 && b.blossoms.length <= 2);
const total = d.roots.length + d.trunk.length +
  d.branches.reduce((s, b) => s + 1 + b.leaves.length + b.blossoms.length, 0);
console.log({ okRoots, okTrunk, okBranches, total, metaTotal: d.meta.totalNodes });
if (!okRoots || !okTrunk || !okBranches) process.exit(1);
' && git status -s
```

Confirm:
1. `okRoots`, `okTrunk`, and `okBranches` are all `true`.
2. Zero secrets, personal credentials, or AI execution guardrails appear inside `~/.memory-bonsai/bonsai.local.json`.
3. `git status -s` shows no untracked personal data inside the repository directory.
