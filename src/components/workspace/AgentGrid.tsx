import { useEffect, useRef, useCallback } from 'react'
import { useStore } from '@/store'
import { useWebSocket } from '@/hooks/useWebSocket'
import { AgentTerminal } from './AgentTerminal'
import { Plus, Radio } from 'lucide-react'
import type { WSMessage, AgentInstance } from '@/types'

interface AgentGridProps {
  projectId: string
  sendPtyInput: (agentId: string, data: string) => void
  sendPtyResize: (agentId: string, cols: number, rows: number) => void
}

export function AgentGrid({ projectId, sendPtyInput, sendPtyResize }: AgentGridProps) {
  const {
    roles,
    agentInstances,
    loadAgents,
    loadRoles,
    spawnAgent,
    stopAgent,
    broadcastToAgents,
    updateAgentInstance,
  } = useStore()
  const terminalRefs = useRef<Map<string, HTMLDivElement>>(new Map())

  useEffect(() => {
    loadRoles(projectId)
    loadAgents(projectId)
  }, [projectId, loadRoles, loadAgents])

  const handleMessage = useCallback(
    (msg: WSMessage) => {
      if (msg.type === 'agent:spawned') {
        updateAgentInstance(msg.payload as AgentInstance)
      } else if (msg.type === 'pty:output') {
        const { agentId, data } = msg.payload as { agentId: string; data: string }
        // Write to the xterm.js terminal via DOM ref
        const el = terminalRefs.current.get(agentId)
        if (el && (el as any).__ptyWrite) {
          (el as any).__ptyWrite(data)
        }
      } else if (msg.type === 'agent:stopped') {
        const { agentId } = msg.payload as { agentId: string }
        const agent = useStore.getState().agentInstances.find((a) => a.id === agentId)
        if (agent) {
          updateAgentInstance({ ...agent, status: 'stopped' })
        }
      }
    },
    [updateAgentInstance],
  )

  useWebSocket(projectId, handleMessage)

  const handleSpawn = async (roleId: string) => {
    try {
      await spawnAgent(projectId, roleId)
    } catch (err) {
      console.error('Failed to spawn agent:', err)
    }
  }

  const handleClose = async (agentId: string) => {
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

  const handleOutput = useCallback((_agentId: string, _data: string) => {
    // Output is handled via pty:output WebSocket message
  }, [])

  const runningCount = agentInstances.filter((a) => a.status === 'running').length

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="px-4 h-11 bg-[var(--color-bg-secondary)] border-b border-[var(--color-border)] flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold">Agent 工作区</span>
          <span className="text-[10px] text-[var(--color-text-secondary)]">
            {runningCount} running / {agentInstances.length} total
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleBroadcast}
            disabled={runningCount === 0}
            className="flex items-center gap-1 px-2.5 py-1 text-xs bg-[var(--color-bg-tertiary)] hover:bg-[var(--color-border)] disabled:opacity-40 rounded-lg transition-colors"
          >
            <Radio size={11} />
            广播
          </button>
          <select
            onChange={(e) => { if (e.target.value) handleSpawn(e.target.value); e.target.value = '' }}
            className="px-2.5 py-1 text-xs bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-white rounded-lg cursor-pointer"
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
      <div className="flex-1 overflow-auto p-2">
        {agentInstances.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2 h-full auto-rows-fr" style={{ minHeight: 'calc(100% - 8px)' }}>
            {agentInstances.map((agent) => (
              <div
                key={agent.id}
                ref={(el) => { if (el) terminalRefs.current.set(agent.id, el); else terminalRefs.current.delete(agent.id) }}
                className="min-h-[200px]"
              >
                <AgentTerminal
                  agent={agent}
                  onOutput={handleOutput}
                  onClose={handleClose}
                  sendPtyInput={sendPtyInput}
                  sendPtyResize={sendPtyResize}
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-full text-[var(--color-text-secondary)]">
            <Plus size={28} className="mb-2 opacity-30" />
            <p className="font-medium text-sm text-[var(--color-text-primary)]">暂无 Agent 实例</p>
            <p className="text-xs mt-1">点击右上角「+ 启动 Agent」创建</p>
          </div>
        )}
      </div>
    </div>
  )
}
