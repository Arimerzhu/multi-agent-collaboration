import { useParams } from 'react-router-dom'
import { useStore } from '@/store'
import { useCallback, useEffect } from 'react'
import { useWebSocket } from '@/hooks/useWebSocket'
import type { WSMessage, AgentInstance, AgentOutputLine } from '@/types'
import { RolePanel } from '@/components/role/RolePanel'
import { StrategyEditor } from '@/components/strategy/StrategyEditor'
import { OrchestrationView } from '@/components/orchestration/OrchestrationView'
import { FileBrowser } from '@/components/files/FileBrowser'
import { LogPanel } from '@/components/logs/LogPanel'
import { ChatPanel } from '@/components/chat/ChatPanel'
import { AgentGrid } from '@/components/agent/AgentGrid'
import { MemoryPanel } from '@/components/memory/MemoryPanel'
import { Target } from 'lucide-react'

export function ProjectView() {
  const { projectId } = useParams<{ projectId: string }>()
  const { activePanel, currentProject, loadRoles, loadStrategies, loadFiles } = useStore()

  useEffect(() => {
    if (!projectId) return
    loadRoles(projectId)
    loadStrategies(projectId)
    loadFiles(projectId)
  }, [projectId, loadRoles, loadStrategies, loadFiles])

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

  if (!projectId || !currentProject) {
    return (
      <div className="flex items-center justify-center h-full text-[var(--color-text-secondary)]">
        加载中...
      </div>
    )
  }

  const panels: Record<string, JSX.Element> = {
    roles: <RolePanel projectId={projectId} />,
    strategy: <StrategyEditor projectId={projectId} />,
    orchestration: <OrchestrationView projectId={projectId} />,
    files: <FileBrowser projectId={projectId} />,
    logs: <LogPanel />,
    chat: <ChatPanel projectId={projectId} />,
    agents: <AgentGrid projectId={projectId} />,
    memory: <MemoryPanel projectId={projectId} />,
  }

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <header className="px-6 h-14 flex items-center border-b border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)] flex-shrink-0 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-[var(--color-accent-light)] flex items-center justify-center">
            <Target size={16} className="text-[var(--color-accent)]" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-[var(--color-text-primary)]">{currentProject.name}</h1>
          </div>
        </div>
        {currentProject.goal && (
          <>
            <div className="h-6 w-px bg-[var(--color-border)] mx-4"></div>
            <span className="text-sm text-[var(--color-text-secondary)] truncate">
              {currentProject.goal}
            </span>
          </>
        )}
      </header>

      {/* Panel content */}
      <div className="flex-1 overflow-auto">
        {panels[activePanel] || panels.roles}
      </div>
    </div>
  )
}
