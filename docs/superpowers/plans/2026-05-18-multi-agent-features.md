# Multi-Agent Feature Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Agent lifecycle management, task orchestration (Coordinator mode), Agent terminal windows with grid layout, @agent command syntax, inter-agent messaging, and file change notifications to the existing multi-agent collaboration platform.

**Architecture:** Server-side AgentManager spawns AgentInstance objects (each backed by a Role config) and routes messages between them via a MessageBus. Frontend renders each agent as a terminal-style card in a responsive grid (new "集群" panel). ChatPanel gains `@agent <cmd>` syntax for direct agent commands. File change detection pushes `file:update` WebSocket events.

**Tech Stack:** React + Zustand + TypeScript (frontend), Express + WebSocket (server), existing JSON store

---

## File Structure

### New Files

| File | Responsibility |
|------|---------------|
| `src/components/agent/AgentTerminal.tsx` | Single agent terminal card: title bar + streaming output + status badge |
| `src/components/agent/AgentGrid.tsx` | Grid layout wrapper rendering N AgentTerminal cards |
| `server/src/services/agent-manager.ts` | Agent instance lifecycle: spawn, stop, list, send message, state tracking |
| `server/src/services/message-bus.ts` | Inter-agent message routing: unicast, broadcast, queue per agent |
| `server/src/services/file-watcher.ts` | Watch shared `.agents/` directory, push `file:update` on changes |
| `server/src/routes/agents.ts` | REST routes: spawn, stop, list, send message to agent |

### Modified Files

| File | Change |
|------|--------|
| `src/types/index.ts` | Add `AgentInstance`, `AgentMessage`, `AgentCommand` types + new WSMessage types |
| `server/src/types.ts` | Mirror new types |
| `src/store/index.ts` | Add `agentInstances`, `agentMessages` state + spawn/stop/send actions |
| `src/hooks/useApi.ts` | Add agent API methods |
| `src/components/chat/ChatPanel.tsx` | Add `@agent` command parsing, `help`/`status` shortcuts |
| `src/components/layout/Sidebar.tsx` | Add "集群" panel entry |
| `src/pages/ProjectView.tsx` | Register AgentGrid panel |
| `server/src/index.ts` | Mount agent routes, init file watcher |
| `server/src/services/ws-broadcast.ts` | Add `sendToClient` for targeted messages |

---

### Task 1: Shared Type Definitions

**Files:**
- Modify: `src/types/index.ts`
- Modify: `server/src/types.ts`

- [ ] **Step 1: Add new types to `src/types/index.ts`**

Append after the existing `ChatMessage` interface (line 139):

```typescript
// ============ Agent 实例 ============
export type AgentInstanceStatus = 'idle' | 'running' | 'stopped' | 'error'

export interface AgentInstance {
  id: string
  roleId: string
  roleName: string
  roleType: RoleType
  roleColor: string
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
  from: string  // agent id or 'human' or 'coordinator'
  to: string    // agent id or 'all'
  type: AgentMessageType
  content: string
  metadata?: Record<string, unknown>
}
```

- [ ] **Step 2: Add new WSMessage types**

In `src/types/index.ts`, update `WSMessageType` (line 117):

```typescript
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
```

- [ ] **Step 3: Mirror all new types to `server/src/types.ts`**

Copy the same type definitions and WSMessageType update into `server/src/types.ts`.

- [ ] **Step 4: Verify TypeScript compiles**

Run: `cd "E:\Project\多智能体协作（1）" && npx tsc --noEmit`
Expected: No type errors (existing code unchanged, only additions).

- [ ] **Step 5: Commit**

```bash
git add src/types/index.ts server/src/types.ts
git commit -m "feat(types): add AgentInstance, AgentMessage, AgentCommand types"
```

---

### Task 2: Message Bus Service

**Files:**
- Create: `server/src/services/message-bus.ts`

- [ ] **Step 1: Create message-bus.ts**

```typescript
import { v4 as uuid } from 'uuid'
import { broadcast } from './ws-broadcast.js'
import type { AgentMessage, WSMessage } from '../types.js'

type Listener = (message: AgentMessage) => void

class MessageBus {
  private listeners: Map<string, Listener[]> = new Map()
  private history: AgentMessage[] = []

  subscribe(agentId: string, listener: Listener): () => void {
    const existing = this.listeners.get(agentId) ?? []
    existing.push(listener)
    this.listeners.set(agentId, existing)
    return () => {
      const list = this.listeners.get(agentId) ?? []
      this.listeners.set(agentId, list.filter((l) => l !== listener))
    }
  }

  send(message: Omit<AgentMessage, 'id' | 'timestamp'>): AgentMessage {
    const full: AgentMessage = {
      ...message,
      id: uuid(),
      timestamp: new Date().toISOString(),
    }
    this.history.push(full)

    // Route to target(s)
    if (full.to === 'all') {
      this.listeners.forEach((list) => list.forEach((fn) => fn(full)))
    } else {
      const list = this.listeners.get(full.to) ?? []
      list.forEach((fn) => fn(full))
    }

    // Also broadcast via WebSocket to frontend
    broadcast({
      type: 'agent:message',
      projectId: '',
      payload: full,
    })

    return full
  }

  getHistory(limit = 50): AgentMessage[] {
    return this.history.slice(-limit)
  }

  clear(): void {
    this.history = []
    this.listeners.clear()
  }
}

// Singleton per project
const buses = new Map<string, MessageBus>()

export function getMessageBus(projectId: string): MessageBus {
  if (!buses.has(projectId)) {
    buses.set(projectId, new MessageBus())
  }
  return buses.get(projectId)!
}

export function removeMessageBus(projectId: string): void {
  buses.delete(projectId)
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `cd "E:\Project\多智能体协作（1）" && npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add server/src/services/message-bus.ts
git commit -m "feat(server): add MessageBus for inter-agent communication"
```

---

### Task 3: Agent Manager Service

**Files:**
- Create: `server/src/services/agent-manager.ts`

- [ ] **Step 1: Create agent-manager.ts**

```typescript
import { v4 as uuid } from 'uuid'
import { broadcast } from './ws-broadcast.js'
import { getMessageBus } from './message-bus.js'
import { getRandomMockResponse } from './agent-runner.js'
import * as store from './store.js'
import type { AgentInstance, AgentOutputLine, AgentMessage, Role } from '../types.js'

