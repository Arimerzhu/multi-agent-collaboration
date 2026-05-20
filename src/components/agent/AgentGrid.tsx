import { useEffect, useCallback, useState } from 'react'
import { useStore } from '@/store'
import { useWebSocket } from '@/hooks/useWebSocket'
import { AgentTerminal } from './AgentTerminal'
import { Plus, Radio } from 'lucide-react'
import type { WSMessage, AgentInstance, AgentOutputLine, AgentType } from '@/types'

const AGENT_TYPES: { type: AgentType; name: string; icon: string; color: string; description: string }[] = [
  { type: 'claude', name: 'Claude', icon: 'C', color: '#3b82f6', description: 'Claude 智能体' },
  { type: 'codex', name: 'CodeX', icon: 'X', color: '#8b5cf6', description: '代码专用智能体' },
  { type: 'solo', name: 'Solo', icon: 'S', color: '#10b981', description: '独立运行智能体' },
  { type: 'wukong', name: '悟空', icon: '悟', color: '#f59e0b', description: '本地悟空智能体' },
  { type: 'custom', name: '自定义', icon: '自', color: '#6b7280', description: '自定义智能体' },
]

interface AgentGridProps {
  projectId: string
}

export function AgentGrid({ projectId }: AgentGridProps) {
  const {
    roles,
    agentInstances,
    loadAgents,
    loadRoles,
    spawnAgent,
    stopAgent,
    sendAgentCommand,
    broadcastToAgents,
    updateAgentOutput,
    updateAgentInstance,
  } = useStore()

  const [selectedAgentType, setSelectedAgentType] = useState<AgentType>('claude')
  const [showAgentSelector, setShowAgentSelector] = useState(false)

  useEffect(() => {
    loadRoles(projectId)
    loadAgents(projectId)
  }, [projectId, loadRoles, loadAgents])

  const handleMessage = useCallback(
    (msg: WSMessage) => {
      if (msg.type === 'agent:spawned') {
        updateAgentInstance(msg.payload as AgentInstance)
      } else if (msg.type === 'agent:output-line') {
        const { agentId, line } = msg.payload as { agentId: string; line: AgentOutputLine }
        updateAgentOutput(agentId, line)
      } else if (msg.type === 'agent:stopped') {
        const { agentId } = msg.payload as { agentId: string }
        const agent = useStore.getState().agentInstances.find((a) => a.id === agentId)
        if (agent) {
          updateAgentInstance({ ...agent, status: 'stopped' })
        }
      }
    },
    [updateAgentOutput, updateAgentInstance],
  )

  useWebSocket(projectId, handleMessage)

  const handleSpawn = async (roleId: string) => {
    try {
      await spawnAgent(projectId, roleId, undefined, undefined, selectedAgentType)
      setShowAgentSelector(false)
    } catch (err) {
      console.error('Failed to spawn agent:', err)
    }
  }

  const handleCommand = async (agentId: string, command: string) => {
    try {
      await sendAgentCommand(projectId, agentId, command)
    } catch (err) {
      console.error('Failed to send command:', err)
    }
  }

  const handleStop = async (agentId: string) => {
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

  const runningCount = agentInstances.filter((a) => a.status === 'running').length

  const currentAgentTypeInfo = AGENT_TYPES.find(t => t.type === selectedAgentType)

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="px-5 h-12 bg-[var(--color-bg-secondary)] border-b border-[var(--color-border)] flex items-center justify-between flex-shrink-0">
        <div>
          <h2 className="text-sm font-semibold">Agent 集群</h2>
          <p className="text-[10px] text-[var(--color-text-secondary)]">
            {runningCount} 个运行中 / 共 {agentInstances.length} 个实例
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleBroadcast}
            disabled={runningCount === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-[var(--color-bg-tertiary)] hover:bg-[var(--color-border)] disabled:opacity-40 rounded-lg transition-colors"
          >
            <Radio size={12} />
            广播
          </button>
          
          {/* Agent Type Selector */}
          <div className="relative">
            <button
              onClick={() => setShowAgentSelector(!showAgentSelector)}
              className="flex items-center gap-2 px-3 py-1.5 text-xs bg-white border border-[var(--color-border)] hover:border-orange-300 rounded-lg transition-colors"
            >
              <span 
                className="w-5 h-5 rounded flex items-center justify-center text-white text-xs font-medium"
                style={{ backgroundColor: currentAgentTypeInfo?.color }}
              >
                {currentAgentTypeInfo?.icon}
              </span>
              {currentAgentTypeInfo?.name}
              <span className="text-[var(--color-text-tertiary)]">▼</span>
            </button>
            
            {showAgentSelector && (
              <div className="absolute right-0 top-full mt-1 w-56 bg-white border border-[var(--color-border)] rounded-lg shadow-lg z-10 p-2">
                <p className="text-xs text-[var(--color-text-secondary)] mb-2 px-1">选择智能体类型</p>
                {AGENT_TYPES.map((type) => (
                  <button
                    key={type.type}
                    onClick={() => setSelectedAgentType(type.type)}
                    className={`w-full flex items-center gap-3 px-2 py-2 rounded-md text-left transition-colors ${
                      selectedAgentType === type.type 
                        ? 'bg-orange-50 text-orange-700' 
                        : 'hover:bg-[var(--color-bg-tertiary)]'
                    }`}
                  >
                    <span 
                      className="w-6 h-6 rounded flex items-center justify-center text-white text-sm font-medium"
                      style={{ backgroundColor: type.color }}
                    >
                      {type.icon}
                    </span>
                    <div>
                      <p className="text-sm font-medium">{type.name}</p>
                      <p className="text-xs text-[var(--color-text-secondary)]">{type.description}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
          
          {/* Role Selector */}
          <select
            onChange={(e) => { if (e.target.value) handleSpawn(e.target.value); e.target.value = '' }}
            className="px-3 py-1.5 text-xs bg-gradient-to-r from-orange-500 to-red-500 hover:from-orange-600 hover:to-red-600 text-white rounded-lg cursor-pointer transition-all"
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
      <div className="flex-1 overflow-auto p-3">
        {agentInstances.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 h-full auto-rows-fr">
            {agentInstances.map((agent) => (
              <AgentTerminal
                key={agent.id}
                agent={agent}
                onCommand={handleCommand}
                onStop={handleStop}
              />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-full text-[var(--color-text-secondary)]">
            <Plus size={32} className="mb-3 opacity-30" />
            <p className="font-medium text-[var(--color-text-primary)]">暂无 Agent 实例</p>
            <p className="text-sm mt-1">选择智能体类型，点击「+ 启动 Agent」创建</p>
          </div>
        )}
      </div>
    </div>
  )
}
