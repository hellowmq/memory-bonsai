# Contributing to Memory Bonsai

Thank you for your interest in contributing to **Memory Bonsai**!

## Privacy First (Important for Screenshots & PRs)

Memory Bonsai reads your real local Agent global directories (`~/.claude`, `~/.codex`, `~/.gemini`, `~/.workbuddy`) when running locally.
- **Always use Demo Mode** (`http://localhost:5173/?mode=demo`) before taking screenshots, recording GIFs, or reporting UI issues so your private memories, local usernames, and project paths never appear in public media.
- Never commit `bonsai.local.json` or raw personal memory dumps.

## Local Development

```bash
npm install
npm run dev
# Visit http://localhost:5173/ (live local memory mode)
# Visit http://localhost:5173/?mode=demo (sanitized public demo mode)
```

Before opening a PR, verify:

```bash
npm run typecheck
npm run build
```

## Customizing the Blender Asset (`assets/memory-bonsai.blend`)

You can sculpt or replace the 3D diorama in Blender 4.5+ and re-export `public/models/memory-bonsai.glb` via:

```bash
npm run export:model
```

Keep the named slot contract intact so Three.js binds cognitive nodes cleanly:
- `Root_01` .. `Root_04`
- `Trunk_01` .. `Trunk_04`
- `Branch_01` .. `Branch_04`
- `Leaf_B1_01` .. `Leaf_B4_06` (24 foliage tufts; keep each object's origin pivot at its branch attachment joint)
- `Blossom_B1_01` .. `Blossom_B4_02` (8 blossoms)
- Scenic objects: `Island_Rock`, `Island_Moss`, `Island_Lantern`, `Island_Lantern_Core`, `Island_Satellite_01..05`, `Pot_Body`, `Pot_Soil`, `Pot_Moss_01..04`

## Adding a New GLSL Shader Style

1. Add a template definition in `src/templates.ts`.
2. Extend `uStyleMode` branching in `src/bonsai/shaders.ts` and wire physical clearcoat/sheen properties in `src/bonsai/BonsaiScene.ts`.
3. Add the style option card inside `#settings-popover` in `index.html` and register it in `public/bonsai.config.json` docs.
