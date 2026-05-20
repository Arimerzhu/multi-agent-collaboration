// ============ 多层级记忆类型定义 ============

// ── 记忆层级 ──
export type MemoryLevel = 'platform' | 'user' | 'project' | 'agent'

// ── 记忆节点类型 ──
export type MemoryNodeType = 'fact' | 'dialogue' | 'task' | 'preference' | 'context' | 'result'

// ── 核心记忆节点 ──
export interface MemoryNode {
  id: string
  level: MemoryLevel
  type: MemoryNodeType
  content: string
  agentId?: string
  projectId?: string
  workflowId?: string
  executionId?: string
  timestamp: string
  importance: number          // 0-1, 越高越重要
  tokens: number              // 估算 token 数
  relations: string[]         // 关联的记忆节点 ID
  metadata: Record<string, unknown>
}

// ── 智能体记忆空间 ──
export interface AgentMemorySpace {
  agentId: string
  projectId: string
  shortTerm: MemoryNode[]     // 当前会话的短期记忆
  longTerm: MemoryNode[]      // 持久化的长期记忆
  preferences: MemoryNode[]   // 用户偏好
  contextWindow: number       // 上下文窗口大小 (tokens)
  compressedContext: string    // 压缩后的上下文摘要
  lastCompressedAt?: string
}

// ── 项目记忆 ──
export interface ProjectMemory {
  projectId: string
  knowledgeBase: MemoryNode[] // 项目知识库
  executionHistory: MemoryNode[] // 执行历史
  branchDecisions: MemoryNode[]  // 分支决策记录
  documents: ProjectDocument[]   // 项目文档引用
}

export interface ProjectDocument {
  id: string
  name: string
  path: string
  type: 'plan' | 'spec' | 'design' | 'notes' | 'other'
  lastModified: string
}

// ── 用户记忆 ──
export interface UserMemory {
  preferences: MemoryNode[]
  frequentPatterns: MemoryNode[]  // 常用工作流模式
  agentPreferences: Record<string, string> // agentId -> 偏好描述
}

// ── 平台记忆 ──
export interface PlatformMemory {
  systemConfig: Record<string, unknown>
  toolRegistry: MemoryNode[]
  projectTemplates: MemoryNode[]
  sharedKnowledge: MemoryNode[]
}

// ── 上下文压缩记录 ──
export interface CompressionRecord {
  id: string
  agentId: string
  projectId: string
  originalTokens: number
  compressedTokens: number
  originalCount: number        // 压缩前的记忆节点数
  compressedCount: number      // 压缩后的记忆节点数
  strategy: 'summarize' | 'truncate' | 'importance'
  timestamp: string
  summary: string
}

// ── 记忆查询参数 ──
export interface MemoryQuery {
  level?: MemoryLevel
  agentId?: string
  projectId?: string
  workflowId?: string
  executionId?: string
  type?: MemoryNodeType
  since?: string
  until?: string
  minImportance?: number
  limit?: number
  search?: string
}

// ── 记忆统计 ──
export interface MemoryStats {
  totalNodes: number
  byLevel: Record<MemoryLevel, number>
  byType: Record<MemoryNodeType, number>
  totalTokens: number
  compressionCount: number
  lastActivity: string
}
