import { useEffect, useRef, useCallback } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { WebLinksAddon } from '@xterm/addon-web-links'
import '@xterm/xterm/css/xterm.css'
import { X } from 'lucide-react'
import type { AgentInstance } from '@/types'

interface AgentTerminalProps {
  agent: AgentInstance
  onOutput: (agentId: string, data: string) => void
  onClose: (agentId: string) => void
  sendPtyInput: (agentId: string, data: string) => void
  sendPtyResize: (agentId: string, cols: number, rows: number) => void
}

export function AgentTerminal({ agent, onOutput: _onOutput, onClose, sendPtyInput, sendPtyResize }: AgentTerminalProps) {
  const terminalRef = useRef<HTMLDivElement>(null)
  const xtermRef = useRef<Terminal | null>(null)
  const fitAddonRef = useRef<FitAddon | null>(null)
  useEffect(() => {
    if (!terminalRef.current) return

    const terminal = new Terminal({
      fontSize: 13,
      fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', Consolas, monospace",
      theme: {
        background: '#1a1b26',
        foreground: '#c0caf5',
        cursor: '#c0caf5',
        cursorAccent: '#1a1b26',
        selectionBackground: 'rgba(22, 93, 255, 0.3)',
        black: '#15161e',
        red: '#f7768e',
        green: '#9ece6a',
        yellow: '#e0af68',
        blue: '#7aa2f7',
        magenta: '#bb9af7',
        cyan: '#7dcfff',
        white: '#a9b1d6',
        brightBlack: '#414868',
        brightRed: '#f7768e',
        brightGreen: '#9ece6a',
        brightYellow: '#e0af68',
        brightBlue: '#7aa2f7',
        brightMagenta: '#bb9af7',
        brightCyan: '#7dcfff',
        brightWhite: '#c0caf5',
      },
      cursorBlink: true,
      scrollback: 5000,
      allowProposedApi: true,
    })

    const fitAddon = new FitAddon()
    const webLinksAddon = new WebLinksAddon()

    terminal.loadAddon(fitAddon)
    terminal.loadAddon(webLinksAddon)
    terminal.open(terminalRef.current)

    fitAddon.fit()
    xtermRef.current = terminal
    fitAddonRef.current = fitAddon

    // Send initial resize
    sendPtyResize(agent.id, terminal.cols, terminal.rows)

    // Forward keystrokes to PTY
    terminal.onData((data: string) => {
      sendPtyInput(agent.id, data)
    })

    // ResizeObserver for auto-fit
    const resizeObserver = new ResizeObserver(() => {
      fitAddon.fit()
      sendPtyResize(agent.id, terminal.cols, terminal.rows)
    })
    resizeObserver.observe(terminalRef.current)

    return () => {
      resizeObserver.disconnect()
      terminal.dispose()
      xtermRef.current = null
      fitAddonRef.current = null
    }
  }, [agent.id]) // Only re-create on agent ID change

  // Handle PTY output - called from parent via ref or effect
  const writeData = useCallback((data: string) => {
    if (xtermRef.current) {
      xtermRef.current.write(data)
    }
  }, [])

  // Expose writeData via onOutput callback registration
  useEffect(() => {
    // Register this terminal's write function
    const handler = (data: string) => writeData(data)
    // Store handler reference on the agent ID for parent to call
    const el = terminalRef.current
    if (el) {
      (el as any).__ptyWrite = handler
    }
    return () => {
      if (el) {
        delete (el as any).__ptyWrite
      }
    }
  }, [writeData])

  const getStatusColor = () => {
    switch (agent.status) {
      case 'running': return 'bg-emerald-500'
      case 'stopped': return 'bg-[var(--color-text-secondary)]'
      case 'error': return 'bg-red-500'
      default: return 'bg-[var(--color-border)]'
    }
  }

  const getStatusLabel = () => {
    switch (agent.status) {
      case 'running': return 'running'
      case 'stopped': return 'stopped'
      case 'error': return 'error'
      default: return 'idle'
    }
  }

  return (
    <div className="flex flex-col rounded-xl overflow-hidden border border-[var(--color-border)] shadow-lg h-full min-h-0">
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
          <span className={`ml-1 px-1.5 py-0.5 text-[9px] font-mono rounded ${getStatusColor()} text-white flex-shrink-0`}>
            {getStatusLabel()}
          </span>
          <span className="text-[10px] text-[#565f89] ml-1 flex-shrink-0">
            {agent.model}
          </span>
        </div>
        <button
          onClick={() => onClose(agent.id)}
          className="p-1 hover:bg-red-900/50 rounded transition-colors"
        >
          <X size={12} className="text-[#565f89] hover:text-red-400" />
        </button>
      </div>

      {/* Terminal container */}
      <div ref={terminalRef} className="xterm-container flex-1 min-h-0 bg-[#1a1b26]" />
    </div>
  )
}
