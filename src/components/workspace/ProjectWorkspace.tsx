import { useWebSocket } from '@/hooks/useWebSocket'
import { useStore } from '@/store'
import { AgentGrid } from './AgentGrid'
import { CommandCenter } from './CommandCenter'
import type { WSMessage, AgentInstance } from '@/types'
import { useCallback, useEffect } from 'react'

interface ProjectWorkspaceProps {
  projectId: string
}

export function ProjectWorkspace({ projectId }: ProjectWorkspaceProps) {
  const { updateAgentInstance, updateAgentOutput } = useStore()
  
  const handleMessage = useCallback(
    (msg: WSMessage) => {
      if (msg.type === 'agent:spawned') {
        updateAgentInstance(msg.payload as AgentInstance)
      } else if (msg.type === 'agent:stopped') {
        const { agentId } = msg.payload as { agentId: string }
        const agent = useStore.getState().agentInstances.find((a) => a.id === agentId)
        if (agent) {
          updateAgentInstance({ ...agent, status: 'stopped' })
        }
      } else if (msg.type === 'agent:output-line') {
        const { agentId, line } = msg.payload as { agentId: string; line: { id: string; timestamp: string; type: 'input' | 'output' | 'system' | 'error'; content: string } }
        updateAgentOutput(agentId, line)
      }
    },
    [updateAgentInstance, updateAgentOutput],
  )

  const { sendPtyInput, sendPtyResize, reconnect, reconnectCount } = useWebSocket(projectId, handleMessage)

  // Expose reconnect function and count for TopNavbar
  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).__wsReconnect = reconnect
      ;(window as any).__wsReconnectCount = reconnectCount
    }
  }, [reconnect, reconnectCount])

  return (
    <div className="flex-1 flex min-h-0">
      {/* Left: Agent Grid */}
      <div className="flex-1 min-w-0 border-r border-[var(--color-border-subtle)]">
        <AgentGrid
          projectId={projectId}
          sendPtyInput={sendPtyInput}
          sendPtyResize={sendPtyResize}
        />
      </div>

      {/* Right: Command Center */}
      <div className="w-[380px] flex-shrink-0">
        <CommandCenter projectId={projectId} />
      </div>
    </div>
  )
}
