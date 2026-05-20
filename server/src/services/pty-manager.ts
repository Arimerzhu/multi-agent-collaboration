import { spawn, type ChildProcess } from 'child_process'
import { EventEmitter } from 'events'

let ptyModule: typeof import('node-pty') | null = null
let useNodePty = false

// Try to load node-pty, fall back to child_process.spawn
try {
  ptyModule = await import('node-pty')
  useNodePty = true
  console.log('[PtyManager] Using node-pty for PTY support')
} catch {
  console.warn('[PtyManager] node-pty not available, falling back to child_process.spawn')
}

interface PtyInstance {
  id: string
  process: ChildProcess | null
  pty: import('node-pty').IPty | null
  emitter: EventEmitter
  cols: number
  rows: number
}

class PtyManager {
  private instances: Map<string, PtyInstance> = new Map()

  spawn(
    id: string,
    command: string,
    args: string[],
    options: { cwd?: string; env?: Record<string, string>; cols?: number; rows?: number },
  ): void {
    if (this.instances.has(id)) {
      this.kill(id)
    }

    const cols = options.cols ?? 80
    const rows = options.rows ?? 24
    const emitter = new EventEmitter()

    if (useNodePty && ptyModule) {
      const ptyProcess = ptyModule.spawn(command, args, {
        name: 'xterm-256color',
        cols,
        rows,
        cwd: options.cwd,
        env: { ...process.env, ...options.env } as Record<string, string>,
      })

      const instance: PtyInstance = { id, process: null, pty: ptyProcess, emitter, cols, rows }
      this.instances.set(id, instance)

      ptyProcess.onData((data: string) => {
        emitter.emit('data', data)
      })

      ptyProcess.onExit(({ exitCode }) => {
        emitter.emit('exit', exitCode)
        this.instances.delete(id)
      })
    } else {
      const child = spawn(command, args, {
        cwd: options.cwd,
        env: { ...process.env, ...options.env },
        stdio: ['pipe', 'pipe', 'pipe'],
        shell: false,
      })

      const instance: PtyInstance = { id, process: child, pty: null, emitter, cols, rows }
      this.instances.set(id, instance)

      child.stdout?.on('data', (data: Buffer) => {
        emitter.emit('data', data.toString())
      })

      child.stderr?.on('data', (data: Buffer) => {
        emitter.emit('data', data.toString())
      })

      child.on('exit', (code) => {
        emitter.emit('exit', code ?? 0)
        this.instances.delete(id)
      })

      child.on('error', (err) => {
        emitter.emit('data', `\r\n[Error] ${err.message}\r\n`)
        emitter.emit('exit', 1)
        this.instances.delete(id)
      })
    }
  }

  write(id: string, data: string): void {
    const instance = this.instances.get(id)
    if (!instance) return

    if (instance.pty) {
      instance.pty.write(data)
    } else if (instance.process?.stdin) {
      instance.process.stdin.write(data)
    }
  }

  resize(id: string, cols: number, rows: number): void {
    const instance = this.instances.get(id)
    if (!instance) return

    instance.cols = cols
    instance.rows = rows

    if (instance.pty) {
      instance.pty.resize(cols, rows)
    }
  }

  kill(id: string): void {
    const instance = this.instances.get(id)
    if (!instance) return

    if (instance.pty) {
      instance.pty.kill()
    } else if (instance.process) {
      instance.process.kill()
    }

    this.instances.delete(id)
  }

  onData(id: string, callback: (data: string) => void): void {
    const instance = this.instances.get(id)
    if (!instance) return
    instance.emitter.on('data', callback)
  }

  onExit(id: string, callback: (code: number) => void): void {
    const instance = this.instances.get(id)
    if (!instance) return
    instance.emitter.on('exit', callback)
  }

  has(id: string): boolean {
    return this.instances.has(id)
  }

  list(): string[] {
    return Array.from(this.instances.keys())
  }
}

// Singleton
export const ptyManager = new PtyManager()
