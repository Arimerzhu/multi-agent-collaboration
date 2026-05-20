import { v4 as uuid } from 'uuid'
import { ptyManager } from '../pty-manager.js'
import { broadcast } from '../ws-broadcast.js'
import {
  type JsonRpcRequest,
  type JsonRpcResponse,
  type ExecuteResult,
  type AgentCapabilities,
  AGENT_METHODS,
  RPC_ERRORS,
  createRequest,
  createSuccessResponse,
  createErrorResponse,
  parseRpcMessage,
} from './protocol.js'

export interface CliAgentConfig {
  id: string
  name: string
  command: string
  args: string[]
  cwd: string
  env?: Record<string, string>
  projectId: string
  timeoutMs: number
}

interface PendingRequest {
  resolve: (resp: JsonRpcResponse) => void
  timer: ReturnType<typeof setTimeout>
}

export class CliAdapter {
  private config: CliAgentConfig
  private ready = false
  private pendingRequests: Map<string, PendingRequest> = new Map()
  private outputBuffer = ''
  private capabilities: AgentCapabilities | null = null

  constructor(config: CliAgentConfig) {
    this.config = config
  }

  async start(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        ptyManager.spawn(
          this.config.id,
          this.config.command,
          this.config.args,
          {
            cwd: this.config.cwd,
            env: this.config.env,
            cols: 120,
            rows: 40,
          },
        )

        ptyManager.onData(this.config.id, (data: string) => {
          this.handleData(data)
        })

        ptyManager.onExit(this.config.id, (code: number) => {
          this.ready = false
          broadcast({
            type: 'agent:stopped',
            projectId: this.config.projectId,
            payload: { agentId: this.config.id, exitCode: code },
          })
          // Reject all pending requests
          for (const [id, pending] of this.pendingRequests) {
            clearTimeout(pending.timer)
            pending.resolve(createErrorResponse(id, RPC_ERRORS.AGENT_CRASHED))
          }
          this.pendingRequests.clear()
        })

        // Wait a bit for agent to initialize
        setTimeout(() => {
          this.ready = true
          resolve()
        }, 1500)
      } catch (err) {
        reject(err)
      }
    })
  }

  async stop(): Promise<void> {
    this.ready = false
    ptyManager.kill(this.config.id)
    for (const [id, pending] of this.pendingRequests) {
      clearTimeout(pending.timer)
      pending.resolve(createErrorResponse(id, RPC_ERRORS.AGENT_NOT_RUNNING))
    }
    this.pendingRequests.clear()
  }

  isReady(): boolean {
    return this.ready && ptyManager.has(this.config.id)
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

    const response = await this.sendRequest(request)
    if (response.error) {
      return {
        status: 'error',
        output: '',
        execution_time_ms: 0,
      }
    }
    return response.result as ExecuteResult
  }

  async getStatus(): Promise<{ status: string; uptime: number }> {
    if (!this.ready) return { status: 'stopped', uptime: 0 }
    return { status: 'running', uptime: Date.now() }
  }

  // ── Private ──

  private sendRequest(request: JsonRpcRequest): Promise<JsonRpcResponse> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pendingRequests.delete(request.id)
        resolve(createErrorResponse(request.id, RPC_ERRORS.AGENT_TIMEOUT))
      }, this.config.timeoutMs)

      this.pendingRequests.set(request.id, { resolve, timer })

      // Send via PTY stdin
      const line = JSON.stringify(request) + '\n'
      ptyManager.write(this.config.id, line)
    })
  }

  private handleData(data: string): void {
    this.outputBuffer += data

    // Try to extract complete JSON lines
    const lines = this.outputBuffer.split('\n')
    this.outputBuffer = lines.pop() ?? ''

    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue

      // Check for JSON-RPC response
      const response = this.tryParseResponse(trimmed)
      if (response) {
        const pending = this.pendingRequests.get(response.id)
        if (pending) {
          clearTimeout(pending.timer)
          this.pendingRequests.delete(response.id)
          pending.resolve(response)
        }
        continue
      }

      // Forward raw output to WebSocket
      broadcast({
        type: 'pty:output',
        projectId: this.config.projectId,
        payload: { agentId: this.config.id, data: trimmed + '\n' },
      })
    }
  }

  private tryParseResponse(data: string): JsonRpcResponse | null {
    try {
      const parsed = JSON.parse(data)
      if (parsed.jsonrpc === '2.0' && parsed.id !== undefined) {
        return parsed as JsonRpcResponse
      }
      return null
    } catch {
      return null
    }
  }
}

// ── Adapter registry ──
const adapters = new Map<string, CliAdapter>()

export function getCliAdapter(agentId: string): CliAdapter | undefined {
  return adapters.get(agentId)
}

export function registerCliAdapter(agentId: string, adapter: CliAdapter): void {
  adapters.set(agentId, adapter)
}

export function removeCliAdapter(agentId: string): void {
  adapters.delete(agentId)
}
