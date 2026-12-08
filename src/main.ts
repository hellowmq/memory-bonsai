import './style.css';
import { BonsaiScene } from './bonsai/BonsaiScene';
import { DEMO_BONSAI_DATA } from './demoData';
import { VISUAL_TEMPLATES } from './templates';
import type {
  BonsaiAppConfig,
  BonsaiRole,
  BonsaiTreeData,
  CognitiveDimension,
  HoverPayload,
  MemoryNode,
  MemorySourceId,
  VisualTemplateId,
} from './types';

const TEMPLATE_STORAGE_KEY = 'memory-bonsai-template';

const DEFAULT_CONFIG: BonsaiAppConfig = {
  template: 'zen-ceramic',
  modelUrl: './models/memory-bonsai.glb',
  autoRotate: true,
  initialGrowthStage: 3,
};

const ROLE_LABELS: Record<BonsaiRole, { label: string; icon: string }> = {
  root: { label: '根系 · 核心底色', icon: '🪨' },
  trunk: { label: '主干 · 决策倾向', icon: '🪵' },
  branch: { label: '侧枝 · 认知维度', icon: '🌿' },
  leaf: { label: '叶片 · 个人特质', icon: '🍃' },
  blossom: { label: '花蕾 · 能力品味结晶', icon: '🌸' },
};

const DIMENSION_LABELS: Record<CognitiveDimension, string> = {
  decision: '决策倾向',
  aesthetic: '审美偏好',
  stack: '在用工具',
  creation: '创作与项目',
};

const SOURCE_LABELS: Record<MemorySourceId, string> = {
  claude: 'Claude Code',
  antigravity: 'Antigravity',
  codex: 'Codex',
  workbuddy: 'WorkBuddy',
};

const STAGE_NAMES = ['', '初芽', '幼苗', '抽枝', '繁茂', '绽放'];

const SIMULATED_COGNITIONS: Array<{
  branchId: string;
  title: string;
  content: string;
  evidence: string;
  dimension: CognitiveDimension;
  blossomTitle: string;
  blossomContent: string;
  source: MemorySourceId;
}> = [
  {
    branchId: 'branch-aesthetic',
    title: '手冲咖啡偏爱中浅烘水洗埃塞豆',
    content:
      '晨间固定用 92°C 水温与三段式注水手冲浅烘豆，偏爱干净明亮的柑橘与茉莉花香风味。',
    evidence:
      'Brew log note: prefers light-roast washed Ethiopian pour-over at 92C with floral clarity.',
    dimension: 'aesthetic',
    blossomTitle: '风味曲线与冲煮美学',
    blossomContent: '把日常手冲冲煮参数沉淀成结构化风味记忆。',
    source: 'codex',
  },
  {
    branchId: 'branch-projects',
    title: '偏好显式配置胜过隐式魔法',
    content:
      '重度工具与视觉风格更愿意写进配置项并在刷新后稳定生效，让界面保持极简与专注。',
    evidence:
      'Config note: explicit JSON/settings config with reload keeps the primary 3D stage serene and distraction-free.',
    dimension: 'decision',
    blossomTitle: '显式配置哲学',
    blossomContent: '把低频重型样式放进配置文件，保留主画布的纯粹交互体验。',
    source: 'claude',
  },
];

function isValidTemplateId(val: string | null | undefined): val is VisualTemplateId {
  return Boolean(val && Object.prototype.hasOwnProperty.call(VISUAL_TEMPLATES, val));
}

class MemoryBonsaiApp {
  private treeData: BonsaiTreeData | null = null;
  private scene: BonsaiScene | null = null;
  private activeTemplateId: VisualTemplateId = 'zen-ceramic';
  private pendingTemplateId: VisualTemplateId = 'zen-ceramic';
  private growthStage = 3;
  private dimensionFilter: CognitiveDimension | 'all' = 'all';
  private selectedNodeId: string | null = null;
  private newlySproutedIds = new Set<string>();
  private autoRotate = true;
  private treePanelOpen = true;
  private settingsOpen = false;
  private simCount = 0;
  private toastTimer = 0;

