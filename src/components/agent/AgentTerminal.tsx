import { useState, useRef, useEffect } from 'react'
import { X, Minus, Send } from 'lucide-react'
import type { AgentInstance, AgentOutputLine, AgentType } from '@/types'

const AGENT_TYPE_COLORS: Record<AgentType, { name: string; icon: string; color: string }> = {
  claude: { name: 'Claude', icon: 'C', color: '#3b82f6' },
  codex: { name: 'CodeX', icon: 'X', color: '#8b5cf6' },
  solo: { name: 'Solo', icon: 'S', color: '#10b981' },
  wukong: { name: '悟空', icon: '悟', color: '#f59e0b' },
  custom: { name: '自定义', icon: '自', color: '#6b7280' },
}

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
      case 'input': return 'text-orange-400'
      case 'error': return 'text-red-400'
      case 'system': return 'text-[#565f89]'
      default: return 'text-emerald-300'
    }
  }

  const getStatusLabel = () => {
    switch (agent.status) {
      case 'running': return { text: 'running', bg: 'bg-emerald-500' }
      case 'stopped': return { text: 'stopped', bg: 'bg-[#565f89]' }
      case 'error': return { text: 'error', bg: 'bg-red-500' }
      default: return { text: 'idle', bg: 'bg-[#414868]' }
    }
  }

  const agentTypeInfo = AGENT_TYPE_COLORS[agent.agentType || 'claude']
  const status = getStatusLabel()

  return (
    <div className="flex flex-col rounded-xl overflow-hidden border border-[#24283b] bg-[#1a1b26] shadow-lg h-full min-h-0">
      {/* Title bar */}
      <div className="flex items-center justify-between px-3 h-9 bg-[#24283b] border-b border-[#414868] flex-shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-2.5 h-2.5 rounded-full flex-shrink-0"
            style={{ backgroundColor: agent.roleColor }}
          />
          <div className="flex items-center gap-1 min-w-0">
            <span 
              className="w-4.5 h-4.5 rounded flex items-center justify-center text-white text-[8px] font-medium flex-shrink-0"
              style={{ backgroundColor: agentTypeInfo.color }}
            >
              {agentTypeInfo.icon}
            </span>
            <span className="text-xs font-semibold text-[#c0caf5] truncate">
              {agent.roleName}
            </span>
          </div>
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
                {line.type === 'system' && <span className="text-[#7aa2f7]">[sys]</span>}
                {line.type === 'error' && <span className="text-red-400">[err]</span>}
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
        <div className="flex items-center gap-1.5 px-2 py-1.5 bg-[#24283b] border-t border-[#414868] flex-shrink-0">
          <span className="text-orange-400 text-xs font-mono flex-shrink-0">&gt;</span>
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
            <Send size={12} className="text-orange-400" />
          </button>
        </div>
      )}
    </div>
  )
}
