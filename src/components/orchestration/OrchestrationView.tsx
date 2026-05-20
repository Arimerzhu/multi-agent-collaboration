import { useStore } from '@/store'
import { useState, useCallback } from 'react'
import { useWebSocket } from '@/hooks/useWebSocket'
import { Play, Square } from 'lucide-react'
import type { AgentState, WSMessage, LogEntry } from '@/types'

interface OrchestrationViewProps {
  projectId: string
}

export function OrchestrationView({ projectId }: OrchestrationViewProps) {
  const { roles, strategies, logs, appendLog, clearLogs } = useStore()
  const [agentStates, setAgentStates] = useState<Record<string, AgentState>>({})
  const [isRunning, setIsRunning] = useState(false)
  const [selectedStrategy, setSelectedStrategy] = useState<string>('')

  const handleMessage = useCallback(
    (msg: WSMessage) => {
      if (msg.type === 'agent:state') {
        const state = msg.payload as AgentState
        setAgentStates((prev) => ({ ...prev, [state.roleId]: state }))
      } else if (msg.type === 'log:append') {
        const log = msg.payload as LogEntry
        appendLog(log)
      } else if (msg.type === 'execution:status') {
        const { status } = msg.payload as { status: string }
        if (status === 'completed' || status === 'failed') {
          setIsRunning(false)
        }
      }
    },
    [appendLog],
  )

  useWebSocket(projectId, handleMessage)

  const handleStart = async () => {
    if (!selectedStrategy) return

    clearLogs()
    setIsRunning(true)

    const states: Record<string, AgentState> = {}
    roles.forEach((role) => {
      states[role.id] = {
        roleId: role.id,
        status: 'idle',
        lastOutput: '',
        context: [],
      }
    })
    setAgentStates(states)

    try {
      await fetch(`/api/projects/${projectId}/execute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ strategyId: selectedStrategy }),
      })
    } catch (err) {
      console.error('Failed to start execution:', err)
      setIsRunning(false)
    }
  }

  const handleStop = () => {
    setIsRunning(false)
  }

  const getStatusColor = (status: AgentState['status']) => {
    switch (status) {
      case 'thinking': return 'bg-amber-500'
      case 'acting': return 'bg-emerald-500'
      case 'waiting': return 'bg-sky-500'
      case 'done': return 'bg-[var(--color-text-secondary)]'
      default: return 'bg-[var(--color-border)]'
    }
  }

  const getStatusLabel = (status: AgentState['status']) => {
    switch (status) {
      case 'thinking': return '思考中'
      case 'acting': return '执行中'
      case 'waiting': return '等待中'
      case 'done': return '完成'
      default: return '空闲'
    }
  }

  return (
    <div className="p-5 h-full flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-base font-semibold">任务编排</h2>
          <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
            启动策略执行，监控智能体状态
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={selectedStrategy}
            onChange={(e) => setSelectedStrategy(e.target.value)}
            className="px-3 py-2 bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] rounded-xl text-sm focus:border-[var(--color-accent)] transition-colors"
          >
            <option value="">选择策略...</option>
            {strategies.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          {!isRunning ? (
            <button
              onClick={handleStart}
              disabled={!selectedStrategy}
              className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white rounded-xl text-sm font-medium transition-colors"
            >
              <Play size={14} />
              启动
            </button>
          ) : (
            <button
              onClick={handleStop}
              className="flex items-center gap-1.5 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-sm font-medium transition-colors"
            >
              <Square size={14} />
              停止
            </button>
          )}
        </div>
      </div>

      {/* Agent state cards */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 mb-4">
        {roles.map((role) => {
          const state = agentStates[role.id]
          return (
            <div
              key={role.id}
              className="p-3 bg-[var(--color-bg-secondary)] rounded-xl border border-[var(--color-border)]"
            >
              <div className="flex items-center gap-3 mb-3">
                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: role.color }} />
                <span className="font-medium text-sm">{role.name}</span>
                {state && (
                  <span className="ml-auto px-2 py-0.5 text-xs rounded-lg flex items-center gap-1.5 bg-[var(--color-bg-tertiary)]">
                    <span className={`w-2 h-2 rounded-full ${getStatusColor(state.status)}`} />
                    {getStatusLabel(state.status)}
                  </span>
                )}
              </div>

              {state?.lastOutput && (
                <p className="text-xs text-[var(--color-text-secondary)] line-clamp-3 font-mono bg-[var(--color-bg-tertiary)] p-2.5 rounded-xl">
                  {state.lastOutput}
                </p>
              )}
            </div>
          )
        })}

        {roles.length === 0 && (
          <div className="col-span-full text-center py-12 text-[var(--color-text-secondary)]">
            请先在角色面板中添加角色
          </div>
        )}
      </div>

      {/* Recent logs */}
      <div className="flex-1 overflow-auto">
        <h3 className="text-sm font-medium text-[var(--color-text-secondary)] mb-2">
          执行日志
        </h3>
        <div className="space-y-1">
          {logs.slice(-30).map((log) => (
            <div
              key={log.id}
              className="flex items-start gap-2 px-3 py-1.5 hover:bg-[var(--color-bg-secondary)] rounded-lg text-xs"
            >
              <span className="text-[10px] text-[var(--color-text-secondary)] font-mono mt-0.5 flex-shrink-0 w-16">
                {new Date(log.timestamp).toLocaleTimeString()}
              </span>
              <span
                className="px-1.5 py-0.5 rounded-md text-[10px] font-medium flex-shrink-0"
                style={{ backgroundColor: log.roleColor + '20', color: log.roleColor }}
              >
                {log.roleName}
              </span>
              <span className="text-[var(--color-text-secondary)] font-mono break-all">
                {log.content}
              </span>
              {log.toolCall && (
                <span className="text-[10px] text-purple-400 font-mono flex-shrink-0">
                  [{log.toolCall.name}]
                </span>
              )}
            </div>
          ))}
          {logs.length === 0 && (
            <p className="text-xs text-[var(--color-text-secondary)] py-4 text-center">
              选择策略并点击"启动"开始执行
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
