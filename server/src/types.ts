// Re-export shared types for server use
// Server-specific types can be added here

export interface Project {
  id: string
  name: string
  goal: string
  status: 'idle' | 'running' | 'paused' | 'completed'
  createdAt: string
  updatedAt: string
}

export type RoleType = 'questioner' | 'planner' | 'executor' | 'evaluator' | 'inspector' | 'custom'

export interface ContextConfig {
  maxTokens: number
  includeFiles: string[]
  summarization: boolean
}

export type ToolType = 'mcp' | 'cli' | 'api' | 'builtin'

export interface ToolConfig {
  id: string
  type: ToolType
  name: string
  description: string
  config: Record<string, unknown>
}

export interface Role {
  id: string
  name: string
  type: RoleType
  color: string
  systemPrompt: string
  model: string
  contextConfig: ContextConfig
  tools: ToolConfig[]
}

export type StrategyNodeType = 'role' | 'decision' | 'start' | 'end' | 'fork' | 'join' | 'parallel'

export interface StrategyNode {
  id: string
  type: StrategyNodeType
  position: { x: number; y: number }
  data: {
    label: string
    roleId?: string
    condition?: string
  }
}

export interface StrategyEdge {
  id: string
  source: string
  target: string
  label?: string
  animated?: boolean
  condition?: 'true' | 'false' | string
  flowType?: 'data' | 'control'
}

export interface Strategy {
  id: string
  name: string
  description: string
  nodes: StrategyNode[]
  edges: StrategyEdge[]
  isPreset: boolean
}

export type LogLevel = 'info' | 'warn' | 'error' | 'tool' | 'system'

export interface LogEntry {
  id: string
  timestamp: string
  roleId: string
  roleName: string
  roleColor: string
  level: LogLevel
  content: string
  toolCall?: {
    name: string
    input: Record<string, unknown>
    output: string
  }
}

export type ExecutionStatus = 'idle' | 'running' | 'paused' | 'completed' | 'failed'

export interface ExecutionRun {
  id: string
  strategyId: string
  status: ExecutionStatus
  startedAt: string
  completedAt?: string
  logs: LogEntry[]
  currentState: Record<string, AgentState>
}

export interface AgentState {
  roleId: string
  status: 'idle' | 'thinking' | 'acting' | 'waiting' | 'done'
  lastOutput: string
  context: string[]
}

export type WSMessageType =
  | 'agent:state'
  | 'agent:output'
  | 'log:append'
  | 'execution:status'
  | 'file:update'
  | 'chat:message'
  | 'agent:spawned'
  | 'agent:stopped'
  | 'agent:output-line'
  | 'agent:message'
  | 'pty:output'
  | 'pty:input'
  | 'pty:exit'
  | 'pty:resize'

export interface WSMessage {
  type: WSMessageType
  projectId: string
  payload: unknown
}

export interface ChatMessage {
  id: string
  timestamp: string
  sender: 'human' | 'agent'
  roleId?: string
  roleName?: string
  content: string
}

// ============ Agent 类型 ============
export type AgentType = 'claude' | 'codex' | 'solo' | 'wukong' | 'custom'

export interface AgentTypeConfig {
  type: AgentType
  name: string
  icon: string
  color: string
  description: string
  defaultModels: string[]
}

// ============ Agent 实例 ============
export type AgentInstanceStatus = 'idle' | 'running' | 'stopped' | 'error'

export interface AgentInstance {
  id: string
  roleId: string
  roleName: string
  roleType: RoleType
  roleColor: string
  agentType: AgentType // 新增：智能体类型
  model: string
  status: AgentInstanceStatus
  projectPath: string
  createdAt: string
  lastActivity: string
  outputLines: AgentOutputLine[]
}

export interface AgentOutputLine {
  id: string
  timestamp: string
  type: 'input' | 'output' | 'system' | 'error'
  content: string
}

export interface AgentSpawnRequest {
  roleId: string
  agentType?: AgentType // 新增
  model?: string
  projectPath: string
}

export interface AgentCommand {
  agentId: string
  command: string
}

// ============ Agent 间消息 ============
export type AgentMessageType = 'task' | 'result' | 'query' | 'broadcast' | 'system'

export interface AgentMessage {
  id: string
  timestamp: string
  from: string
  to: string
  type: AgentMessageType
  content: string
  metadata?: Record<string, unknown>
}

// ============ PTY Agent 配置 ============
export interface AgentSpawnConfig {
  model: string
  projectPath: string
  permissionMode?: string
  cliArgs?: string[]
}
