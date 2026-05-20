// ── Core tree node (raw data) ──
export interface TreeNode {
  id: string
  label: string
  children: TreeNode[]
  parent: TreeNode | null
  depth: number
  preorderIndex: number
  // Extension fields for agent orchestration
  agentId?: string
  agentType?: string
  status?: 'pending' | 'running' | 'completed' | 'failed' | 'paused'
  metadata?: Record<string, unknown>
}

// ── Layout configuration ──
export interface LayoutConfig {
  minNodeWidth: number
  minNodeHeight: number
  pathGap: number
  rowGap: number
  stagePaddingX: number
  stagePaddingY: number
  centerBaseline: number
  cameraTargetCenterBand: number
}

export const DEFAULT_LAYOUT: LayoutConfig = {
  minNodeWidth: 180,
  minNodeHeight: 64,
  pathGap: 110,
  rowGap: 80,
  stagePaddingX: 120,
  stagePaddingY: 80,
  centerBaseline: 520,
  cameraTargetCenterBand: 0.4,
}

// ── Computed layout model ──
export interface LayoutNode {
  id: string
  label: string
  x: number
  y: number
  width: number
  height: number
  depth: number
  preorderIndex: number
  isPath: boolean
  isActive: boolean
  isComplete: boolean
  // Agent-specific
  agentId?: string
  agentType?: string
  status?: TreeNode['status']
  metadata?: Record<string, unknown>
}

export interface LayoutLink {
  id: string
  from: { x: number; y: number }
  fromWidth: number
  to: { x: number; y: number }
  toWidth: number
  isPathLink: boolean
  // Extension: data flow type
  flowType: 'data' | 'control'
  // Extension: data label shown on the link
  dataLabel?: string
}

export interface LayoutModel {
  nodes: LayoutNode[]
  links: LayoutLink[]
  baseline: number
  isEnd: boolean
}

// ── Viewport / camera ──
export interface Viewport {
  x: number
  y: number
  width: number
  height: number
}

// ── Node size measurement ──
export interface NodeMetric {
  width: number
  height: number
}

// ── Input configuration ──
export interface InputConfig {
  wheelThreshold: number
  wheelIdleResetMs: number
  swipeIntentDistance: number
  swipeMinDistance: number
  swipeDominanceRatio: number
}

export const DEFAULT_INPUT: InputConfig = {
  wheelThreshold: 72,
  wheelIdleResetMs: 180,
  swipeIntentDistance: 10,
  swipeMinDistance: 56,
  swipeDominanceRatio: 1.25,
}
