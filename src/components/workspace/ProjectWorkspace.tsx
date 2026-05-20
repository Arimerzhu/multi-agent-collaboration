import { useWebSocket } from '@/hooks/useWebSocket'
import { useStore } from '@/store'
import { AgentGrid } from './AgentGrid'
import { CommandCenter } from './CommandCenter'
import type { WSMessage, AgentInstance } from '@/types'
import { useCallback } from 'react'

interface ProjectWorkspaceProps {
  projectId: string
}

export function ProjectWorkspace({ projectId }: ProjectWorkspaceProps) {
  const { updateAgentInstance } = useStore()
  const { sendPtyInput, sendPtyResize } = useWebSocket(projectId)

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
      }
    },
    [updateAgentInstance],
  )

  useWebSocket(projectId, handleMessage)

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
