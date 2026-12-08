import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function cleanLine(raw) {
  return raw
    .replace(/^[-*]\s+/, '')
    .replace(/rollout_summaries\/\S+(?:\s*[—–-]+\s*)?/g, '')
    .replace(/thread_id=[a-f0-9-]+/gi, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncateLabel(text, maxLen = 28) {
  if (!text) return '未命名认知';
  const firstClause = text.split(/[。；;\n]/)[0].trim();
  const base = firstClause.length >= 6 ? firstClause : text;
  if (base.length <= maxLen) return base;
  return `${base.slice(0, maxLen - 1).trim()}…`;
}

// Strict guardrail / secret / cron filter so AI execution locks never clutter user's cognitive bonsai
const GUARDRAIL_PATTERNS = [
  /API\s*Key|明文密钥|敏感凭证|密码|password|client_id|api_key|chmod\s+600|secret|token\s+leak/i,
  /\bsk-[A-Za-z0-9_-]{16,}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\bBearer\s+[A-Za-z0-9._-]{20,}\b/i,
  /git\s*clone|known_hosts|sandbox-exec|SANDBOX EXECUTION REJECTED/i,
  /Pronouns:|_\(optional\)_|Bootstrapping a workspace/i,
  /^\/plan\s|Return summary OK|cron\s+job/i,
];

function toDisplayPath(filePath, home) {
  if (!filePath) return '';
  if (!home) return path.basename(filePath);
  const normalizedHome = home.replace(/[\\/]+$/, '');
  if (filePath === normalizedHome) return '~';
  if (filePath.startsWith(`${normalizedHome}/`) || filePath.startsWith(`${normalizedHome}\\`)) {
    return `~/${filePath.slice(normalizedHome.length + 1).replaceAll('\\', '/')}`;
  }
  return path.basename(filePath);
}

function isGuardrailOrNoise(text) {
  if (!text || text.length < 8) return true;
  return GUARDRAIL_PATTERNS.some((re) => re.test(text));
}

function classifyDimension(text) {
  const s = text.toLowerCase();
  if (/(shader|审美|美学|折纸|戏剧|风格|排版|视觉|动效|可玩|playab|ui|ux|design|interaction|caustic|cel|ink)/i.test(s)) {
    return 'aesthetic';
  }
  if (/(tool|macos|linux|windows|blender|three\.js|vite|tauri|mcp|cli|sdk|agent|claude|codex|antigravity|workbuddy|hardware|display|controller|数据库|插件|硬件|软件栈)/i.test(s)) {
    return 'stack';
  }
  if (/(project|repo|prototype|video|blog|draft|story|atlas|book|experiment|作品|项目|原型|实验|视频|文章|草稿|创作)/i.test(s)) {
    return 'creation';
  }
  return 'decision';
}

function parseMarkdownSignals(filePath, sourceId, outList, counters, home) {
  if (!fs.existsSync(filePath)) return false;
  const displayFile = toDisplayPath(filePath, home);
  const lines = fs.readFileSync(filePath, 'utf8').split('\n');
  let currentHeading = '';
  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed || trimmed === 'v1') continue;
    if (trimmed.startsWith('#')) {
      currentHeading = cleanLine(trimmed.replace(/^#+\s*/, ''));
      continue;
    }
    counters.rawCount += 1;
    const cleaned = cleanLine(trimmed);
    if (isGuardrailOrNoise(cleaned)) {
      counters.filteredOut += 1;
      continue;
    }
    outList.push({
      text: cleaned,
      section: currentHeading || '全局记忆',
      source: sourceId,
      file: displayFile,
    });
  }
  return true;
}

async function loadRawSignals(home) {
  const counters = { filteredOut: 0, rawCount: 0 };
  const items = [];
  const installedSkills = new Map();
  const sources = {
    claude: { available: false, count: 0 },
    codex: { available: false, count: 0 },
    antigravity: { available: false, count: 0 },
    workbuddy: { available: false, count: 0 },
  };

  // 1. Claude Code (~/.claude/CLAUDE.md & ~/.claude/projects/*/memory/MEMORY.md)
  const claudeMd = path.join(home, '.claude', 'CLAUDE.md');
  if (parseMarkdownSignals(claudeMd, 'claude', items, counters, home)) {
    sources.claude.available = true;
  }
  const claudeProjectsDir = path.join(home, '.claude', 'projects');
  if (fs.existsSync(claudeProjectsDir)) {
    const projDirs = fs
      .readdirSync(claudeProjectsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .slice(0, 6);
    for (const d of projDirs) {
      const memFile = path.join(claudeProjectsDir, d.name, 'memory', 'MEMORY.md');
      if (parseMarkdownSignals(memFile, 'claude', items, counters, home)) {
        sources.claude.available = true;
      }
    }
  }

  // 2. Codex (~/.codex/memories/memory_summary.md & memories_v2/memory_summary.md)
  for (const rel of [
    ['.codex', 'memories', 'memory_summary.md'],
    ['.codex', 'memories_v2', 'memory_summary.md'],
  ]) {
    if (parseMarkdownSignals(path.join(home, ...rel), 'codex', items, counters, home)) {
      sources.codex.available = true;
    }
  }

  // 3. WorkBuddy (~/.workbuddy/MEMORY.md)
  if (parseMarkdownSignals(path.join(home, '.workbuddy', 'MEMORY.md'), 'workbuddy', items, counters, home)) {
    sources.workbuddy.available = true;
  }

  // 4. Antigravity SQLite + global skills (node:sqlite requires Node 22.13+)
  const agyDbPath = path.join(home, '.gemini', 'antigravity', 'conversation_summaries.db');
  if (fs.existsSync(agyDbPath)) {
    let DatabaseSyncCtor = null;
    try {
      ({ DatabaseSync: DatabaseSyncCtor } = await import('node:sqlite'));
    } catch {
      console.warn('[memoryLoader] node:sqlite unavailable (requires Node 22.13+); skipping Antigravity SQLite history.');
    }
    let db;
    if (DatabaseSyncCtor) try {
      db = new DatabaseSyncCtor(agyDbPath, { readOnly: true });
      sources.antigravity.available = true;

      const noisyRow = db
        .prepare(
          `SELECT COUNT(*) AS c FROM conversation_summaries
           WHERE title = '' OR title LIKE '/%' OR preview LIKE '/plan%'
              OR workspace_uris LIKE '%/tmp%'`
        )
        .get();
      counters.filteredOut += Number(noisyRow?.c ?? 0);

      const cleanRows = db
        .prepare(
          `SELECT DISTINCT title, workspace_uris, last_modified_time
           FROM conversation_summaries
           WHERE title != ''
             AND title NOT LIKE '/%'
             AND preview NOT LIKE '/plan%'
             AND workspace_uris NOT LIKE '%/tmp%'
           ORDER BY last_modified_time DESC
           LIMIT 36`
        )
        .all();

      for (const r of cleanRows) {
        const t = cleanLine(r.title || '');
        if (!t || isGuardrailOrNoise(t)) {
          counters.filteredOut += 1;
          continue;
        }
        let wsLabel = '近期探索';
        try {
          const parsed = JSON.parse(r.workspace_uris || '[]');
          const first = Array.isArray(parsed) ? parsed[0] : r.workspace_uris;
          if (first) wsLabel = path.basename(decodeURIComponent(String(first).replace(/^file:\/\//, '')));
        } catch {
          // ignore uri parse failures
        }
        items.push({
          text: `${t}（工作区：${wsLabel}）`,
          section: wsLabel,
          source: 'antigravity',
          file: toDisplayPath(agyDbPath, home),
        });
      }
    } catch (err) {
      console.warn('[memoryLoader] antigravity db warning:', err?.message ?? err);
    } finally {
      try {
        db?.close();
      } catch {
        // ignore close error
      }
    }
  }

  for (const skillsRoot of [
    path.join(home, '.gemini', 'config', 'skills'),
    path.join(home, '.agents', 'skills'),
  ]) {
    if (!fs.existsSync(skillsRoot)) continue;
    sources.antigravity.available = true;
    const dirs = fs
      .readdirSync(skillsRoot, { withFileTypes: true })
      .filter((d) => (d.isDirectory() || d.isSymbolicLink()) && !d.name.startsWith('.'));
    for (const d of dirs) {
      const skillMd = path.join(skillsRoot, d.name, 'SKILL.md');
      if (!fs.existsSync(skillMd)) continue;
      const raw = fs.readFileSync(skillMd, 'utf8');
      const m = raw.match(/^---\s*\n([\s\S]*?)\n---/);
      let desc = '';
      if (m) {
        const lines = m[1].split('\n');
        for (let i = 0; i < lines.length; i += 1) {
          const dm = lines[i].match(/^description:\s*(.*)$/);
          if (!dm) continue;
          const inline = dm[1].trim();
          if (['>-', '>', '|', '|-'].includes(inline)) {
            const parts = [];
            for (let j = i + 1; j < lines.length; j += 1) {
              if (/^\s+\S/.test(lines[j])) parts.push(lines[j].trim());
              else break;
            }
            desc = parts.join(' ');
          } else {
            desc = inline.replace(/^['"]|['"]$/g, '');
          }
        }
      }
      if (!installedSkills.has(d.name)) {
        installedSkills.set(d.name, { name: d.name, path: toDisplayPath(skillMd, home), description: desc });
      }
    }
  }

  // Deduplicate items by normalized lowercase fingerprint
  const seen = new Set();
  const deduped = [];
  for (const item of items) {
    const fp = item.text.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]/g, '').slice(0, 48);
    if (!fp || seen.has(fp)) {
      counters.filteredOut += 1;
      continue;
    }
    seen.add(fp);
    deduped.push(item);
    if (sources[item.source]) sources[item.source].count += 1;
  }
  sources.antigravity.count += installedSkills.size;

  return { items: deduped, installedSkills, sources, filteredOutCount: counters.filteredOut };
}

function makeStableNodeId(item, usedIds) {
  const normalized = `${item.source || ''}|${item.section || ''}|${(item.text || '').trim().toLowerCase()}`;
  const base = `mem-${hashString(normalized).toString(36)}`;
  if (!usedIds.has(base)) {
    usedIds.add(base);
    return base;
  }
  let suffix = 2;
  while (usedIds.has(`${base}-${suffix}`)) suffix += 1;
  const id = `${base}-${suffix}`;
  usedIds.add(id);
  return id;
}

function buildGenericCognitiveTree(signals) {
  const { items, installedSkills } = signals;
  const usedIds = new Set();

  const profilePool = items.filter((i) =>
    /user profile|用户画像|builds|preferences|原则|偏好/i.test(`${i.section} ${i.text}`)
  );
  const rootCandidates = (profilePool.length >= 3 ? profilePool : items).slice(0, 3);
  const roots = rootCandidates.map((item, idx) => ({
    id: makeStableNodeId(item, usedIds),
    title: truncateLabel(item.text, 24),
    content: item.text,
    evidence: item.text,
    role: 'root',
    dimension: 'decision',
    source: item.source,
    sourceFile: item.file,
    section: item.section || '核心底色',
    parentId: null,
    weight: 0.95 - idx * 0.02,
    stage: 1,
    tags: ['核心底色'],
  }));

  const usedTexts = new Set(rootCandidates.map((r) => r.text));
  const remaining = items.filter((i) => !usedTexts.has(i.text));

  const decisionPool = remaining.filter((i) => classifyDimension(i.text) === 'decision');
  const trunkCandidates = (decisionPool.length >= 4 ? decisionPool : remaining).slice(0, 4);
  const trunk = trunkCandidates.map((item, idx) => {
    usedTexts.add(item.text);
    return {
      id: makeStableNodeId(item, usedIds),
      title: truncateLabel(item.text, 24),
      content: item.text,
      evidence: item.text,
      role: 'trunk',
      dimension: 'decision',
      source: item.source,
      sourceFile: item.file,
      section: item.section || '决策倾向',
      parentId: roots[idx % Math.max(1, roots.length)]?.id ?? null,
      weight: 0.9 - idx * 0.02,
      stage: idx === 0 ? 1 : idx < 3 ? 2 : 3,
      tags: ['决策倾向'],
    };
  });

  const leafPool = remaining.filter((i) => !usedTexts.has(i.text));
  const branchConfigs = [
    {
      id: 'branch-aesthetic',
      title: '审美与体验偏好',
      content: '从跨会话记忆中提炼出的视觉质感、动效节奏与交互审美偏好。',
      dimension: 'aesthetic',
      stage: 2,
    },
    {
      id: 'branch-stack',
      title: '正在使用的工具与技术栈',
      content: '当前高频协同的本地 Agent、运行环境、工作流与软硬件组合。',
      dimension: 'stack',
      stage: 2,
    },
    {
      id: 'branch-creation',
      title: '创意与内容表达',
      content: '长期沉淀的实验作品、文档写作与交互视觉探索方向。',
      dimension: 'creation',
      stage: 2,
    },
    {
      id: 'branch-projects',
      title: '活跃项目与产品方向',
      content: '近期反复迭代的工作区项目与原型探索重点。',
      dimension: 'creation',
      stage: 3,
    },
  ];

  const buckets = {
    aesthetic: leafPool.filter((i) => classifyDimension(i.text) === 'aesthetic'),
    stack: leafPool.filter((i) => classifyDimension(i.text) === 'stack'),
    creation: leafPool.filter((i) => classifyDimension(i.text) === 'creation'),
    decision: leafPool.filter((i) => classifyDimension(i.text) === 'decision'),
  };

  // Balance buckets so each of the 4 branches gets crisp non-overlapping leaves (up to 5 each)
  const usedInLeaves = new Set();
  const takeFor = (primaryList, count) => {
    const picked = [];
    for (const item of [...primaryList, ...leafPool]) {
      if (picked.length >= count) break;
      if (usedInLeaves.has(item.text)) continue;
      usedInLeaves.add(item.text);
      picked.push(item);
    }
    return picked;
  };

  const branches = [];
  branchConfigs.forEach((cfg, bIdx) => {
    const primary =
      cfg.id === 'branch-aesthetic'
        ? buckets.aesthetic
        : cfg.id === 'branch-stack'
          ? buckets.stack
          : cfg.id === 'branch-creation'
            ? buckets.creation
            : [...buckets.creation.slice(4), ...buckets.decision];

    const picked = takeFor(primary, 5);
    if (picked.length === 0) return;

    const leaves = picked.map((item, lIdx) => ({
      id: makeStableNodeId(item, usedIds),
      title: truncateLabel(item.text, 26),
      content: item.text,
      evidence: item.text,
      role: 'leaf',
      dimension: cfg.dimension,
      source: item.source,
      sourceFile: item.file,
      section: item.section || cfg.title,
      parentId: cfg.id,
      weight: 0.88 - lIdx * 0.03,
      stage: lIdx < 2 ? cfg.stage : lIdx === 2 ? Math.min(4, cfg.stage + 1) : 4,
      tags: [cfg.title],
    }));

    branches.push({
      id: cfg.id,
      title: cfg.title,
      content: cfg.content,
      evidence: picked.slice(0, 2).map((p) => p.text).join('\n· '),
      role: 'branch',
      dimension: cfg.dimension,
      source: picked[0].source,
      sourceFile: picked[0].file,
      section: cfg.title,
      parentId: trunk[bIdx % Math.max(1, trunk.length)]?.id ?? roots[0]?.id ?? null,
      weight: 0.9,
      stage: cfg.stage,
      tags: [cfg.title],
      leaves,
      blossoms: [],
    });
  });

  // Attach up to 5 skill blossoms from actually installed local skills
  const skillEntries = [...installedSkills.values()]
    .filter(
      (s) =>
        s.name &&
        !GUARDRAIL_PATTERNS.some((re) => re.test(s.name)) &&
        (!s.description || !isGuardrailOrNoise(s.description))
    )
    .sort((a, b) => Number(Boolean(b.description)) - Number(Boolean(a.description)))
    .slice(0, 5);
  skillEntries.forEach((sk, idx) => {
    const targetBranch = branches[idx % Math.max(1, branches.length)];
    if (!targetBranch) return;
    const baseSkillId = `blossom-skill-${sk.name}`;
    let skillId = baseSkillId;
    let skillSuffix = 2;
    while (usedIds.has(skillId)) {
      skillId = `${baseSkillId}-${skillSuffix}`;
      skillSuffix += 1;
    }
    usedIds.add(skillId);
    targetBranch.blossoms.push({
      id: skillId,
      title: truncateLabel(sk.name, 26),
      content: sk.description || `已安装能力模块：${sk.name}`,
      evidence: `Skill (${sk.name}): ${sk.description || sk.path}`,
      role: 'blossom',
      dimension: targetBranch.dimension,
      source: 'antigravity',
      sourceFile: sk.path,
      section: '能力结晶',
      parentId: targetBranch.id,
      weight: 0.9,
      stage: 5,
      tags: ['Skill'],
    });
  });

  return { roots, trunk, branches };
}

const VALID_ROLES = new Set(['root', 'trunk', 'branch', 'leaf', 'blossom']);
const VALID_DIMENSIONS = new Set(['decision', 'aesthetic', 'stack', 'creation']);
const VALID_SOURCES = new Set(['claude', 'antigravity', 'codex', 'workbuddy']);

function isValidMemoryNode(node, expectedRole) {
  if (!node || typeof node !== 'object') return false;
  if (typeof node.id !== 'string' || !node.id) return false;
  if (typeof node.title !== 'string' || !node.title) return false;
  if (typeof node.content !== 'string') return false;
  if (typeof node.evidence !== 'string') return false;
  if (!VALID_ROLES.has(node.role)) return false;
  if (expectedRole && node.role !== expectedRole) return false;
  if (!VALID_DIMENSIONS.has(node.dimension)) return false;
  if (!VALID_SOURCES.has(node.source)) return false;
  if (typeof node.stage !== 'number' || !Number.isFinite(node.stage)) return false;
  if (!Array.isArray(node.tags)) return false;
  return true;
}

function isValidBonsaiTreeData(data) {
  if (!data || typeof data !== 'object') return false;
  if (!data.meta || typeof data.meta !== 'object' || !Array.isArray(data.meta.sources)) return false;
  if (!Array.isArray(data.roots) || !Array.isArray(data.trunk) || !Array.isArray(data.branches)) return false;
  if (data.roots.length === 0 && data.branches.length === 0) return false;
  if (!data.roots.every((r) => isValidMemoryNode(r, 'root'))) return false;
  if (!data.trunk.every((t) => isValidMemoryNode(t, 'trunk'))) return false;
  for (const b of data.branches) {
    if (!isValidMemoryNode(b, 'branch')) return false;
    if (!Array.isArray(b.leaves) || !Array.isArray(b.blossoms)) return false;
    if (!b.leaves.every((l) => isValidMemoryNode(l, 'leaf'))) return false;
    if (!b.blossoms.every((fl) => isValidMemoryNode(fl, 'blossom'))) return false;
  }
  return true;
}

function getDemoPayload() {
  const demoPath = fileURLToPath(new URL('../src/demoData.json', import.meta.url));
  const parsed = JSON.parse(fs.readFileSync(demoPath, 'utf8'));
  parsed.meta.generatedAt = new Date().toISOString();
  return parsed;
}

export async function loadGlobalMemories(options = {}) {
  const startedAt = performance.now();
  if (options.mode === 'demo') {
    return getDemoPayload();
  }

  const home = options.homeDir || os.homedir();
  const warnings = [];
  const withWarnings = (payload) => {
    if (warnings.length > 0) {
      payload.meta.warnings = [...warnings];
    }
    return payload;
  };

  // Optional user-curated local override outside the served Vite web root
  const localOverridePath = options.localFile
    ? path.resolve(options.localFile)
    : process.env.BONSAI_LOCAL_FILE
      ? path.resolve(process.env.BONSAI_LOCAL_FILE)
      : path.join(home, '.memory-bonsai', 'bonsai.local.json');
  if (fs.existsSync(localOverridePath)) {
    const displayPath = toDisplayPath(localOverridePath, home);
    try {
      const parsed = JSON.parse(fs.readFileSync(localOverridePath, 'utf8'));
      if (isValidBonsaiTreeData(parsed)) {
        return parsed;
      }
      const msg = `已忽略结构不完整的覆盖文件（${displayPath}），已回退到本地记忆扫描。`;
      console.warn(`[memory-bonsai] ${msg}`);
      warnings.push(msg);
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      const msg = `已忽略损坏的覆盖文件（${displayPath}：JSON 解析失败），已回退到本地记忆扫描。`;
      console.warn(`[memory-bonsai] ${msg} (${reason})`);
      warnings.push(msg);
    }
  }

  const signals = await loadRawSignals(home);
  if (signals.items.length === 0) {
    return withWarnings(getDemoPayload());
  }

  const { roots, trunk, branches } = buildGenericCognitiveTree(signals);
  if (roots.length === 0 && branches.length === 0) {
    return withWarnings(getDemoPayload());
  }

  const totalNodes =
    roots.length +
    trunk.length +
    branches.reduce((sum, b) => sum + 1 + b.leaves.length + b.blossoms.length, 0);

  const seed = hashString(
    [...roots.map((n) => n.id), ...trunk.map((n) => n.id), ...branches.map((b) => b.id)].join('|')
  );
  const scanMs = Math.max(1, Math.round(performance.now() - startedAt));

  return withWarnings({
    meta: {
      seed,
      scanMs,
      generatedAt: new Date().toISOString(),
      totalNodes,
      filteredOutCount: signals.filteredOutCount,
      isDemo: false,
      sources: [
        { id: 'claude', label: 'Claude Code 全局记忆', path: '~/.claude', ...signals.sources.claude },
        { id: 'codex', label: 'Codex 全局记忆', path: '~/.codex', ...signals.sources.codex },
        { id: 'antigravity', label: 'Antigravity 全局库', path: '~/.gemini', ...signals.sources.antigravity },
        { id: 'workbuddy', label: 'WorkBuddy 长期记忆', path: '~/.workbuddy', ...signals.sources.workbuddy },
      ],
    },
    roots,
    trunk,
    branches,
  });
}