  private backdropEl = document.getElementById('stage-backdrop')!;
  private canvasContainer = document.getElementById('canvas-container')!;
  private statusEl = document.getElementById('memory-status')!;
  private treePanelEl = document.getElementById('tree-panel')!;
  private treeListEl = document.getElementById('tree-list')!;
  private drawerEl = document.getElementById('provenance-drawer')!;
  private settingsPopoverEl = document.getElementById('settings-popover')!;
  private toggleSettingsBtn = document.getElementById('toggle-settings-btn')!;
  private tooltipEl = document.getElementById('hover-tooltip')!;
  private toastEl = document.getElementById('diff-toast')!;
  private stageDotsEl = document.getElementById('stage-dots')!;
  private stageNameEl = document.getElementById('stage-name')!;
  private waterBtnTextEl = document.getElementById('water-btn-text')!;

  async init(): Promise<void> {
    const config = await this.loadAppConfig();
    this.activeTemplateId = this.resolveTemplateId(config);
    this.pendingTemplateId = this.activeTemplateId;
    this.autoRotate = config.autoRotate;
    this.growthStage = Math.max(1, Math.min(5, config.initialGrowthStage || 3));

    this.applyTemplateTheme(this.activeTemplateId);
    this.syncSettingsSelectionUI();
    this.syncRotateBtnUI();
    this.bindUIEvents();

    const data = await this.fetchMemories();
    this.treeData = data;
    this.updateStatusHeader();
    this.renderStageMeter();
    this.renderTreeList();
    if (data.meta.warnings && data.meta.warnings.length > 0) {
      this.showToast(`⚠️ ${data.meta.warnings[0]}`);
    }

    const loadingEl = document.getElementById('model-loading');

    this.scene = new BonsaiScene(
      this.canvasContainer,
      data,
      VISUAL_TEMPLATES[this.activeTemplateId],
      this.growthStage,
      {
        onSelectNode: (node, lineage) => this.handleNodeSelected(node, lineage),
        onHoverNode: (payload) => this.handleHoverNode(payload),
        onModelLoaded: () => loadingEl?.classList.add('hidden'),
        onModelError: () => {
          if (loadingEl) loadingEl.textContent = '模型加载失败，请检查模型路径配置';
        },
      },
      {
        modelUrl: config.modelUrl,
        autoRotate: this.autoRotate,
      }
    );
  }

  private async loadAppConfig(): Promise<BonsaiAppConfig> {
    try {
      const res = await fetch('./bonsai.config.json', { cache: 'no-store' });
      if (!res.ok) return DEFAULT_CONFIG;
      const raw = (await res.json()) as Partial<BonsaiAppConfig>;
      return {
        template: isValidTemplateId(raw.template) ? raw.template : DEFAULT_CONFIG.template,
        modelUrl: typeof raw.modelUrl === 'string' && raw.modelUrl ? raw.modelUrl : DEFAULT_CONFIG.modelUrl,
        autoRotate: typeof raw.autoRotate === 'boolean' ? raw.autoRotate : DEFAULT_CONFIG.autoRotate,
        initialGrowthStage:
          typeof raw.initialGrowthStage === 'number' ? raw.initialGrowthStage : DEFAULT_CONFIG.initialGrowthStage,
      };
    } catch {
      return DEFAULT_CONFIG;
    }
  }

  private resolveTemplateId(config: BonsaiAppConfig): VisualTemplateId {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('theme');
    if (isValidTemplateId(fromQuery)) return fromQuery;

    try {
      const fromStorage = window.localStorage.getItem(TEMPLATE_STORAGE_KEY);
      if (isValidTemplateId(fromStorage)) return fromStorage;
    } catch {
      // ignore storage errors
    }

    return isValidTemplateId(config.template) ? config.template : 'zen-ceramic';
  }