class AgentManager {
  private agents: Map<string, AgentInstance> = new Map()
  private projectId: string

  constructor(projectId: string) {
    this.projectId = projectId
  }

  async spawn(roleId: string, modelOverride?: string, projectPath?: string): Promise<AgentInstance> {
    const roles = await store.listRoles(this.projectId)
    const role = roles.find((r) => r.id === roleId)
    if (!role) throw new Error(`Role ${roleId} not found`)

    const agent: AgentInstance = {
      id: uuid(),
      roleId: role.id,
      roleName: role.name,
      roleType: role.type,
      roleColor: role.color,
      model: modelOverride ?? role.model,
      status: 'running',
      projectPath: projectPath ?? '',
      createdAt: new Date().toISOString(),
      lastActivity: new Date().toISOString(),
      outputLines: [],
    }

    this.agents.set(agent.id, agent)

    // Subscribe to message bus
    const bus = getMessageBus(this.projectId)
    bus.subscribe(agent.id, (msg) => this.handleIncomingMessage(agent.id, msg))

    // Add welcome output
    this.appendOutput(agent.id, 'system', `Agent [${role.name}] 已启动`)
    this.appendOutput(agent.id, 'system', `模型: ${agent.model}`)
    if (projectPath) {
      this.appendOutput(agent.id, 'system', `项目路径: ${projectPath}`)
    }

    broadcast({
      type: 'agent:spawned',
      projectId: this.projectId,
      payload: agent,
    })

    return agent
  }

  stop(agentId: string): void {
    const agent = this.agents.get(agentId)
    if (!agent) return

    agent.status = 'stopped'
    this.appendOutput(agentId, 'system', 'Agent 已停止')

    broadcast({
      type: 'agent:stopped',
      projectId: this.projectId,
      payload: { agentId },
    })
  }

  list(): AgentInstance[] {
    return Array.from(this.agents.values())
  }

  get(agentId: string): AgentInstance | undefined {
    return this.agents.get(agentId)
  }

  async sendCommand(agentId: string, command: string): Promise<void> {
    const agent = this.agents.get(agentId)
    if (!agent || agent.status !== 'running') {
      throw new Error(`Agent ${agentId} is not running`)
    }

    agent.lastActivity = new Date().toISOString()
    this.appendOutput(agentId, 'input', `> ${command}`)

    // Simulate processing
    setTimeout(() => {
      const response = getRandomMockResponse(agent.roleType)
      this.appendOutput(agentId, 'output', response)
    }, 500 + Math.random() * 1500)
  }

  broadcastToAll(message: string): void {
    const bus = getMessageBus(this.projectId)
    bus.send({
      from: 'coordinator',
      to: 'all',
      type: 'broadcast',
      content: message,
    })

    for (const agent of this.agents.values()) {
      if (agent.status === 'running') {
        this.appendOutput(agent.id, 'system', `[广播] ${message}`)
      }
    }
  }

  private handleIncomingMessage(agentId: string, message: AgentMessage): void {
    if (message.from === agentId) return // Ignore self
    this.appendOutput(agentId, 'system', `[消息 from ${message.from}] ${message.content}`)
  }

  private appendOutput(agentId: string, type: AgentOutputLine['type'], content: string): void {
    const agent = this.agents.get(agentId)
    if (!agent) return

    const line: AgentOutputLine = {
      id: uuid(),
      timestamp: new Date().toISOString(),
      type,
      content,
    }
    agent.outputLines.push(line)
    agent.lastActivity = line.timestamp

    // Keep last 200 lines
    if (agent.outputLines.length > 200) {
      agent.outputLines = agent.outputLines.slice(-200)
    }

    broadcast({
      type: 'agent:output-line',
      projectId: this.projectId,
      payload: { agentId, line },
    })
  }
}

// Singleton managers per project
const managers = new Map<string, AgentManager>()

export function getAgentManager(projectId: string): AgentManager {
  if (!managers.has(projectId)) {
    managers.set(projectId, new AgentManager(projectId))
  }
  return managers.get(projectId)!
}

