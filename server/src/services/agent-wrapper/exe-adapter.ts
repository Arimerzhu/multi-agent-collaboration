import { spawn, type ChildProcess } from 'child_process'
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
  createSuccessResponse,
  createErrorResponse,
} from './protocol.js'

export interface ExeAgentConfig {
  id: string
  name: string
  executable: string        // .exe 路径
  args: string[]
  cwd: string
  env?: Record<string, string>
  projectId: string
  timeoutMs: number
  useStdio: boolean         // true = JSON-RPC via stdio, false = fire-and-forget
}

interface PendingRequest {
  resolve: (resp: JsonRpcResponse) => void
  timer: ReturnType<typeof setTimeout>
}

export class ExeAdapter {
  private config: ExeAgentConfig
  private process: ChildProcess | null = null
  private emitter = new EventEmitter()
  private ready = false
  private pendingRequests: Map<string, PendingRequest> = new Map()
  private outputBuffer = ''
  private capabilities: AgentCapabilities | null = null

  constructor(config: ExeAgentConfig) {
    this.config = config
  }

  async start(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        this.process = spawn(this.config.executable, this.config.args, {
          cwd: this.config.cwd,
          env: { ...process.env, ...this.config.env } as Record<string, string>,
          stdio: this.config.useStdio ? ['pipe', 'pipe', 'pipe'] : 'ignore',
          windowsHide: true,  // Don't show console window for GUI apps
        })

        if (this.config.useStdio && this.process.stdout) {
          this.process.stdout.on('data', (data: Buffer) => {
            this.handleData(data.toString())
          })

          this.process.stderr?.on('data', (data: Buffer) => {
            this.emitter.emit('data', data.toString())
          })
        }

        this.process.on('error', (err) => {
          this.ready = false
          this.emitter.emit('error', err)
          reject(err)
        })

        this.process.on('exit', (code) => {
          this.ready = false
          this.emitter.emit('exit', code ?? 0)
          broadcast({
            type: 'agent:stopped',
            projectId: this.config.projectId,
            payload: { agentId: this.config.id, exitCode: code ?? 0 },
          })
          for (const [id, pending] of this.pendingRequests) {
            clearTimeout(pending.timer)
            pending.resolve(createErrorResponse(id, RPC_ERRORS.AGENT_CRASHED))
          }
          this.pendingRequests.clear()
        })

        // Mark ready after spawn
        setTimeout(() => {
          this.ready = true
          resolve()
        }, 500)
      } catch (err) {
        reject(err)
      }
    })
  }

  async stop(): Promise<void> {
    this.ready = false
    if (this.process) {
      this.process.kill()
      this.process = null
    }
    for (const [id, pending] of this.pendingRequests) {
      clearTimeout(pending.timer)
      pending.resolve(createErrorResponse(id, RPC_ERRORS.AGENT_NOT_RUNNING))
    }
    this.pendingRequests.clear()
  }

  isReady(): boolean {
    return this.ready && this.process !== null && !this.process.killed
  }

  getCapabilities(): AgentCapabilities | null {
    return this.capabilities
  }

  async execute(task: string, input?: Record<string, unknown>): Promise<ExecuteResult> {
    if (!this.config.useStdio) {
      // Fire-and-forget mode: spawn a new process per task
      return this.executeFireAndForget(task, input)
    }

    const id = uuid()
    const request = createRequest(id, AGENT_METHODS.EXECUTE, {
      task,
      input: input ?? {},
      metadata: { timestamp: Date.now(), priority: 'normal' },
    })

    const response = await this.sendRequest(request)
    if (response.error) {
      return { status: 'error', output: '', execution_time_ms: 0 }
    }
    return response.result as ExecuteResult
  }

  onData(callback: (data: string) => void): void {
    this.emitter.on('data', callback)
  }

  onExit(callback: (code: number) => void): void {
    this.emitter.on('exit', callback)
  }

  // ── Private ──

  private sendRequest(request: JsonRpcRequest): Promise<JsonRpcResponse> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pendingRequests.delete(request.id)
        resolve(createErrorResponse(request.id, RPC_ERRORS.AGENT_TIMEOUT))
      }, this.config.timeoutMs)

      this.pendingRequests.set(request.id, { resolve, timer })

      if (this.process?.stdin) {
        const line = JSON.stringify(request) + '\n'
        this.process.stdin.write(line)
      } else {
        this.pendingRequests.delete(request.id)
        clearTimeout(timer)
        resolve(createErrorResponse(request.id, RPC_ERRORS.AGENT_NOT_RUNNING))
      }
    })
  }

  private executeFireAndForget(task: string, input?: Record<string, unknown>): Promise<ExecuteResult> {
    return new Promise((resolve) => {
      const startTime = Date.now()
      const args = [...this.config.args, '--task', task]
      if (input) {
        args.push('--input', JSON.stringify(input))
      }

      const child = spawn(this.config.executable, args, {
        cwd: this.config.cwd,
        env: { ...process.env, ...this.config.env } as Record<string, string>,
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      })

      let stdout = ''
      let stderr = ''

      child.stdout?.on('data', (data: Buffer) => {
        const text = data.toString()
        stdout += text
        broadcast({
          type: 'pty:output',
          projectId: this.config.projectId,
          payload: { agentId: this.config.id, data: text },
        })
      })

      child.stderr?.on('data', (data: Buffer) => {
        stderr += data.toString()
      })

      const timer = setTimeout(() => {
        child.kill()
        resolve({
          status: 'error',
          output: stdout,
          execution_time_ms: Date.now() - startTime,
        })
      }, this.config.timeoutMs)

      child.on('exit', (code) => {
        clearTimeout(timer)
        resolve({
          status: code === 0 ? 'success' : 'error',
          output: stdout,
          execution_time_ms: Date.now() - startTime,
        })
      })

      child.on('error', () => {
        clearTimeout(timer)
        resolve({
          status: 'error',
          output: stderr,
          execution_time_ms: Date.now() - startTime,
        })
      })
    })
  }

  private handleData(data: string): void {
    this.outputBuffer += data
    const lines = this.outputBuffer.split('\n')
    this.outputBuffer = lines.pop() ?? ''

    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue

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
const adapters = new Map<string, ExeAdapter>()

export function getExeAdapter(agentId: string): ExeAdapter | undefined {
  return adapters.get(agentId)
}

export function registerExeAdapter(agentId: string, adapter: ExeAdapter): void {
  adapters.set(agentId, adapter)
}

export function removeExeAdapter(agentId: string): void {
  adapters.delete(agentId)
}
