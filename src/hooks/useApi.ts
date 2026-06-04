const BASE_URL = '/api'

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  })

  if (!res.ok) {
    const error = await res.json().catch(() => ({ error: res.statusText }))
    throw new Error(error.error || `HTTP ${res.status}`)
  }

  if (res.status === 204) return undefined as T
  return res.json()
}

export function useApi() {
  return {
    // Projects
    getProjects: () => request<import('@/types').Project[]>('/projects'),
    getProject: (id: string) => request<import('@/types').Project>(`/projects/${id}`),
    createProject: (data: { name: string; goal: string }) =>
      request<import('@/types').Project>('/projects', { method: 'POST', body: JSON.stringify(data) }),
    updateProject: (id: string, data: Partial<import('@/types').Project>) =>
      request<import('@/types').Project>(`/projects/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    deleteProject: (id: string) =>
      request<void>(`/projects/${id}`, { method: 'DELETE' }),

    // Roles
    getRoles: (projectId: string) =>
      request<import('@/types').Role[]>(`/projects/${projectId}/roles`),
    createRole: (projectId: string, data: Partial<import('@/types').Role>) =>
      request<import('@/types').Role>(`/projects/${projectId}/roles`, { method: 'POST', body: JSON.stringify(data) }),
    updateRole: (projectId: string, roleId: string, data: Partial<import('@/types').Role>) =>
      request<import('@/types').Role>(`/projects/${projectId}/roles/${roleId}`, { method: 'PUT', body: JSON.stringify(data) }),
    deleteRole: (projectId: string, roleId: string) =>
      request<void>(`/projects/${projectId}/roles/${roleId}`, { method: 'DELETE' }),

    // Strategies
    getStrategies: (projectId: string) =>
      request<import('@/types').Strategy[]>(`/projects/${projectId}/strategies`),
    getPresets: () =>
      request<import('@/types').Strategy[]>('/strategies/presets/list'),
    createStrategy: (projectId: string, data: Partial<import('@/types').Strategy>) =>
      request<import('@/types').Strategy>(`/projects/${projectId}/strategies`, { method: 'POST', body: JSON.stringify(data) }),
    updateStrategy: (projectId: string, strategyId: string, data: Partial<import('@/types').Strategy>) =>
      request<import('@/types').Strategy>(`/projects/${projectId}/strategies/${strategyId}`, { method: 'PUT', body: JSON.stringify(data) }),
    deleteStrategy: (projectId: string, strategyId: string) =>
      request<void>(`/projects/${projectId}/strategies/${strategyId}`, { method: 'DELETE' }),

    // Files
    getFiles: (projectId: string) =>
      request<string[]>(`/projects/${projectId}/files`),
    getFile: (projectId: string, filename: string) =>
      request<{ name: string; content: string }>(`/projects/${projectId}/files/${filename}`),
    putFile: (projectId: string, filename: string, content: string) =>
      request<{ name: string; content: string }>(`/projects/${projectId}/files/${filename}`, {
        method: 'PUT',
        body: JSON.stringify({ content }),
      }),

    // Agents
    getAgents: (projectId: string) =>
      request<import('@/types').AgentInstance[]>(`/projects/${projectId}/agents`),
    spawnAgent: (projectId: string, data: { roleId: string; model?: string; projectPath?: string; agentType?: import('@/types').AgentType }) =>
      request<import('@/types').AgentInstance>(`/projects/${projectId}/agents/spawn`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    stopAgent: (projectId: string, agentId: string) =>
      request<void>(`/projects/${projectId}/agents/${agentId}/stop`, { method: 'POST' }),
    sendAgentCommand: (projectId: string, agentId: string, command: string) =>
      request<void>(`/projects/${projectId}/agents/${agentId}/command`, {
        method: 'POST',
        body: JSON.stringify({ command }),
      }),
    broadcastToAgents: (projectId: string, message: string) =>
      request<void>(`/projects/${projectId}/agents/broadcast`, {
        method: 'POST',
        body: JSON.stringify({ message }),
      }),
    resizeAgentTerminal: (projectId: string, agentId: string, cols: number, rows: number) =>
      request<void>(`/projects/${projectId}/agents/${agentId}/resize`, {
        method: 'POST',
        body: JSON.stringify({ cols, rows }),
      }),
    getAgentMessages: (projectId: string) =>
      request<import('@/types').AgentMessage[]>(`/projects/${projectId}/agents/messages`),
    sendAgentMessage: (projectId: string, data: { from: string; to: string; type: string; content: string }) =>
      request<import('@/types').AgentMessage>(`/projects/${projectId}/agents/message`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    // Workflows
    startWorkflow: (projectId: string, workflowId: string, humanInput?: string) =>
      request<import('@/types').ExecutionRun>(`/projects/${projectId}/workflows/${workflowId}/execute`, {
        method: 'POST',
        body: JSON.stringify({ humanInput }),
      }),
    analyzeTask: (projectId: string, taskDescription: string) =>
      request<{ taskType: string; complexity: string; estimatedSteps: number; requiredRoles: string[]; suggestedStrategy: string }>(
        `/projects/${projectId}/workflows/analyze-task`,
        { method: 'POST', body: JSON.stringify({ taskDescription }) },
      ),
    generateStrategy: (projectId: string, taskDescription: string) =>
      request<import('@/types').Strategy>(`/projects/${projectId}/workflows/generate-strategy`, {
        method: 'POST',
        body: JSON.stringify({ taskDescription }),
      }),
    executeTask: (projectId: string, taskDescription: string) =>
      request<{
        analysis: { taskType: string; complexity: string; estimatedSteps: number; requiredRoles: string[]; suggestedStrategy: string }
        strategyId: string
        execution: import('@/types').ExecutionRun
      }>(`/projects/${projectId}/workflows/execute-task`, {
        method: 'POST',
        body: JSON.stringify({ taskDescription }),
      }),

    // Memory
    getMemoryStats: (projectId: string) =>
      request<import('@/types').MemoryStats>(`/projects/${projectId}/memory/stats`),
    queryMemory: (projectId: string, query: Record<string, string | number>) => {
      const params = new URLSearchParams()
      for (const [k, v] of Object.entries(query)) params.set(k, String(v))
      return request<import('@/types').MemoryNode[]>(`/projects/${projectId}/memory/query?${params}`)
    },
    remember: (projectId: string, data: { level: string; type: string; content: string; agentId?: string; workflowId?: string; executionId?: string }) =>
      request<import('@/types').MemoryNode>(`/projects/${projectId}/memory/remember`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    forget: (projectId: string, nodeId: string) =>
      request<void>(`/projects/${projectId}/memory/${nodeId}`, { method: 'DELETE' }),
    getAgentContext: (projectId: string, agentId: string, maxTokens?: number) =>
      request<{ context: string }>(`/projects/${projectId}/memory/agents/${agentId}/context?maxTokens=${maxTokens || 4096}`),
    compressAgentMemory: (projectId: string, agentId: string) =>
      request<import('@/types').CompressionRecord>(`/projects/${projectId}/memory/agents/${agentId}/compress`, { method: 'POST' }),
    setAgentPreference: (projectId: string, agentId: string, key: string, value: string) =>
      request<void>(`/projects/${projectId}/memory/agents/${agentId}/preference`, {
        method: 'POST',
        body: JSON.stringify({ key, value }),
      }),
    extractMemory: (projectId: string, data: { agentId: string; executionId: string; logs: Array<{ level: string; content: string; timestamp: string }> }) =>
      request<import('@/types').MemoryNode[]>(`/projects/${projectId}/memory/extract`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  }
}
