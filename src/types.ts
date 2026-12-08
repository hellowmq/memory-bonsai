export type MemorySourceId = 'claude' | 'antigravity' | 'codex' | 'workbuddy';

export type CognitiveDimension = 'decision' | 'aesthetic' | 'stack' | 'creation';

export type BonsaiRole = 'root' | 'trunk' | 'branch' | 'leaf' | 'blossom';

export type VisualTemplateId = 'zen-ceramic' | 'cyber-jade' | 'ghibli-clay';

export interface MemoryNode {
  id: string;
  title: string;
  content: string;
  evidence: string;
  role: BonsaiRole;
  dimension: CognitiveDimension;
  source: MemorySourceId;
  sourceFile: string;
  section: string;
  parentId: string | null;
  weight: number;
  stage: number;
  tags: string[];
}

export interface BranchNode extends MemoryNode {
  leaves: MemoryNode[];
  blossoms: MemoryNode[];
}

export interface SourceSummary {
  id: MemorySourceId;
  label: string;
  path: string;
  available: boolean;
  count: number;
}

export interface BonsaiTreeData {
  meta: {
    seed: number;
    scanMs: number;
    generatedAt: string;
    totalNodes: number;
    filteredOutCount?: number;
    isDemo?: boolean;
    warnings?: string[];
    sources: SourceSummary[];
  };
  roots: MemoryNode[];
  trunk: MemoryNode[];
  branches: BranchNode[];
}

export interface BonsaiAppConfig {
  template: VisualTemplateId;
  modelUrl: string;
  autoRotate: boolean;
  initialGrowthStage: number;
}

export interface HoverPayload {
  node: MemoryNode;
  screenX: number;
  screenY: number;
}