export function removeAgentManager(projectId: string): void {
  managers.delete(projectId)
}
```

- [ ] **Step 2: Export `getRandomMockResponse` from agent-runner.ts**

In `server/src/services/agent-runner.ts`, change the `getRandomMockResponse` function (line 46) visibility from private to exported:

```typescript
export function getRandomMockResponse(roleType: string): string {
```

- [ ] **Step 3: Verify TypeScript compiles**

Run: `cd "E:\Project\多智能体协作（1）" && npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 4: Commit**

```bash
git add server/src/services/agent-manager.ts server/src/services/agent-runner.ts
git commit -m "feat(server): add AgentManager for agent lifecycle management"
```

---

### Task 4: Agent REST Routes

**Files:**
- Create: `server/src/routes/agents.ts`
- Modify: `server/src/index.ts`

- [ ] **Step 1: Create agents.ts routes**

```typescript
import { Router } from 'express'
import { getAgentManager } from '../services/agent-manager.js'
import { getMessageBus } from '../services/message-bus.js'

const router = Router({ mergeParams: true })

// List all agents for a project
router.get('/:projectId/agents', async (req, res) => {
  try {
    const manager = getAgentManager(req.params.projectId)
    res.json(manager.list())
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

// Spawn a new agent
router.post('/:projectId/agents/spawn', async (req, res) => {
  try {
    const { roleId, model, projectPath } = req.body
    if (!roleId) {
      res.status(400).json({ error: 'roleId is required' })
      return
    }
    const manager = getAgentManager(req.params.projectId)
    const agent = await manager.spawn(roleId, model, projectPath)
    res.status(201).json(agent)
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

// Stop an agent
router.post('/:projectId/agents/:agentId/stop', async (req, res) => {
  try {
    const manager = getAgentManager(req.params.projectId)
    manager.stop(req.params.agentId)
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

// Send command to an agent
router.post('/:projectId/agents/:agentId/command', async (req, res) => {
  try {
    const { command } = req.body
    if (!command) {
      res.status(400).json({ error: 'command is required' })
      return
    }
    const manager = getAgentManager(req.params.projectId)
    await manager.sendCommand(req.params.agentId, command)
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

// Broadcast message to all agents
router.post('/:projectId/agents/broadcast', async (req, res) => {
  try {
    const { message } = req.body
    if (!message) {
      res.status(400).json({ error: 'message is required' })
      return
    }
    const manager = getAgentManager(req.params.projectId)
    manager.broadcastToAll(message)
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

// Get message history
router.get('/:projectId/agents/messages', async (req, res) => {
  try {
    const bus = getMessageBus(req.params.projectId)
    res.json(bus.getHistory())
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

// Send message between agents
router.post('/:projectId/agents/message', async (req, res) => {
  try {
    const { from, to, type, content } = req.body
    const bus = getMessageBus(req.params.projectId)
    const msg = bus.send({ from, to, type: type ?? 'system', content })
    res.json(msg)
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

export default router
```

- [ ] **Step 2: Mount agent routes in server/src/index.ts**

In `server/src/index.ts`, add after line 5 (imports):

```typescript
import agentsRouter from './routes/agents.js'
```

Add after line 22 (existing route mounts):

```typescript
app.use('/api/projects', agentsRouter)
```

- [ ] **Step 3: Verify TypeScript compiles and server starts**

Run: `cd "E:\Project\多智能体协作（1）\server" && npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 4: Commit**

```bash
git add server/src/routes/agents.ts server/src/index.ts
git commit -m "feat(server): add agent CRUD and command REST routes"
```

---

### Task 5: File Watcher Service

**Files:**
- Create: `server/src/services/file-watcher.ts`
- Modify: `server/src/index.ts`

- [ ] **Step 1: Create file-watcher.ts**

```typescript
import { watch, type FSWatcher } from 'chokidar'
import { resolve } from 'path'
import { broadcast } from './ws-broadcast.js'

const watchers: Map<string, FSWatcher> = new Map()

export function startFileWatcher(projectId: string, projectPath: string): void {
  if (watchers.has(projectId)) return

  const watchPath = resolve(projectPath, '.agents')
  const watcher = watch(watchPath, {
    ignoreInitial: true,
    awaitWriteFinish: { stabilityThreshold: 300 },
  })

  watcher.on('change', (filePath) => {
    broadcast({
      type: 'file:update',
      projectId,
      payload: { action: 'change', path: filePath },
    })
  })

  watcher.on('add', (filePath) => {
    broadcast({
      type: 'file:update',
      projectId,
      payload: { action: 'add', path: filePath },
    })
  })

  watcher.on('unlink', (filePath) => {
    broadcast({
      type: 'file:update',
      projectId,
      payload: { action: 'remove', path: filePath },
    })
  })

  watchers.set(projectId, watcher)
}

export function stopFileWatcher(projectId: string): void {
  const watcher = watchers.get(projectId)
  if (watcher) {
    watcher.close()
    watchers.delete(projectId)
  }
}
```

- [ ] **Step 2: Install chokidar dependency**

Run: `cd "E:\Project\多智能体协作（1）\server" && npm install chokidar`
Expected: chokidar added to server/package.json.

- [ ] **Step 3: Init file watcher in server startup**

In `server/src/index.ts`, add after `initWebSocket(server)` (line 32):

```typescript
// Start file watchers for existing projects
import('./services/file-watcher.js').then(({ startFileWatcher }) => {
  import('./services/store.js').then(async (store) => {
    try {
      const projects = await store.listProjects()
      for (const project of projects) {
        startFileWatcher(project.id, `server/data/projects/${project.id}`)
      }
    } catch (e) {
      console.warn('[FileWatcher] Could not init watchers:', e)
    }
  })
})
```

- [ ] **Step 4: Verify TypeScript compiles**

Run: `cd "E:\Project\多智能体协作（1）\server" && npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 5: Commit**

```bash
git add server/src/services/file-watcher.ts server/src/index.ts server/package.json
git commit -m "feat(server): add file watcher for shared directory change notifications"
```

---

### Task 6: Frontend Store & API Updates

**Files:**
- Modify: `src/store/index.ts`
- Modify: `src/hooks/useApi.ts`

- [ ] **Step 1: Add agent API methods to useApi.ts**

In `src/hooks/useApi.ts`, add before the closing `}` of the return object (after line 61):

```typescript
    // Agents
    getAgents: (projectId: string) =>
      request<import('@/types').AgentInstance[]>(`/projects/${projectId}/agents`),
    spawnAgent: (projectId: string, data: { roleId: string; model?: string; projectPath?: string }) =>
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
    getAgentMessages: (projectId: string) =>
      request<import('@/types').AgentMessage[]>(`/projects/${projectId}/agents/messages`),
    sendAgentMessage: (projectId: string, data: { from: string; to: string; type: string; content: string }) =>
      request<import('@/types').AgentMessage>(`/projects/${projectId}/agents/message`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
```

- [ ] **Step 2: Add agent state to Zustand store**

In `src/store/index.ts`, add to imports (line 2):

```typescript
import type { Project, Role, Strategy, LogEntry, ChatMessage, AgentInstance, AgentOutputLine, AgentMessage } from '@/types'
```

Add to the `AppState` interface after `sharedFiles` (line 13):

```typescript
  // Agent instances
  agentInstances: AgentInstance[]
  agentMessages: AgentMessage[]
```

Add to the actions section after `loadFiles`:

```typescript
  // Agent actions
  loadAgents: (projectId: string) => Promise<void>
  spawnAgent: (projectId: string, roleId: string, model?: string, projectPath?: string) => Promise<AgentInstance>
  stopAgent: (projectId: string, agentId: string) => Promise<void>
  sendAgentCommand: (projectId: string, agentId: string, command: string) => Promise<void>
  broadcastToAgents: (projectId: string, message: string) => Promise<void>
  updateAgentOutput: (agentId: string, line: AgentOutputLine) => void
  updateAgentInstance: (agent: AgentInstance) => void
  removeAgentInstance: (agentId: string) => void
  addAgentMessage: (message: AgentMessage) => void
```

Add initial state values after `sharedFiles: []` (line 64):

```typescript
  agentInstances: [],
  agentMessages: [],
```

Add action implementations after the `loadFiles` action (before the closing `}))`):

```typescript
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

  spawnAgent: async (projectId, roleId, model, projectPath) => {
    const api = useApi()
    const agent = await api.spawnAgent(projectId, { roleId, model, projectPath })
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
```

- [ ] **Step 3: Verify TypeScript compiles**

Run: `cd "E:\Project\多智能体协作（1）" && npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 4: Commit**

```bash
git add src/hooks/useApi.ts src/store/index.ts
git commit -m "feat(store): add agent instance state management and API methods"
```

---

### Task 7: AgentTerminal Component

**Files:**
- Create: `src/components/agent/AgentTerminal.tsx`

- [ ] **Step 1: Create AgentTerminal.tsx**

```tsx
import { useState, useRef, useEffect } from 'react'
import { X, Minus, Send } from 'lucide-react'
import type { AgentInstance, AgentOutputLine } from '@/types'

interface AgentTerminalProps {
  agent: AgentInstance
  onCommand: (agentId: string, command: string) => void
  onStop: (agentId: string) => void
  onMinimize?: (agentId: string) => void
}

export function AgentTerminal({ agent, onCommand, onStop, onMinimize }: AgentTerminalProps) {
  const [input, setInput] = useState('')
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [agent.outputLines])

  const handleSend = () => {
    if (!input.trim() || agent.status !== 'running') return
    onCommand(agent.id, input.trim())
    setInput('')
  }

  const getLineColor = (type: AgentOutputLine['type']) => {
    switch (type) {
      case 'input': return 'text-[var(--color-accent)]'
      case 'error': return 'text-red-400'
      case 'system': return 'text-[var(--color-text-secondary)]'
      default: return 'text-emerald-300'
    }
  }

  const getStatusLabel = () => {
    switch (agent.status) {
      case 'running': return { text: 'running', bg: 'bg-emerald-500' }
      case 'stopped': return { text: 'stopped', bg: 'bg-[var(--color-text-secondary)]' }
      case 'error': return { text: 'error', bg: 'bg-red-500' }
      default: return { text: 'idle', bg: 'bg-[var(--color-border)]' }
    }
  }

  const status = getStatusLabel()

  return (
    <div className="flex flex-col rounded-xl overflow-hidden border border-[var(--color-border)] bg-[#1a1b26] shadow-lg h-full min-h-0">
      {/* Title bar */}
      <div className="flex items-center justify-between px-3 h-9 bg-[#24283b] border-b border-[var(--color-border)] flex-shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-2.5 h-2.5 rounded-full flex-shrink-0"
            style={{ backgroundColor: agent.roleColor }}
          />
          <span className="text-xs font-semibold text-[#c0caf5] truncate">
            {agent.roleName}
          </span>
          <span className="text-[10px] text-[#565f89] flex-shrink-0">
            ({agent.roleType})
          </span>
          <span className={`ml-1 px-1.5 py-0.5 text-[9px] font-mono rounded ${status.bg} text-white flex-shrink-0`}>
            {status.text}
          </span>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          {onMinimize && (
            <button
              onClick={() => onMinimize(agent.id)}
              className="p-1 hover:bg-[#414868] rounded transition-colors"
            >
              <Minus size={12} className="text-[#565f89]" />
            </button>
          )}
          <button
            onClick={() => onStop(agent.id)}
            className="p-1 hover:bg-red-900/50 rounded transition-colors"
          >
            <X size={12} className="text-[#565f89] hover:text-red-400" />
          </button>
        </div>
      </div>

      {/* Output area */}
      <div ref={scrollRef} className="flex-1 overflow-auto p-2 font-mono text-[11px] leading-[1.6] min-h-0">
        {agent.outputLines.map((line) => (
          <div key={line.id} className={getLineColor(line.type)}>
            {line.type === 'input' ? (
              <span>
                <span className="text-[#565f89]">{new Date(line.timestamp).toLocaleTimeString()} </span>
                {line.content}
              </span>
            ) : (
              <span>
                <span className="text-[#565f89]">{new Date(line.timestamp).toLocaleTimeString()} </span>
                {line.type === 'system' && <span className="text-[#7aa2f7]">[sys] </span>}
                {line.type === 'error' && <span className="text-red-400">[err] </span>}
                {line.content}
              </span>
            )}
          </div>
        ))}

        {agent.outputLines.length === 0 && (
          <div className="text-[#565f89] text-center py-4">
            等待命令...
          </div>
        )}
      </div>

      {/* Input area */}
      {agent.status === 'running' && (
        <div className="flex items-center gap-1.5 px-2 py-1.5 bg-[#24283b] border-t border-[var(--color-border)] flex-shrink-0">
          <span className="text-[#7aa2f7] text-xs font-mono flex-shrink-0">&gt;</span>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder="输入命令..."
            className="flex-1 bg-transparent text-[11px] text-[#c0caf5] font-mono outline-none placeholder:text-[#565f89]"
          />
          <button
            onClick={handleSend}
            disabled={!input.trim()}
            className="p-1 hover:bg-[#414868] disabled:opacity-30 rounded transition-colors"
          >
            <Send size={12} className="text-[#7aa2f7]" />
          </button>
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `cd "E:\Project\多智能体协作（1）" && npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/agent/AgentTerminal.tsx
git commit -m "feat(ui): add AgentTerminal component with terminal-style output"
```

---

### Task 8: AgentGrid Component

**Files:**
- Create: `src/components/agent/AgentGrid.tsx`

- [ ] **Step 1: Create AgentGrid.tsx**

```tsx
import { useEffect, useCallback } from 'react'
import { useStore } from '@/store'
import { useWebSocket } from '@/hooks/useWebSocket'
import { AgentTerminal } from './AgentTerminal'
import { Plus, Radio } from 'lucide-react'
import type { WSMessage, AgentInstance, AgentOutputLine } from '@/types'

interface AgentGridProps {
  projectId: string
}

export function AgentGrid({ projectId }: AgentGridProps) {
  const {
    roles,
    agentInstances,
    loadAgents,
    loadRoles,
    spawnAgent,
    stopAgent,
    sendAgentCommand,
    broadcastToAgents,
    updateAgentOutput,
    updateAgentInstance,
  } = useStore()

  useEffect(() => {
    loadRoles(projectId)
    loadAgents(projectId)
  }, [projectId, loadRoles, loadAgents])

  const handleMessage = useCallback(
    (msg: WSMessage) => {
      if (msg.type === 'agent:spawned') {
        updateAgentInstance(msg.payload as AgentInstance)
      } else if (msg.type === 'agent:output-line') {
        const { agentId, line } = msg.payload as { agentId: string; line: AgentOutputLine }
        updateAgentOutput(agentId, line)
      } else if (msg.type === 'agent:stopped') {
        const { agentId } = msg.payload as { agentId: string }
        updateAgentInstance({
          ...agentInstances.find((a) => a.id === agentId)!,
          status: 'stopped',
        } as AgentInstance)
      }
    },
    [agentInstances, updateAgentOutput, updateAgentInstance],
  )

  useWebSocket(projectId, handleMessage)

  const handleSpawn = async (roleId: string) => {
    try {
      await spawnAgent(projectId, roleId)
    } catch (err) {
      console.error('Failed to spawn agent:', err)
    }
  }

  const handleCommand = async (agentId: string, command: string) => {
    try {
      await sendAgentCommand(projectId, agentId, command)
    } catch (err) {
      console.error('Failed to send command:', err)
    }
  }

  const handleStop = async (agentId: string) => {
    try {
      await stopAgent(projectId, agentId)
    } catch (err) {
      console.error('Failed to stop agent:', err)
    }
  }

  const handleBroadcast = async () => {
    const message = prompt('广播消息给所有 Agent:')
    if (message) {
      await broadcastToAgents(projectId, message)
    }
  }

  const runningCount = agentInstances.filter((a) => a.status === 'running').length

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="px-5 h-12 bg-[var(--color-bg-secondary)] border-b border-[var(--color-border)] flex items-center justify-between flex-shrink-0">
        <div>
          <h2 className="text-sm font-semibold">Agent 集群</h2>
          <p className="text-[10px] text-[var(--color-text-secondary)]">
            {runningCount} 个运行中 / 共 {agentInstances.length} 个实例
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleBroadcast}
            disabled={runningCount === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-[var(--color-bg-tertiary)] hover:bg-[var(--color-border)] disabled:opacity-40 rounded-lg transition-colors"
          >
            <Radio size={12} />
            广播
          </button>
          <select
            onChange={(e) => { if (e.target.value) handleSpawn(e.target.value); e.target.value = '' }}
            className="px-3 py-1.5 text-xs bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-white rounded-lg cursor-pointer"
            defaultValue=""
          >
            <option value="" disabled>+ 启动 Agent</option>
            {roles.map((role) => (
              <option key={role.id} value={role.id}>
                {role.name} ({role.type})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Grid */}
      <div className="flex-1 overflow-auto p-3">
        {agentInstances.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 h-full auto-rows-fr">
            {agentInstances.map((agent) => (
              <AgentTerminal
                key={agent.id}
                agent={agent}
                onCommand={handleCommand}
                onStop={handleStop}
              />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-full text-[var(--color-text-secondary)]">
            <Plus size={32} className="mb-3 opacity-30" />
            <p className="font-medium text-[var(--color-text-primary)]">暂无 Agent 实例</p>
            <p className="text-sm mt-1">点击右上角「+ 启动 Agent」创建</p>
          </div>
        )}
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `cd "E:\Project\多智能体协作（1）" && npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/agent/AgentGrid.tsx
git commit -m "feat(ui): add AgentGrid with responsive 3-column layout"
```

---

### Task 9: Register AgentGrid as Sidebar Panel

**Files:**
- Modify: `src/components/layout/Sidebar.tsx`
- Modify: `src/pages/ProjectView.tsx`

- [ ] **Step 1: Add "集群" to sidebar nav**

In `src/components/layout/Sidebar.tsx`, add import (after line 11):

```typescript
import { Network } from 'lucide-react'
```

Add to `projectPanels` array (after the `chat` entry, line 32):

```typescript
  { id: 'agents', label: '集群', icon: Network },
```

- [ ] **Step 2: Register AgentGrid in ProjectView**

In `src/pages/ProjectView.tsx`, add import (after line 9):

```typescript
import { AgentGrid } from '@/components/agent/AgentGrid'
```

Add to `panels` object (after the `chat` entry, line 37):

```typescript
    agents: <AgentGrid projectId={projectId} />,
```

- [ ] **Step 3: Update activePanel type**

In `src/store/index.ts`, update the `activePanel` type (line 16):

```typescript
  activePanel: 'roles' | 'strategy' | 'orchestration' | 'files' | 'logs' | 'chat' | 'agents'
```

- [ ] **Step 4: Verify TypeScript compiles**

Run: `cd "E:\Project\多智能体协作（1）" && npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 5: Commit**

```bash
git add src/components/layout/Sidebar.tsx src/pages/ProjectView.tsx src/store/index.ts
git commit -m "feat(ui): register AgentGrid as '集群' panel in sidebar"
```

---

### Task 10: Enhanced ChatPanel with @agent Commands

**Files:**
- Modify: `src/components/chat/ChatPanel.tsx`

- [ ] **Step 1: Rewrite ChatPanel with command parsing**

Replace the full content of `src/components/chat/ChatPanel.tsx`:

```tsx
import { useState, useRef, useEffect, useCallback } from 'react'
import { useStore } from '@/store'
import { useWebSocket } from '@/hooks/useWebSocket'
import { v4 as uuid } from 'uuid'
import { Send, HelpCircle, Activity } from 'lucide-react'
import type { ChatMessage, WSMessage, AgentMessage } from '@/types'

interface ChatPanelProps {
  projectId: string
}

export function ChatPanel({ projectId }: ChatPanelProps) {
  const {
    chatMessages,
    addChatMessage,
    roles,
    agentInstances,
    sendAgentCommand,
    broadcastToAgents,
    addAgentMessage,
  } = useStore()
  const [input, setInput] = useState('')
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [chatMessages])

  const handleMessage = useCallback(
    (msg: WSMessage) => {
      if (msg.type === 'agent:message') {
        const agentMsg = msg.payload as AgentMessage
        addAgentMessage(agentMsg)
        // Show agent responses in chat
        if (agentMsg.from !== 'human') {
          const agent = agentInstances.find((a) => a.id === agentMsg.from)
          addChatMessage({
            id: uuid(),
            timestamp: new Date().toISOString(),
            sender: 'agent',
            roleId: agentMsg.from,
            roleName: agent?.roleName ?? agentMsg.from,
            content: agentMsg.content,
          })
        }
      }
    },
    [agentInstances, addAgentMessage, addChatMessage],
  )

  useWebSocket(projectId, handleMessage)

  const handleSend = async () => {
    if (!input.trim()) return
    const text = input.trim()
    setInput('')

    // Parse commands
    if (text.startsWith('@agent ')) {
      await handleAgentCommand(text.slice(7).trim())
      return
    }
    if (text === 'help') {
      showHelp()
      return
    }
    if (text === 'status') {
      showStatus()
      return
    }

    // Normal message
    addChatMessage({
      id: uuid(),
      timestamp: new Date().toISOString(),
      sender: 'human',
      content: text,
    })

    // Forward to coordinator if exists
    const coordinator = agentInstances.find((a) => a.roleType === 'custom' && a.roleName.includes('指挥'))
    if (coordinator) {
      try {
        await sendAgentCommand(projectId, coordinator.id, text)
      } catch { /* no coordinator running */ }
    }
  }

  const handleAgentCommand = async (raw: string) => {
    const spaceIdx = raw.indexOf(' ')
    const agentName = spaceIdx > 0 ? raw.slice(0, spaceIdx) : raw
    const command = spaceIdx > 0 ? raw.slice(spaceIdx + 1) : ''

    // Find agent by name or id
    const agent = agentInstances.find(
      (a) =>
        a.roleName.toLowerCase().includes(agentName.toLowerCase()) ||
        a.id.startsWith(agentName) ||
        a.roleType === agentName,
    )

    if (!agent) {
      addChatMessage({
        id: uuid(),
        timestamp: new Date().toISOString(),
        sender: 'agent',
        roleName: 'system',
        content: `未找到匹配的 Agent: "${agentName}"。运行中的 Agent: ${agentInstances
          .filter((a) => a.status === 'running')
          .map((a) => a.roleName)
          .join(', ') || '无'}`,
      })
      return
    }

    if (!command) {
      addChatMessage({
        id: uuid(),
        timestamp: new Date().toISOString(),
        sender: 'human',
        content: `@${agent.roleName} (查看状态)`,
      })
      addChatMessage({
        id: uuid(),
        timestamp: new Date().toISOString(),
        sender: 'agent',
        roleId: agent.id,
        roleName: agent.roleName,
        content: `状态: ${agent.status}\n模型: ${agent.model}\n最近活动: ${new Date(agent.lastActivity).toLocaleString()}\n输出行数: ${agent.outputLines.length}`,
      })
      return
    }

    addChatMessage({
      id: uuid(),
      timestamp: new Date().toISOString(),
      sender: 'human',
      content: `@${agent.roleName} ${command}`,
    })

    try {
      await sendAgentCommand(projectId, agent.id, command)
    } catch (err) {
      addChatMessage({
        id: uuid(),
        timestamp: new Date().toISOString(),
        sender: 'agent',
        roleName: 'system',
        content: `发送失败: ${err instanceof Error ? err.message : String(err)}`,
      })
    }
  }

  const showHelp = () => {
    addChatMessage({
      id: uuid(),
      timestamp: new Date().toISOString(),
      sender: 'human',
      content: 'help',
    })
    addChatMessage({
      id: uuid(),
      timestamp: new Date().toISOString(),
      sender: 'agent',
      roleName: 'system',
      content: [
        '可用指令:',
        '  @agent <名称> <命令>  — 向指定 Agent 发送命令',
        '  @agent <名称>          — 查看 Agent 状态',
        '  help                   — 显示此帮助',
        '  status                 — 显示所有 Agent 状态',
        '',
        'Agent 名称支持模糊匹配（角色名、类型名、ID前缀）',
      ].join('\n'),
    })
  }

  const showStatus = () => {
    addChatMessage({
      id: uuid(),
      timestamp: new Date().toISOString(),
      sender: 'human',
      content: 'status',
    })

    if (agentInstances.length === 0) {
      addChatMessage({
        id: uuid(),
        timestamp: new Date().toISOString(),
        sender: 'agent',
        roleName: 'system',
        content: '当前没有运行中的 Agent 实例。请先在「集群」面板启动。',
      })
      return
    }

    const lines = agentInstances.map(
      (a) => `  ${a.status === 'running' ? '●' : '○'} ${a.roleName} (${a.roleType}) — ${a.status} — ${a.model}`,
    )
    addChatMessage({
      id: uuid(),
      timestamp: new Date().toISOString(),
      sender: 'agent',
      roleName: 'system',
      content: `Agent 状态 (${agentInstances.length} 个):\n${lines.join('\n')}`,
    })
  }

  const getRoleColor = (roleId?: string) => {
    if (!roleId) return 'var(--color-text-primary)'
    return roles.find((r) => r.id === roleId)?.color ?? 'var(--color-text-primary)'
  }

  return (
    <div className="h-full flex flex-col">
      <div className="px-5 h-12 bg-[var(--color-bg-secondary)] border-b border-[var(--color-border)] flex items-center flex-shrink-0">
        <div>
          <h2 className="text-sm font-semibold">Command Center</h2>
          <p className="text-[10px] text-[var(--color-text-secondary)]">
            输入指令与 Agent 交互 | @agent 指定目标 | help 查看帮助
          </p>
        </div>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-auto p-3 space-y-2">
        {chatMessages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.sender === 'human' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[70%] rounded-xl px-3 py-2 ${
                msg.sender === 'human'
                  ? 'bg-[var(--color-accent)] text-white'
                  : 'bg-[var(--color-bg-secondary)] border border-[var(--color-border)]'
              }`}
            >
              {msg.sender === 'agent' && msg.roleName && (
                <div
                  className="text-xs font-medium mb-1"
                  style={{ color: getRoleColor(msg.roleId) }}
                >
                  {msg.roleName}
                </div>
              )}
              <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
              <div className="text-[10px] opacity-50 mt-1 text-right">
                {new Date(msg.timestamp).toLocaleTimeString()}
              </div>
            </div>
          </div>
        ))}

        {chatMessages.length === 0 && (
          <div className="text-center py-20 text-[var(--color-text-secondary)]">
            <Activity size={24} className="mx-auto mb-2 opacity-30" />
            <p className="font-medium text-[var(--color-text-primary)]">Command Center</p>
            <p className="text-sm mt-1">输入指令与 Agent 交互</p>
            <p className="text-xs mt-2 opacity-60">@agent 前端-dev 优化登录页面 | help</p>
          </div>
        )}
      </div>

      {/* Input */}
      <div className="p-3 bg-[var(--color-bg-secondary)] border-t border-[var(--color-border)]">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder="输入指令，如: @agent 前端-dev 优化登录页面"
            className="flex-1 px-3 py-2 bg-white border border-[var(--color-border)] rounded-lg text-sm focus:border-[var(--color-accent)] transition-colors"
          />
          <button
            onClick={handleSend}
            disabled={!input.trim()}
            className="px-3 py-2 bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] disabled:opacity-40 text-white rounded-lg transition-colors"
          >
            <Send size={18} />
          </button>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `cd "E:\Project\多智能体协作（1）" && npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/chat/ChatPanel.tsx
git commit -m "feat(chat): add @agent command syntax, help, status to Command Center"
```

