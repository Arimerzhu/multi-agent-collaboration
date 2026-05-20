import { create } from 'zustand'
import type { Project, Role, Strategy, LogEntry, ChatMessage, AgentInstance, AgentOutputLine, AgentMessage, AgentType, MemoryNode, MemoryStats, CompressionRecord } from '@/types'
import { useApi } from '@/hooks/useApi'

interface AppState {
  // Data
  projects: Project[]
  currentProject: Project | null
  roles: Role[]
  strategies: Strategy[]
  logs: LogEntry[]
  chatMessages: ChatMessage[]
  sharedFiles: string[]
  agentInstances: AgentInstance[]
  agentMessages: AgentMessage[]
  memoryNodes: MemoryNode[]
  memoryStats: MemoryStats | null
  compressionRecords: CompressionRecord[]
  connectionStatus: 'connected' | 'disconnected' | 'connecting' | 'error'

  // UI State
  activePanel: 'roles' | 'strategy' | 'orchestration' | 'files' | 'logs' | 'chat' | 'agents'
  isLoading: boolean
  error: string | null

  // Actions
  setActivePanel: (panel: AppState['activePanel']) => void
  setLoading: (loading: boolean) => void
  setError: (error: string | null) => void
  clearError: () => void

  // Project actions
  loadProjects: () => Promise<void>
  loadProject: (id: string) => Promise<void>
  createProject: (name: string, goal: string) => Promise<Project>
  deleteProject: (id: string) => Promise<void>

  // Role actions
  loadRoles: (projectId: string) => Promise<void>
  createRole: (projectId: string, data: Partial<Role>) => Promise<void>
  updateRole: (projectId: string, roleId: string, data: Partial<Role>) => Promise<void>
  deleteRole: (projectId: string, roleId: string) => Promise<void>

  // Strategy actions
  loadStrategies: (projectId: string) => Promise<void>
  createStrategy: (projectId: string, data: Partial<Strategy>) => Promise<void>
  updateStrategy: (projectId: string, strategyId: string, data: Partial<Strategy>) => Promise<void>
  deleteStrategy: (projectId: string, strategyId: string) => Promise<void>

  // Log actions
  appendLog: (log: LogEntry) => void
  clearLogs: () => void

  // Chat actions
  addChatMessage: (message: ChatMessage) => void

  // File actions
  loadFiles: (projectId: string) => Promise<void>

  // Agent actions
  loadAgents: (projectId: string) => Promise<void>
  spawnAgent: (projectId: string, roleId: string, model?: string, projectPath?: string, agentType?: AgentType) => Promise<AgentInstance>
  stopAgent: (projectId: string, agentId: string) => Promise<void>
  sendAgentCommand: (projectId: string, agentId: string, command: string) => Promise<void>
  broadcastToAgents: (projectId: string, message: string) => Promise<void>
  updateAgentOutput: (agentId: string, line: AgentOutputLine) => void
  updateAgentInstance: (agent: AgentInstance) => void
  removeAgentInstance: (agentId: string) => void
  addAgentMessage: (message: AgentMessage) => void
  setConnectionStatus: (status: 'connected' | 'disconnected' | 'connecting' | 'error') => void

  // Memory actions
  loadMemoryStats: (projectId: string) => Promise<void>
  queryMemory: (projectId: string, query: Record<string, string | number>) => Promise<void>
  remember: (projectId: string, data: { level: string; type: string; content: string; agentId?: string }) => Promise<MemoryNode>
  forget: (projectId: string, nodeId: string) => Promise<void>
  compressAgentMemory: (projectId: string, agentId: string) => Promise<CompressionRecord>
  clearMemoryNodes: () => void
}