  private async fetchMemories(): Promise<BonsaiTreeData> {
    const params = new URLSearchParams(window.location.search);
    if (params.get('mode') === 'demo') {
      return structuredClone(DEMO_BONSAI_DATA);
    }
    try {
      const res = await fetch('./api/memories');
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) {
        return structuredClone(DEMO_BONSAI_DATA);
      }
      const parsed = (await res.json()) as BonsaiTreeData;
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        !parsed.meta ||
        !Array.isArray(parsed.roots) ||
        !Array.isArray(parsed.trunk) ||
        !Array.isArray(parsed.branches)
      ) {
        return structuredClone(DEMO_BONSAI_DATA);
      }
      return parsed;
    } catch {
      return structuredClone(DEMO_BONSAI_DATA);
    }
  }

  private getActiveNodeIdsForStage(data: BonsaiTreeData, stage: number): Set<string> {
    const ids = new Set<string>();
    for (const r of data.roots) if (r.stage <= stage) ids.add(r.id);
    for (const t of data.trunk) if (t.stage <= stage) ids.add(t.id);
    for (const b of data.branches) {
      if (b.stage <= stage) {
        ids.add(b.id);
        for (const l of b.leaves) if (l.stage <= stage) ids.add(l.id);
        for (const fl of b.blossoms) if (fl.stage <= stage) ids.add(fl.id);
      }
    }
    return ids;
  }

  private countLockedNodes(data: BonsaiTreeData, stage: number): number {
    let locked = 0;
    for (const r of data.roots) if (r.stage > stage) locked += 1;
    for (const t of data.trunk) if (t.stage > stage) locked += 1;
    for (const b of data.branches) {
      if (b.stage > stage) {
        locked += 1 + b.leaves.length + b.blossoms.length;
      } else {
        for (const l of b.leaves) if (l.stage > stage) locked += 1;
        for (const fl of b.blossoms) if (fl.stage > stage) locked += 1;
      }
    }
    return locked;
  }

  private applyTemplateTheme(id: VisualTemplateId): void {
    const tpl = VISUAL_TEMPLATES[id];
    document.body.dataset.theme = tpl.uiTheme;
    this.backdropEl.style.background = tpl.backdropGradient;
  }

  private syncSettingsSelectionUI(): void {
    document.querySelectorAll<HTMLButtonElement>('.style-option').forEach((opt) => {
      opt.classList.toggle('active', opt.dataset.template === this.pendingTemplateId);
    });
  }

  private syncRotateBtnUI(): void {
    document.getElementById('toggle-rotate-btn')?.classList.toggle('active', this.autoRotate);
  }

  private toggleSettingsPopover(open?: boolean): void {
    this.settingsOpen = open ?? !this.settingsOpen;
    this.settingsPopoverEl.classList.toggle('hidden', !this.settingsOpen);
    this.toggleSettingsBtn.classList.toggle('active', this.settingsOpen);
    if (this.settingsOpen) {
      this.pendingTemplateId = this.activeTemplateId;
      this.syncSettingsSelectionUI();
    }
  }

  private applyConfigAndReload(templateId: VisualTemplateId | null): void {
    try {
      if (templateId) {
        window.localStorage.setItem(TEMPLATE_STORAGE_KEY, templateId);
      } else {
        window.localStorage.removeItem(TEMPLATE_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.delete('theme');
    window.location.assign(nextUrl.toString());
  }

  private updateStatusHeader(): void {
    if (!this.treeData) return;
    const activeCount = this.getActiveNodeIdsForStage(
      this.treeData,
      this.growthStage
    ).size;
    if (this.treeData.meta.isDemo) {
      this.statusEl.textContent = `开源示例画像 · 静态 Demo 模式 · ${activeCount}/${this.treeData.meta.totalNodes} 节点`;
      return;
    }
    const filteredCount = this.treeData.meta.filteredOutCount ?? 0;
    this.statusEl.textContent = `用户认知提炼 · ${this.treeData.meta.scanMs}ms · 已过滤 ${filteredCount} 条规则/噪点 · ${activeCount}/${this.treeData.meta.totalNodes} 节点`;
  }

  private renderStageMeter(): void {
    this.stageDotsEl.innerHTML = '';
    for (let s = 1; s <= 5; s += 1) {
      const dot = document.createElement('span');
      dot.className = `stage-dot${s <= this.growthStage ? ' filled' : ''}`;
      dot.title = STAGE_NAMES[s];
      this.stageDotsEl.appendChild(dot);
    }
    this.stageNameEl.textContent = STAGE_NAMES[this.growthStage] || '繁茂';
    this.waterBtnTextEl.textContent =
      this.growthStage < 5 ? '浇水生长' : '浇水同步';
  }

  private renderTreeList(): void {
    if (!this.treeData) return;
    this.treeListEl.innerHTML = '';

    if (this.treeData.meta.warnings && this.treeData.meta.warnings.length > 0) {
      const warnBox = document.createElement('div');
      warnBox.className = 'tree-warning-banner';
      warnBox.setAttribute('role', 'status');
      for (const msg of this.treeData.meta.warnings) {
        const line = document.createElement('div');
        line.textContent = `⚠️ ${msg}`;
        warnBox.appendChild(line);
      }
      this.treeListEl.appendChild(warnBox);
    }

    const matchesFilter = (n: MemoryNode) =>
      this.dimensionFilter === 'all' || n.dimension === this.dimensionFilter;

    const createRow = (node: MemoryNode, isSub = false) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `tree-item${isSub ? ' sub-item' : ''}${
        node.id === this.selectedNodeId ? ' selected' : ''
      }`;
      btn.dataset.nodeId = node.id;

      const roleMeta = ROLE_LABELS[node.role];
      const iconSpan = document.createElement('span');
      iconSpan.className = 'tree-icon';
      iconSpan.textContent = roleMeta.icon;

      const labelSpan = document.createElement('span');
      labelSpan.className = 'tree-label';
      labelSpan.textContent = node.title;

      const tagSpan = document.createElement('span');
      if (this.newlySproutedIds.has(node.id)) {
        tagSpan.className = 'tree-tag new-sprout';
        tagSpan.textContent = '新芽';
      } else {
        tagSpan.className = 'tree-tag';
        tagSpan.textContent = DIMENSION_LABELS[node.dimension];
      }

      btn.append(iconSpan, labelSpan, tagSpan);
      btn.addEventListener('click', () => {
        const nextId = this.selectedNodeId === node.id ? null : node.id;
        this.scene?.selectNodeById(nextId, Boolean(nextId));
      });
      return btn;
    };

    const appendGroup = (title: string, nodes: MemoryNode[]) => {
      const visible = nodes.filter(
        (n) => n.stage <= this.growthStage && matchesFilter(n)
      );
      if (visible.length === 0) return;
      const wrap = document.createElement('div');
      wrap.className = 'tree-group';
      const header = document.createElement('div');
      header.className = 'tree-group-title';
      header.innerHTML = `<span>${title}</span><span>${visible.length}</span>`;
      wrap.appendChild(header);
      visible.forEach((n) => wrap.appendChild(createRow(n)));
      this.treeListEl.appendChild(wrap);
    };

    appendGroup('根系 · 核心底色', this.treeData.roots);
    appendGroup('主干 · 决策倾向', this.treeData.trunk);

    const sproutedBranches = this.treeData.branches.filter(
      (b) => b.stage <= this.growthStage
    );
    const matchingBranches = sproutedBranches.filter((b) => {
      if (matchesFilter(b)) return true;
      return (
        b.leaves.some((l) => l.stage <= this.growthStage && matchesFilter(l)) ||
        b.blossoms.some((fl) => fl.stage <= this.growthStage && matchesFilter(fl))
      );
    });

    if (matchingBranches.length > 0) {
      const wrap = document.createElement('div');
      wrap.className = 'tree-group';
      const header = document.createElement('div');
      header.className = 'tree-group-title';
      header.innerHTML = `<span>枝叶与花蕾 · 审美 / 工具 / 创作</span><span>${matchingBranches.length} 枝</span>`;
      wrap.appendChild(header);

      for (const b of matchingBranches) {
        wrap.appendChild(createRow(b, false));
        for (const l of b.leaves) {
          if (l.stage <= this.growthStage && matchesFilter(l)) {
            wrap.appendChild(createRow(l, true));
          }
        }
        for (const fl of b.blossoms) {
          if (fl.stage <= this.growthStage && matchesFilter(fl)) {
            wrap.appendChild(createRow(fl, true));
          }
        }
      }
      this.treeListEl.appendChild(wrap);
    }

    const lockedCount = this.countLockedNodes(this.treeData, this.growthStage);
    if (lockedCount > 0) {
      const hintBtn = document.createElement('button');
      hintBtn.type = 'button';
      hintBtn.className = 'sprout-hint-btn';
      hintBtn.textContent = `🌱 还有 ${lockedCount} 处深层认知与花蕾待浇水萌发`;
      hintBtn.addEventListener('click', () => {
        void this.handleWaterClick();
      });
      this.treeListEl.appendChild(hintBtn);
    }
  }

  private handleNodeSelected(node: MemoryNode | null, lineage: MemoryNode[]): void {
    this.selectedNodeId = node?.id ?? null;
    this.renderTreeList();

    if (node) {
      const row = this.treeListEl.querySelector<HTMLElement>(
        `[data-node-id="${CSS.escape(node.id)}"]`
      );
      row?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      this.openProvenanceDrawer(node, lineage);
    } else {
      this.drawerEl.classList.add('hidden');
    }
  }

  private openProvenanceDrawer(node: MemoryNode, lineage: MemoryNode[]): void {
    const roleMeta = ROLE_LABELS[node.role];
    document.getElementById('drawer-role-badge')!.textContent = `${roleMeta.icon} ${roleMeta.label}`;
    document.getElementById('drawer-dim-badge')!.textContent =
      DIMENSION_LABELS[node.dimension];
    document.getElementById('drawer-title')!.textContent = node.title;
    document.getElementById('drawer-section')!.textContent = `归属脉络：${node.section}`;
    document.getElementById('drawer-content')!.textContent = node.content;
    document.getElementById('drawer-source-label')!.textContent =
      SOURCE_LABELS[node.source];
    document.getElementById('drawer-evidence')!.textContent = node.evidence;
    document.getElementById('drawer-file')!.textContent = node.sourceFile;

    const lineageEl = document.getElementById('drawer-lineage')!;
    lineageEl.innerHTML = '';
    const chain = lineage.length > 0 ? lineage : [node];
    chain.forEach((item, idx) => {
      const crumb = document.createElement('button');
      crumb.type = 'button';
      crumb.className = `lineage-crumb${item.id === node.id ? ' current' : ''}`;
      crumb.textContent = `${ROLE_LABELS[item.role].icon} ${item.title.slice(0, 11)}${
        item.title.length > 11 ? '…' : ''
      }`;
      crumb.title = item.title;
      crumb.addEventListener('click', () => {
        this.scene?.selectNodeById(item.id, true);
      });
      lineageEl.appendChild(crumb);

      if (idx < chain.length - 1) {
        const arrow = document.createElement('span');
        arrow.className = 'lineage-arrow';
        arrow.textContent = '→';
        lineageEl.appendChild(arrow);
      }
    });

    const filterBtn = document.getElementById('filter-same-dim-btn')!;
    filterBtn.textContent =
      this.dimensionFilter === node.dimension
        ? '恢复显示全部认知维度'
        : `仅高亮「${DIMENSION_LABELS[node.dimension]}」枝叶`;
    filterBtn.onclick = () => {
      const next =
        this.dimensionFilter === node.dimension ? 'all' : node.dimension;
      this.setDimensionFilter(next);
      this.scene?.selectNodeById(null, false);
    };

    this.drawerEl.classList.remove('hidden');
  }

  private handleHoverNode(payload: HoverPayload | null): void {
    if (!payload) {
      this.tooltipEl.classList.add('hidden');
      return;
    }

    const roleMeta = ROLE_LABELS[payload.node.role];
    this.tooltipEl.innerHTML = `
      <div class="tooltip-meta">${roleMeta.icon} ${roleMeta.label} · ${DIMENSION_LABELS[payload.node.dimension]}</div>
      <div>${this.escapeHtml(payload.node.title)}</div>
    `;
    const left = Math.min(window.innerWidth - 280, payload.screenX + 16);
    const top = Math.min(window.innerHeight - 80, payload.screenY + 14);
    this.tooltipEl.style.left = `${Math.max(12, left)}px`;
    this.tooltipEl.style.top = `${Math.max(12, top)}px`;
    this.tooltipEl.classList.remove('hidden');
  }

  private escapeHtml(str: string): string {
    return str
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;');
  }

  private showToast(text: string): void {
    window.clearTimeout(this.toastTimer);
    this.toastEl.textContent = text;
    this.toastEl.classList.remove('hidden');
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.add('hidden');
    }, 3200);
  }

  private setDimensionFilter(dimension: CognitiveDimension | 'all'): void {
    this.dimensionFilter = dimension;
    document.querySelectorAll<HTMLButtonElement>('.filter-chip').forEach((chip) => {
      chip.classList.toggle('active', chip.dataset.dimension === dimension);
    });
    if (this.selectedNodeId) {
      this.scene?.selectNodeById(null, false);
    }
    this.scene?.setDimensionFilter(dimension);
    this.renderTreeList();
  }

  private getNodeContentSnapshot(data: BonsaiTreeData, stage: number): string {
    const parts: string[] = [];
    const pushNode = (n: MemoryNode) => {
      if (n.stage <= stage) {
        parts.push(`${n.id}|${n.title}|${n.content}|${n.evidence}|${n.sourceFile}`);
      }
    };
    data.roots.forEach(pushNode);
    data.trunk.forEach(pushNode);
    data.branches.forEach((b) => {
      if (b.stage <= stage) {
        pushNode(b);
        b.leaves.forEach(pushNode);
        b.blossoms.forEach(pushNode);
      }
    });
    return parts.join('\n');
  }

  private async handleWaterClick(): Promise<void> {
    if (!this.treeData || !this.scene) return;

    const beforeIds = this.getActiveNodeIdsForStage(this.treeData, this.growthStage);

    if (this.growthStage < 5) {
      this.growthStage += 1;
      const afterIds = this.getActiveNodeIdsForStage(this.treeData, this.growthStage);
      const newlyUnlocked = [...afterIds].filter((id) => !beforeIds.has(id));
      this.newlySproutedIds = new Set(newlyUnlocked);

      this.scene.triggerWatering(this.growthStage, newlyUnlocked);
      this.renderStageMeter();
      this.updateStatusHeader();
      this.renderTreeList();
      this.showToast(
        `💧 浇水进入「${STAGE_NAMES[this.growthStage]}」期 · 新抽 ${newlyUnlocked.length} 个认知节点`
      );
      return;
    }

    const beforeSnapshot = this.getNodeContentSnapshot(this.treeData, this.growthStage);
    const freshData = await this.fetchMemories();
    const afterIds = this.getActiveNodeIdsForStage(freshData, this.growthStage);
    const newlyAppeared = [...afterIds].filter((id) => !beforeIds.has(id));
    const afterSnapshot = this.getNodeContentSnapshot(freshData, this.growthStage);

    this.treeData = freshData;
    this.newlySproutedIds = new Set(newlyAppeared);
    this.scene.updateTreeAndWater(freshData, this.growthStage, newlyAppeared);

    if (freshData.meta.warnings && freshData.meta.warnings.length > 0) {
      this.showToast(`⚠️ ${freshData.meta.warnings[0]}`);
    } else if (newlyAppeared.length > 0) {
      this.showToast(`💧 同步本地记忆完成 · 新长出 ${newlyAppeared.length} 个认知节点`);
    } else if (afterSnapshot !== beforeSnapshot) {
      this.showToast('💧 同步本地记忆完成 · 认知内容已更新');
    } else {
      this.showToast('💧 盆栽已完全绽放 · 认知枝叶更加饱满');
    }
    this.updateStatusHeader();
    this.renderTreeList();
  }

  private handleSimulateMemory(): void {
    if (!this.treeData || !this.scene) return;
    const preset = SIMULATED_COGNITIONS[this.simCount % SIMULATED_COGNITIONS.length];
    this.simCount += 1;

    const suffix = `${Date.now().toString(36)}-${this.simCount}`;
    const leafId = `sim-leaf-${suffix}`;
    const blossomId = `sim-blossom-${suffix}`;

    const targetBranch =
      this.treeData.branches.find((b) => b.id === preset.branchId) ??
      this.treeData.branches[0];
    if (!targetBranch) return;

    const newLeaf: MemoryNode = {
      id: leafId,
      title: preset.title,
      content: preset.content,
      evidence: preset.evidence,
      role: 'leaf',
      dimension: preset.dimension,
      source: preset.source,
      sourceFile: '~/.codex/memories/memory_summary.md (模拟新认知)',
      section: targetBranch.title,
      parentId: targetBranch.id,
      weight: 0.92,
      stage: this.growthStage,
      tags: ['新认知'],
    };

    const newBlossom: MemoryNode = {
      id: blossomId,
      title: preset.blossomTitle,
      content: preset.blossomContent,
      evidence: preset.evidence,
      role: 'blossom',
      dimension: preset.dimension,
      source: preset.source,
      sourceFile: '~/.gemini/config/skills (模拟能力结晶)',
      section: targetBranch.title,
      parentId: targetBranch.id,
      weight: 0.95,
      stage: this.growthStage,
      tags: ['新花蕾'],
    };

    const updatedBranches = this.treeData.branches.map((b) =>
      b.id === targetBranch.id
        ? {
            ...b,
            leaves: [...b.leaves, newLeaf],
            blossoms: [...b.blossoms, newBlossom],
          }
        : b
    );

    this.treeData = {
      ...this.treeData,
      meta: {
        ...this.treeData.meta,
        totalNodes: this.treeData.meta.totalNodes + 2,
      },
      branches: updatedBranches,
    };

    this.newlySproutedIds = new Set([leafId, blossomId]);
    this.scene.updateTreeAndWater(this.treeData, this.growthStage, [
      leafId,
      blossomId,
    ]);
    this.updateStatusHeader();
    this.renderTreeList();
    this.showToast(`✨ 吸收新认知并浇水 · 「${targetBranch.title}」新抽 1 叶 1 花`);

    window.setTimeout(() => {
      this.scene?.selectNodeById(leafId, true);
    }, 650);
  }

  private bindUIEvents(): void {
    // Deep settings popover
    this.toggleSettingsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleSettingsPopover();
    });

    document.getElementById('close-settings-btn')!.addEventListener('click', () => {
      this.toggleSettingsPopover(false);
    });

    document.querySelectorAll<HTMLButtonElement>('.style-option').forEach((opt) => {
      opt.addEventListener('click', () => {
        const id = opt.dataset.template;
        if (!isValidTemplateId(id)) return;
        this.pendingTemplateId = id;
        this.syncSettingsSelectionUI();
      });
    });

    document.getElementById('apply-settings-btn')!.addEventListener('click', () => {
      this.applyConfigAndReload(this.pendingTemplateId);
    });

    document.getElementById('reset-settings-btn')!.addEventListener('click', () => {
      this.applyConfigAndReload(null);
    });

    document.addEventListener('click', (e) => {
      if (
        this.settingsOpen &&
        !this.settingsPopoverEl.contains(e.target as Node) &&
        !this.toggleSettingsBtn.contains(e.target as Node)
      ) {
        this.toggleSettingsPopover(false);
      }
    });

    // View controls
    const treeToggleBtn = document.getElementById('toggle-tree-btn')!;
    treeToggleBtn.addEventListener('click', () => {
      this.treePanelOpen = !this.treePanelOpen;
      this.treePanelEl.classList.toggle('collapsed', !this.treePanelOpen);
      treeToggleBtn.classList.toggle('active', this.treePanelOpen);
    });

    const rotateToggleBtn = document.getElementById('toggle-rotate-btn')!;
    rotateToggleBtn.addEventListener('click', () => {
      this.autoRotate = !this.autoRotate;
      this.syncRotateBtnUI();
      this.scene?.setAutoRotate(this.autoRotate);
    });

    document.getElementById('reset-camera-btn')!.addEventListener('click', () => {
      this.scene?.resetCamera();
    });

    document.querySelectorAll<HTMLButtonElement>('.filter-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const dim = (chip.dataset.dimension as CognitiveDimension | 'all') || 'all';
        this.setDimensionFilter(dim);
      });
    });

    document.getElementById('close-drawer-btn')!.addEventListener('click', () => {
      this.scene?.selectNodeById(null, false);
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (this.settingsOpen) {
          this.toggleSettingsPopover(false);
          return;
        }
        if (this.selectedNodeId) {
          this.scene?.selectNodeById(null, false);
        }
      }
    });

    document.getElementById('copy-path-btn')!.addEventListener('click', async () => {
      const pathText = document.getElementById('drawer-file')!.textContent || '';
      if (!pathText) return;
      try {
        await navigator.clipboard.writeText(pathText);
        this.showToast('📋 已复制本地记忆路径');
      } catch {
        this.showToast('文件路径：' + pathText);
      }
    });

    document.getElementById('water-btn')!.addEventListener('click', () => {
      void this.handleWaterClick();
    });

    document.getElementById('simulate-memory-btn')!.addEventListener('click', () => {
      this.handleSimulateMemory();
    });

    document.getElementById('replay-sprout-btn')!.addEventListener('click', () => {
      this.growthStage = 2;
      this.newlySproutedIds.clear();
      this.scene?.setGrowthStageWithoutAnim(2);
      this.renderStageMeter();
      this.updateStatusHeader();
      this.renderTreeList();
      this.showToast('🌱 已回到幼苗期，点击「浇水生长」体验逐步抽枝绽放');
    });
  }
}

const app = new MemoryBonsaiApp();
void app.init();
