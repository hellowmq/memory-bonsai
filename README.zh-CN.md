<div align="center">

# Memory Bonsai · 记忆盆栽

**将本地 AI Agent 的全局记忆，投射为一棵可 360° 旋转把玩的 3D 悬浮孤岛盆栽——每次浇水抽出新枝嫩叶，点击任意枝叶即可反向溯源“Agent 对你的了解”。**

[English](./README.md) | [简体中文](./README.zh-CN.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-3d7a5a.svg)](./LICENSE)
[![Three.js](https://img.shields.io/badge/Three.js-r175-000000.svg?logo=threedotjs)](https://threejs.org/)
[![Blender 4.5](https://img.shields.io/badge/Blender-4.5%20LTS-f5792a.svg?logo=blender)](https://www.blender.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178c6.svg?logo=typescript)](https://www.typescriptlang.org/)

<br />

<img src="./docs/media/preview-watering-provenance.gif" alt="Memory Bonsai 浇水生长与双向溯源演示" width="880" />

</div>

---

## 为什么做 Memory Bonsai？

日常使用多个 AI Agent 后，你的**审美偏好**、**在用工具与硬件**、**长期创作方向**以及**决策习惯**会分散沉淀在本机各处的隐藏配置文件与数据库里——扁平、不可见，还经常混着大量 AI 安全锁和定时任务日志。

**Memory Bonsai** 把这些看不见的全局记忆编译成一盆立体的数字盆景：

- **只投射“对你的了解”，过滤 AI 护栏噪点**：自动剔除 API Key 安全限制、沙箱绕行规则、`/plan` 自动任务日志和空模板字段，将记忆提炼为四大认知维度：**决策倾向**、**审美偏好**、**在用工具**、**创作与项目**。
- **双向反向溯源**：直接在 3D 模型上点击任意暴露根系、主干段、分叉叶簇或花蕾（或在左侧结构树点选），立即点亮从根部一路延伸至该叶片的完整血缘脉络，并在右侧同时展示**提炼后的个人理解**与**原始本地记忆依据**。
- **零项目目录扫描**：只读取 `~/` 下集中式的全局 Agent 状态文件（只读 SQLite + Markdown），毫秒级完成解析，绝不遍历你的工作区代码库。
- **独立分叉小枝与自然留白**：每组记忆叶簇都通过独立木质小枝伸展，生成阶段经过 3D 空间间距松弛校验，避免不同记忆的叶片互相穿插糊成一团。

---

## 一份 Blender 资产 × 三套定制 GLSL 着色器

3D 盆栽由 **Blender 4.5 LTS**（[`assets/memory-bonsai.blend`](./assets/memory-bonsai.blend)）构建并内嵌程序化分形 PBR 贴图导出为 [`public/models/memory-bonsai.glb`](./public/models/memory-bonsai.glb)，前端通过 `MeshPhysicalMaterial` + `onBeforeCompile` 实时切换三种截然不同的 GLSL 光学着色模型：

<div align="center">
  <img src="./docs/media/preview-shader-themes.gif" alt="侘寂陶盆、赛博琉璃、手作粘土三套 GLSL 着色器实时切换演示" width="880" />
</div>

<br />

| 侘寂陶盆（`zen-ceramic`） | 赛博琉璃（`cyber-jade`） | 手作粘土（`ghibli-clay`） |
| :---: | :---: | :---: |
| <img src="./docs/media/theme-zen-ceramic.png" alt="侘寂陶盆水墨釉彩风格" width="280" /> | <img src="./docs/media/theme-cyber-jade.png" alt="赛博琉璃灵脉菲涅尔风格" width="280" /> | <img src="./docs/media/theme-ghibli-clay.png" alt="手作粘土吉卜力三段赛璐璐风格" width="280" /> |
| **侘寂水墨 · 宣纸釉彩**：暗部微收敛为冷青墨色，树干/岩面边缘带淡墨轮廓，叶片次表面透光，全屏叠加细腻宣纸颗粒与粗陶釉面 `clearcoat`。 | **赛博琉璃 · 灵脉菲涅尔**：高对比暗夜基底 + 青碧色菲涅尔晶边，沿着树体纵向流动的灵脉光波会在浇水时大幅增强，配高反光黑曜石盆器。 | **手作粘土 · 三段赛璐璐**：抗锯齿三段式吉卜力色阶（偏冷青紫阴影 / 饱和中间调 / 暖奶油高光），叠加顶面日光受光边与温润哑光泥塑质感。 |

---

## 支持的全局记忆源与隐私机制

本地开发时，只读适配器 [`server/memoryLoader.mjs`](./server/memoryLoader.mjs) 仅读取以下集中式全局路径（若本机不存在这些目录，会自动切换为开源示例画像）：

| Agent / 工具 | 读取的本地全局路径 | 提取的认知维度 |
| :--- | :--- | :--- |
| **Claude Code** | `~/.claude/CLAUDE.md`、`~/.claude/projects/*/memory/MEMORY.md` | 工程偏好、决策习惯、常用工作流 |
| **Codex** | `~/.codex/memories/memory_summary.md`、`~/.codex/memories_v2/memory_summary.md` | 用户底色、决策倾向、创意与研究主题簇 |
| **Antigravity** | `~/.gemini/antigravity/conversation_summaries.db`（只读）与 `~/.gemini/config/skills/` | 活跃工作区主题与沉淀的技能花蕾 |
| **WorkBuddy** | `~/.workbuddy/MEMORY.md` | 跨项目工具备注与长期习惯 |

- **100% 本地只读与回环隔离**：所有解析均在本地完成，无需 LLM API Key；`npm run dev` 绑定 `127.0.0.1`、校验 `/api/memories` 同源回环来源，并在静态服务中间件中屏蔽任何 `*.local.json` 文件访问。
- **内置脱敏 Demo 模式（公开部署用 `dist/` · 本地隔离用 `npm run dev:demo`）**：**公开演示/托管**请使用 `npm run build` 构建的纯静态 `dist/`（不含任何本地读取接口）；**本地隔离预览/录屏**运行 `npm run dev:demo` 或访问 `?mode=demo`，均只使用 [`src/demoData.ts`](./src/demoData.ts) 的虚构画像。
- **Web 根目录外自定义覆盖**：如需手动编排树结构，请放在 `~/.memory-bonsai/bonsai.local.json`（位于 Vite 服务根目录之外，也可用环境变量 `BONSAI_LOCAL_FILE` 指定）；若文件残缺或损坏，界面会提示原因并自动回退扫描。

---

## 快速开始

### 方式一：通过 Agent Skill 自动套用脚手架（推荐）

本仓库本身既是**在线 Live Demo（`?mode=demo`）**，也是**本地 3D 盆栽脚手架**（[`server/memoryLoader.mjs`](./server/memoryLoader.mjs) 提供零 LLM 关键词兜底解析）。如果你想让盆栽真正读懂跨对话、跨工具的隐含语义并自动提炼成干净的认知节点，推荐安装仓库内置的专用 Skill [`skills/memory-bonsai/SKILL.md`](./skills/memory-bonsai/SKILL.md)：

```bash
# 挂载到通用 ~/.agents/skills（支持 Codex / Antigravity / 兼容工具）
mkdir -p ~/.agents/skills && ln -sfn "$(pwd)/skills/memory-bonsai" ~/.agents/skills/memory-bonsai
# 或按需复制到对应工具的 Skill 目录：
# cp -r skills/memory-bonsai ~/.claude/skills/memory-bonsai
# cp -r skills/memory-bonsai ~/.codex/skills/memory-bonsai
```

安装后直接对你的 Agent 说：
- **「帮我种一棵 Memory Bonsai」**：自动定位或拉取本脚手架、只读扫描本机全局记忆并剥离 AI 护栏与隐私、生成位于 Vite 目录之外的 `~/.memory-bonsai/bonsai.local.json`，按需写入 `public/bonsai.config.json` 风格并启动 `http://localhost:5173/`。
- **「给我的 Memory Bonsai 浇水」**：增量扫描最近新增的工具习惯、审美倾向与项目结晶，保持已有节点稳定并在 `stage: 4/5` 抽出新芽。

### 方式二：直接运行脚本脚手架

#### 环境要求
- **Node.js 22.13+**（`node:sqlite` 从 Node 22.13 起默认内置可用，无需编译原生 C++ 模块；已在 Node 22 与 Node 26 下验证）
- 可选：**Blender 4.5 LTS**（仅在需要二次雕刻或重新生成 `.blend` / `.glb` 模型时使用）

#### 本地启动

```bash
git clone https://github.com/hellowmq/memory-bonsai.git
cd memory-bonsai
npm install
npm run dev
```

- **连接本机真实全局记忆**：打开 `http://localhost:5173/`
- **服务端隔离 Demo 模式**（适合公开演示与截屏）：运行 `npm run dev:demo` 或访问 `http://localhost:5173/?mode=demo`

### 模板与风格配置（`public/bonsai.config.json`）

盆栽模板属于低频重型设定，主画布不堆砌实时切换按钮，保持桌面专注感。你可以通过三种方式设定偏好风格：
1. **默认配置文件**：修改 [`public/bonsai.config.json`](./public/bonsai.config.json) 中的 `"template"`（可选 `zen-ceramic`、`cyber-jade`、`ghibli-clay`）以及 `modelUrl`、`autoRotate`、`initialGrowthStage`。
2. **右上角深层配置菜单**：点击右上角 **`⚙ 配置`**，选定风格后点击 **「保存配置并刷新」**（持久化到 `localStorage` 并刷新生效）。
3. **URL 参数覆盖**：在网址后附加 `?theme=cyber-jade`（或 `zen-ceramic` / `ghibli-clay`）直接以指定风格打开。

### 构建静态产物 / 部署到 GitHub Pages

```bash
npm run typecheck
npm run build
```

构建生成的 `dist/` 使用相对路径（`base: './'`），在没有 `/api/memories` 的纯静态托管环境下会自动降级到 Demo 模式。仓库已内置 [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml)，推送到 `main` 后在 GitHub 仓库的 **Settings → Pages → GitHub Actions** 开启即可自动发布在线交互 Demo。

---

## 在 Blender 4.5 中二创 3D 盆栽

你可以直接用 Blender 4.5+ 打开 [`assets/memory-bonsai.blend`](./assets/memory-bonsai.blend)，把它改造成黑松、樱花、红枫或水晶盆栽，或通过 [`blender/generate_bonsai.py`](./blender/generate_bonsai.py) 脚本重新生成程序化造景。

只需保留以下**命名槽位规范（Named Slot Contract）**，Three.js 就能自动完成记忆绑定与浇水动画（叶簇与花蕾的物体原点 `Origin` 请留在枝干连接关节处）：

| 槽位命名规范 | 数量 | 映射内容 |
| :--- | :---: | :--- |
| `Root_01` .. `Root_04` | 4 | 核心底色与长期价值观 |
| `Trunk_01` .. `Trunk_04` | 4 | 决策倾向主干段 |
| `Branch_01` .. `Branch_04` | 4 | 四大主枝（审美 / 工具 / 创作 / 项目） |
| `Leaf_B1_01` .. `Leaf_B4_06` | 24 | 长在独立分叉小枝上的叶簇（每枝 6 组） |
| `Blossom_B1_01` .. `Blossom_B4_02` | 8 | 立于叶簇上方的技能花蕾（每枝 2 朵） |
| `Island_*`、`Pot_*` | 造景 | 浮岛悬岩、苔藓地被、陶盆、石灯笼、悬浮碎岩 |

修改保存 [`assets/memory-bonsai.blend`](./assets/memory-bonsai.blend) 后执行：

```bash
npm run export:model
# 或者从 Python 脚本完全重生成 .blend 与 .glb：
npm run build:model
```

---

## 仓库结构

```text
memory-bonsai/
├── assets/
│   └── memory-bonsai.blend          # 可直接用 Blender 4.5 打开二创的工程文件
├── blender/
│   ├── generate_bonsai.py           # 无头 Blender PBR 盆栽生成脚本
│   └── export_glb.py                # 手改 .blend 后的快速重导出脚本
├── docs/
│   └── media/                       # README 演示动图与三风格 GLSL 静帧截图
├── public/
│   ├── bonsai.config.json           # 默认模板、模型路径与初始生长阶段配置
│   └── models/
│       └── memory-bonsai.glb        # 内嵌分形 PBR 贴图的 glTF 模型
├── server/
│   └── memoryLoader.mjs             # 跨 Agent 本地全局记忆只读蒸馏器（零 LLM 兜底）
├── skills/
│   └── memory-bonsai/
│       └── SKILL.md                 # 语义提炼与浇水同步专用 Agent Skill
├── src/
│   ├── bonsai/
│   │   ├── BonsaiScene.ts           # GLB 加载、PMREM 环境光、拾取与浇水特效
│   │   └── shaders.ts               # 三风格定制 GLSL 着色器管线
│   ├── demoData.json                # 完全虚构的开源示例认知数据集
│   ├── demoData.ts                  # Demo 数据类型导出包装
│   ├── main.ts                      # 工作室 HUD、认知结构树与溯源抽屉
│   ├── templates.ts                 # 场景光影与色调预设
│   ├── types.ts                     # 认知树数据结构定义
│   └── style.css                    # 明暗自适应磨砂玻璃界面样式
└── .github/workflows/               # CI 构建校验 + GitHub Pages 自动部署
```

## 后续路线

- [ ] **Tauri 桌面透明挂件模式**：把网页版 3D 盆栽套壳为轻量级桌面透明桌宠，当本地 Agent 沉淀新记忆时叶片微光提醒浇水。
- [ ] **修剪与施肥交互**：右键点击叶片/小枝归档过时记忆（修剪），或强化核心偏好权重（施肥）。
- [ ] **更多 Agent 适配**：补充 Cursor、Windsurf、OpenCode 等工具的全局记忆解析器。

## 开源协议

本项目基于 [MIT License](./LICENSE) 开源。