export const useStore = create<AppState>((set) => ({
  // Initial state
  projects: [],
  currentProject: null,
  roles: [],
  strategies: [],
  logs: [],
  chatMessages: [],
  sharedFiles: [],
  agentInstances: [],
  agentMessages: [],
  memoryNodes: [],
  memoryStats: null,
  compressionRecords: [],
  connectionStatus: 'disconnected',
  activePanel: 'roles',
  isLoading: false,
  error: null,

  setActivePanel: (panel) => set({ activePanel: panel }),
  setLoading: (loading) => set({ isLoading: loading }),
  setError: (error) => set({ error }),
  clearError: () => set({ error: null }),

  // Projects
  loadProjects: async () => {
    try {
      set({ isLoading: true, error: null })
      const api = useApi()
      const projects = await api.getProjects()
      set({ projects, isLoading: false })
    } catch (err) {
      set({ isLoading: false, error: err instanceof Error ? err.message : '加载项目失败' })
    }
  },

  loadProject: async (id) => {
    try {
      set({ isLoading: true, error: null })
      const api = useApi()
      const project = await api.getProject(id)
      set({ currentProject: project, isLoading: false })
    } catch (err) {
      set({ isLoading: false, error: err instanceof Error ? err.message : '加载项目详情失败' })
    }
  },

  createProject: async (name, goal) => {
    try {
      set({ isLoading: true, error: null })
      const api = useApi()
      const project = await api.createProject({ name, goal })
      set((state) => ({ projects: [project, ...state.projects], isLoading: false }))
      return project
    } catch (err) {
      set({ isLoading: false, error: err instanceof Error ? err.message : '创建项目失败' })
      throw err
    }
  },

  deleteProject: async (id) => {
    try {
      set({ isLoading: true, error: null })
      const api = useApi()
      await api.deleteProject(id)
      set((state) => ({
        projects: state.projects.filter((p) => p.id !== id),
        currentProject: state.currentProject?.id === id ? null : state.currentProject,
        isLoading: false,
      }))
    } catch (err) {
      set({ isLoading: false, error: err instanceof Error ? err.message : '删除项目失败' })
      throw err
    }
  },

  // Roles
  loadRoles: async (projectId) => {
    try {
      set({ isLoading: true, error: null })
      const api = useApi()
      const roles = await api.getRoles(projectId)
      set({ roles, isLoading: false })
    } catch (err) {
      set({ isLoading: false, error: err instanceof Error ? err.message : '加载角色失败' })
    }
  },

  createRole: async (projectId, data) => {
    try {
      set({ isLoading: true, error: null })
      const api = useApi()
      const role = await api.createRole(projectId, data)
      set((state) => ({ roles: [...state.roles, role], isLoading: false }))
    } catch (err) {
      set({ isLoading: false, error: err instanceof Error ? err.message : '创建角色失败' })
      throw err
    }
  },

  updateRole: async (projectId, roleId, data) => {
    try {
      set({ isLoading: true, error: null })
      const api = useApi()
      const role = await api.updateRole(projectId, roleId, data)
      set((state) => ({
        roles: state.roles.map((r) => (r.id === roleId ? role : r)),
        isLoading: false,
      }))
    } catch (err) {
      set({ isLoading: false, error: err instanceof Error ? err.message : '更新角色失败' })
      throw err
    }
  },

  deleteRole: async (projectId, roleId) => {
    try {
      set({ isLoading: true, error: null })
      const api = useApi()
      await api.deleteRole(projectId, roleId)
      set((state) => ({ roles: state.roles.filter((r) => r.id !== roleId), isLoading: false }))
    } catch (err) {
      set({ isLoading: false, error: err instanceof Error ? err.message : '删除角色失败' })
      throw err
    }
  },

  // Strategies
  loadStrategies: async (projectId) => {
    try {
      set({ isLoading: true, error: null })
      const api = useApi()
      const strategies = await api.getStrategies(projectId)
      set({ strategies, isLoading: false })
    } catch (err) {
      set({ isLoading: false, error: err instanceof Error ? err.message : '加载策略失败' })
    }
  },

  createStrategy: async (projectId, data) => {
    try {
      set({ isLoading: true, error: null })
      const api = useApi()
      const strategy = await api.createStrategy(projectId, data)
      set((state) => ({ strategies: [...state.strategies, strategy], isLoading: false }))
    } catch (err) {
      set({ isLoading: false, error: err instanceof Error ? err.message : '创建策略失败' })
      throw err
    }
  },

  updateStrategy: async (projectId, strategyId, data) => {
    try {
      set({ isLoading: true, error: null })
      const api = useApi()
      const strategy = await api.updateStrategy(projectId, strategyId, data)
      set((state) => ({
        strategies: state.strategies.map((s) => (s.id === strategyId ? strategy : s)),
        isLoading: false,
      }))
    } catch (err) {
      set({ isLoading: false, error: err instanceof Error ? err.message : '更新策略失败' })
      throw err
    }
  },

  deleteStrategy: async (projectId, strategyId) => {
    try {
      set({ isLoading: true, error: null })
      const api = useApi()
      await api.deleteStrategy(projectId, strategyId)
      set((state) => ({ strategies: state.strategies.filter((s) => s.id !== strategyId), isLoading: false }))
    } catch (err) {
      set({ isLoading: false, error: err instanceof Error ? err.message : '删除策略失败' })
      throw err
    }
  },

  // Logs
  appendLog: (log) => set((state) => ({ logs: [...state.logs, log] })),
  clearLogs: () => set({ logs: [] }),

  // Chat
  addChatMessage: (message) =>
    set((state) => ({ chatMessages: [...state.chatMessages, message] })),

  // Files
  loadFiles: async (projectId) => {
    try {
      set({ isLoading: true, error: null })
      const api = useApi()
      const files = await api.getFiles(projectId)
      set({ sharedFiles: files, isLoading: false })
    } catch (err) {
      set({ isLoading: false, error: err instanceof Error ? err.message : '加载文件失败' })
    }
  },

  // Agents
  loadAgents: async (projectId) => {
    try {
      const api = useApi()
      const agents = await api.getAgents(projectId)
      set({ agentInstances: agents })
    } catch (err) {
      console.error('Failed to load agents:', err)
    }
  },

  spawnAgent: async (projectId, roleId, model, projectPath, agentType) => {
    const api = useApi()
    const agent = await api.spawnAgent(projectId, { roleId, model, projectPath, agentType })
    set((state) => ({ agentInstances: [...state.agentInstances, agent] }))
    return agent
  },

  stopAgent: async (projectId, agentId) => {
    const api = useApi()
    await api.stopAgent(projectId, agentId)
    set((state) => ({
      agentInstances: state.agentInstances.map((a) =>
        a.id === agentId ? { ...a, status: 'stopped' as const } : a,
      ),
    }))
  },

  sendAgentCommand: async (projectId, agentId, command) => {
    const api = useApi()
    await api.sendAgentCommand(projectId, agentId, command)
  },

  broadcastToAgents: async (projectId, message) => {
    const api = useApi()
    await api.broadcastToAgents(projectId, message)
  },

  updateAgentOutput: (agentId, line) => {
    set((state) => ({
      agentInstances: state.agentInstances.map((a) =>
        a.id === agentId
          ? { ...a, outputLines: [...a.outputLines, line].slice(-200), lastActivity: line.timestamp }
          : a,
      ),
    }))
  },

  updateAgentInstance: (agent) => {
    set((state) => {
      const exists = state.agentInstances.some((a) => a.id === agent.id)
      if (exists) {
        return { agentInstances: state.agentInstances.map((a) => (a.id === agent.id ? agent : a)) }
      }
      return { agentInstances: [...state.agentInstances, agent] }
    })
  },

  removeAgentInstance: (agentId) => {
    set((state) => ({
      agentInstances: state.agentInstances.filter((a) => a.id !== agentId),
    }))
  },

  addAgentMessage: (message) => {
    set((state) => ({ agentMessages: [...state.agentMessages, message].slice(-200) }))
  },

  setConnectionStatus: (status) => set({ connectionStatus: status }),

  // Memory
  loadMemoryStats: async (projectId) => {
    try {
      const api = useApi()
      const stats = await api.getMemoryStats(projectId)
      set({ memoryStats: stats })
    } catch (err) {
      console.error('Failed to load memory stats:', err)
    }
  },

  queryMemory: async (projectId, query) => {
    try {
      const api = useApi()
      const nodes = await api.queryMemory(projectId, query)
      set({ memoryNodes: nodes })
    } catch (err) {
      console.error('Failed to query memory:', err)
    }
  },

  remember: async (projectId, data) => {
    const api = useApi()
    const node = await api.remember(projectId, data)
    set((state) => ({ memoryNodes: [node, ...state.memoryNodes] }))
    return node
  },

  forget: async (projectId, nodeId) => {
    const api = useApi()
    await api.forget(projectId, nodeId)
    set((state) => ({ memoryNodes: state.memoryNodes.filter((n) => n.id !== nodeId) }))
  },

  compressAgentMemory: async (projectId, agentId) => {
    const api = useApi()
    const record = await api.compressAgentMemory(projectId, agentId)
    set((state) => ({ compressionRecords: [record, ...state.compressionRecords] }))
    return record
  },

  clearMemoryNodes: () => set({ memoryNodes: [] }),
}))