---

### Task 11: WebSocket Handler Updates for Agent Events

**Files:**
- Modify: `src/pages/ProjectView.tsx`

- [ ] **Step 1: Add WebSocket handler for agent events in ProjectView**

In `src/pages/ProjectView.tsx`, add imports (after line 3):

```typescript
import { useCallback } from 'react'
import { useWebSocket } from '@/hooks/useWebSocket'
import type { WSMessage, AgentInstance, AgentOutputLine } from '@/types'
```

Add after the `useEffect` block (after line 21):

```typescript
  const handleWsMessage = useCallback(
    (msg: WSMessage) => {
      if (msg.type === 'agent:spawned') {
        useStore.getState().updateAgentInstance(msg.payload as AgentInstance)
      } else if (msg.type === 'agent:output-line') {
        const { agentId, line } = msg.payload as { agentId: string; line: AgentOutputLine }
        useStore.getState().updateAgentOutput(agentId, line)
      } else if (msg.type === 'agent:stopped') {
        const { agentId } = msg.payload as { agentId: string }
        const agent = useStore.getState().agentInstances.find((a) => a.id === agentId)
        if (agent) {
          useStore.getState().updateAgentInstance({ ...agent, status: 'stopped' })
        }
      }
    },
    [],
  )

  useWebSocket(projectId ?? null, handleWsMessage)
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `cd "E:\Project\多智能体协作（1）" && npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add src/pages/ProjectView.tsx
git commit -m "feat(ws): handle agent WebSocket events in ProjectView"
```

---

### Task 12: End-to-End Verification

- [ ] **Step 1: Start the server**

Run: `cd "E:\Project\多智能体协作（1）\server" && npm run dev`
Expected: Server starts on port 3001, WebSocket on ws://localhost:3001/ws.

- [ ] **Step 2: Start the frontend**

Run: `cd "E:\Project\多智能体协作（1）" && npm run dev`
Expected: Vite dev server starts on port 5173.

- [ ] **Step 3: Manual test — Agent spawn**

1. Open browser to http://localhost:5173
2. Open a project
3. Navigate to "集群" panel in sidebar
4. Click "+ 启动 Agent", select a role
5. Verify: AgentTerminal card appears with welcome messages
6. Verify: Status badge shows "running"

- [ ] **Step 4: Manual test — Agent command**

1. In the AgentTerminal input, type a command and press Enter
2. Verify: Command appears as green input line
3. Verify: Mock response appears after ~1-2 seconds

- [ ] **Step 5: Manual test — @agent commands in ChatPanel**

1. Navigate to "对话" panel
2. Type `status` and press Enter
3. Verify: System message shows all agent statuses
4. Type `@agent <role-name> hello` and press Enter
5. Verify: Command is sent to matching agent
6. Type `help` and press Enter
7. Verify: Help text is displayed

- [ ] **Step 6: Manual test — Agent stop**

1. Go back to "集群" panel
2. Click the X button on a running agent
3. Verify: Status changes to "stopped", input area disappears

- [ ] **Step 7: Verify no TypeScript errors**

Run: `cd "E:\Project\多智能体协作（1）" && npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 8: Final commit**

```bash
git add -A
git commit -m "feat: complete multi-agent features - spawn, terminal grid, @agent commands, message bus"
```
