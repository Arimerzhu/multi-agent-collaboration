import { existsSync } from 'fs'
import { readFile, writeFile, mkdir } from 'fs/promises'
import { join } from 'path'
import { EventEmitter } from 'events'
import { v4 as uuid } from 'uuid'
import { broadcast } from '../ws-broadcast.js'
import {
  type JsonRpcRequest,
  type JsonRpcResponse,
  type ExecuteResult,
  type AgentCapabilities,
  AGENT_METHODS,
  RPC_ERRORS,
  createRequest,
  createErrorResponse,
} from './protocol.js'

export interface DesktopAgentConfig {
  id: string
  name: string
  httpEndpoint?: string       // HTTP API endpoint (e.g., http://localhost:9000/api)
  sharedDir?: string          // Shared directory for file-based communication
  projectId: string
  timeoutMs: number
  pollIntervalMs: number      // Polling interval for file-based mode
}

interface PendingRequest {
  resolve: (resp: JsonRpcResponse) => void
  timer: ReturnType<typeof setTimeout>
}

type CommMode = 'http' | 'file'

export class DesktopAdapter {
  private config: DesktopAgentConfig
  private mode: CommMode
  private emitter = new EventEmitter()
  private ready = false
  private pendingRequests: Map<string, PendingRequest> = new Map()
  private capabilities: AgentCapabilities | null = null
  private pollTimer: ReturnType<typeof setInterval> | null = null
  private responseDir: string

  constructor(config: DesktopAgentConfig) {
    this.config = config
    this.mode = config.httpEndpoint ? 'http' : 'file'
    this.responseDir = config.sharedDir
      ? join(config.sharedDir, 'responses')
      : join(process.cwd(), '.agent-responses', config.id)
  }

  async start(): Promise<void> {
    if (this.mode === 'file') {
      await this.ensureSharedDir()
      this.startPolling()
    }

    // Verify connectivity
    try {
      const healthy = await this.ping()
      this.ready = healthy
    } catch {
      this.ready = true // Allow starting even if ping fails
    }

    return Promise.resolve()
  }

  async stop(): Promise<void> {
    this.ready = false
    if (this.pollTimer) {
      clearInterval(this.pollTimer)
      this.pollTimer = null
    }
    for (const [id, pending] of this.pendingRequests) {
      clearTimeout(pending.timer)
      pending.resolve(createErrorResponse(id, RPC_ERRORS.AGENT_NOT_RUNNING))
    }
    this.pendingRequests.clear()
  }

  isReady(): boolean {
    return this.ready
  }

  getCapabilities(): AgentCapabilities | null {
    return this.capabilities
  }

  async execute(task: string, input?: Record<string, unknown>): Promise<ExecuteResult> {
    const id = uuid()
    const request = createRequest(id, AGENT_METHODS.EXECUTE, {
      task,
      input: input ?? {},
      metadata: { timestamp: Date.now(), priority: 'normal' },
    })

    if (this.mode === 'http') {
      return this.executeHttp(id, request)
    }
    return this.executeFile(id, request)
  }

  async ping(): Promise<boolean> {
    if (this.mode === 'http' && this.config.httpEndpoint) {
      try {
        const res = await fetch(`${this.config.httpEndpoint}/health`, {
          method: 'GET',
          signal: AbortSignal.timeout(3000),
        })
        return res.ok
      } catch {
        return false
      }
    }
    // File mode: check if shared dir exists
    return existsSync(this.config.sharedDir ?? '')
  }

  // ── HTTP Mode ──

  private async executeHttp(id: string, request: JsonRpcRequest): Promise<ExecuteResult> {
    const startTime = Date.now()
    try {
      const res = await fetch(`${this.config.httpEndpoint}/execute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
        signal: AbortSignal.timeout(this.config.timeoutMs),
      })

      if (!res.ok) {
        return { status: 'error', output: `HTTP ${res.status}`, execution_time_ms: Date.now() - startTime }
      }

      const response = await res.json() as JsonRpcResponse
      if (response.error) {
        return { status: 'error', output: response.error.message, execution_time_ms: Date.now() - startTime }
      }
      return (response.result as ExecuteResult) ?? { status: 'success', output: '', execution_time_ms: Date.now() - startTime }
    } catch (err) {
      return {
        status: 'error',
        output: err instanceof Error ? err.message : String(err),
        execution_time_ms: Date.now() - startTime,
      }
    }
  }

  // ── File-based Mode ──

  private async executeFile(id: string, request: JsonRpcRequest): Promise<ExecuteResult> {
    const startTime = Date.now()
    const requestFile = join(this.config.sharedDir ?? '', 'requests', `${id}.json`)
    const responseFile = join(this.responseDir, `${id}.json`)

    // Write request file
    await mkdir(join(this.config.sharedDir ?? '', 'requests'), { recursive: true })
    await writeFile(requestFile, JSON.stringify(request, null, 2), 'utf-8')

    // Wait for response file
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pendingRequests.delete(id)
        resolve({ status: 'error', output: 'Timeout waiting for desktop agent response', execution_time_ms: Date.now() - startTime })
      }, this.config.timeoutMs)

      this.pendingRequests.set(id, {
        resolve: (resp) => {
          clearTimeout(timer)
          if (resp.error) {
            resolve({ status: 'error', output: resp.error.message, execution_time_ms: Date.now() - startTime })
          } else {
            resolve((resp.result as ExecuteResult) ?? { status: 'success', output: '', execution_time_ms: Date.now() - startTime })
          }
        },
        timer,
      })
    })
  }

  private startPolling(): void {
    this.pollTimer = setInterval(async () => {
      try {
        const { readdir } = await import('fs/promises')
        if (!existsSync(this.responseDir)) return

        const files = await readdir(this.responseDir)
        for (const file of files) {
          if (!file.endsWith('.json')) continue
          const filePath = join(this.responseDir, file)
          try {
            const content = await readFile(filePath, 'utf-8')
            const response = JSON.parse(content) as JsonRpcResponse
            const pending = this.pendingRequests.get(response.id)
            if (pending) {
              clearTimeout(pending.timer)
              this.pendingRequests.delete(response.id)
              pending.resolve(response)
              // Clean up response file
              const { unlink } = await import('fs/promises')
              await unlink(filePath).catch(() => {})
            }
          } catch {
            // Skip malformed files
          }
        }
      } catch {
        // Directory might not exist yet
      }
    }, this.config.pollIntervalMs)
  }

  private async ensureSharedDir(): Promise<void> {
    if (this.config.sharedDir) {
      await mkdir(join(this.config.sharedDir, 'requests'), { recursive: true })
      await mkdir(this.responseDir, { recursive: true })
    }
  }
}

// ── Adapter registry ──
const adapters = new Map<string, DesktopAdapter>()

export function getDesktopAdapter(agentId: string): DesktopAdapter | undefined {
  return adapters.get(agentId)
}

export function registerDesktopAdapter(agentId: string, adapter: DesktopAdapter): void {
  adapters.set(agentId, adapter)
}

export function removeDesktopAdapter(agentId: string): void {
  adapters.delete(agentId)
}
