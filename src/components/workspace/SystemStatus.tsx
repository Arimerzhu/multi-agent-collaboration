import type { AgentInstance } from '@/types'

interface SystemStatusProps {
  agents: AgentInstance[]
  connectionStatus: string
}

export function SystemStatus({ agents, connectionStatus }: SystemStatusProps) {
  const runningCount = agents.filter((a) => a.status === 'running').length

  return (
    <div className="px-4 py-3 bg-[var(--color-bg-secondary)] border-b border-[var(--color-border)] space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-[var(--color-text-primary)]">
          系统状态
        </span>
        <span className={`text-[10px] font-mono px-2 py-0.5 rounded ${
          connectionStatus === 'connected' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
        }`}>
          {connectionStatus}
        </span>
      </div>

      <div className="text-[11px] text-[var(--color-text-secondary)]">
        {runningCount > 0 ? (
          <span>{runningCount} 个 Agent 运行中 — 直接输入消息与 Coordinator 对话</span>
        ) : (
          <span>暂无运行中的 Agent — 在左侧启动</span>
        )}
      </div>

      {agents.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {agents.map((agent) => (
            <span
              key={agent.id}
              className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] rounded-lg bg-[var(--color-bg-tertiary)]"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  agent.status === 'running' ? 'bg-emerald-500' :
                  agent.status === 'error' ? 'bg-red-500' : 'bg-gray-400'
                }`}
              />
              {agent.roleName}
            </span>
          ))}
        </div>
      )}

      <div className="text-[10px] text-[var(--color-text-tertiary)] font-mono">
        @agent &lt;指令&gt; | help | status
      </div>
    </div>
  )
}
