import { useRef, useEffect, useCallback } from 'react'
import { useStore } from '@/store'
import { useWebSocket } from '@/hooks/useWebSocket'
import { useApi } from '@/hooks/useApi'
import { v4 as uuid } from 'uuid'
import { CommandInput } from './CommandInput'
import { Sparkles, Settings } from 'lucide-react'
import type { WSMessage, AgentOutputLine, LogEntry } from '@/types'

interface CommandCenterProps {
  projectId: string
}

export function CommandCenter({ projectId }: CommandCenterProps) {
  const {
    chatMessages,
    addChatMessage,
    agentInstances,
    sendAgentCommand,
    updateAgentInstance,
  } = useStore()
  const { analyzeTask, generateStrategy, executeTask } = useApi()
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [chatMessages])

  // WebSocket 消息处理：将 Agent 输出和状态变更推送到聊天面板
  const handleMessage = useCallback(
    (msg: WSMessage) => {
      switch (msg.type) {
        case 'agent:output-line': {
          const { agentId, line } = msg.payload as { agentId: string; line: AgentOutputLine }
          const agent = useStore.getState().agentInstances.find((a) => a.id === agentId)
          if (agent) {
            addChatMessage({
              id: uuid(),
              timestamp: line.timestamp,
              sender: 'agent',
              roleId: agent.id,
              roleName: agent.roleName,
              content: line.content,
            })
          }
          break
        }
        case 'agent:stopped': {
          const { agentId } = msg.payload as { agentId: string }
          const agent = useStore.getState().agentInstances.find((a) => a.id === agentId)
          if (agent) {
            addChatMessage({
              id: uuid(),
              timestamp: new Date().toISOString(),
              sender: 'agent',
              roleName: 'system',
              content: `${agent.roleName} 已停止`,
            })
            updateAgentInstance({ ...agent, status: 'stopped' })
          }
          break
        }
        case 'agent:spawned': {
          const spawned = msg.payload as { id: string; roleName: string; status: string }
          addChatMessage({
            id: uuid(),
            timestamp: new Date().toISOString(),
            sender: 'agent',
            roleName: 'system',
            content: `${spawned.roleName} 已启动 (${spawned.status})`,
          })
          break
        }
        case 'log:append': {
          const log = msg.payload as LogEntry
          addChatMessage({
            id: uuid(),
            timestamp: log.timestamp,
            sender: 'agent',
            roleId: log.roleId,
            roleName: log.roleName,
            content: log.content,
          })
          break
        }
      }
    },
    [addChatMessage, updateAgentInstance],
  )

  useWebSocket(projectId, handleMessage)

  const handleSend = async (text: string) => {
    if (text.startsWith('@agent ')) {
      await handleAgentCommand(text.slice(7).trim())
      return
    }
    if (text.startsWith('/analyze ')) {
      await handleAnalyzeTask(text.slice(9).trim())
      return
    }
    if (text.startsWith('/plan ')) {
      await handleGeneratePlan(text.slice(6).trim())
      return
    }
    if (text.startsWith('/execute ')) {
      await handleExecuteTask(text.slice(9).trim())
      return
    }
    if (text === 'help') {
      showHelp()
      return
    }
    if (text === 'status') {
      showStatus()
      return
    }

    addChatMessage({
      id: uuid(),
      timestamp: new Date().toISOString(),
      sender: 'human',
      content: text,
    })

    const running = agentInstances.filter((a) => a.status === 'running')
    if (running.length > 0) {
      try {
        await sendAgentCommand(projectId, running[0].id, text)
      } catch (err) {
        addChatMessage({
          id: uuid(),
          timestamp: new Date().toISOString(),
          sender: 'agent',
          roleName: 'system',
          content: `发送失败: ${err instanceof Error ? err.message : String(err)}`,
        })
      }
    } else {
      addChatMessage({
        id: uuid(),
        timestamp: new Date().toISOString(),
        sender: 'agent',
        roleName: 'system',
        content: '没有运行中的 Agent。请先在左侧「集群」面板启动一个 Agent。',
      })
    }
  }

  const handleAnalyzeTask = async (taskDescription: string) => {
    if (!taskDescription.trim()) {
      addChatMessage({
        id: uuid(),
        timestamp: new Date().toISOString(),
        sender: 'agent',
        roleName: 'system',
        content: '请提供任务描述，如: /analyze 开发一个 Todo 应用',
      })
      return
    }

    addChatMessage({
      id: uuid(),
      timestamp: new Date().toISOString(),
      sender: 'human',
      content: `/analyze ${taskDescription}`,
    })

    try {
      addChatMessage({
        id: uuid(),
        timestamp: new Date().toISOString(),
        sender: 'agent',
        roleName: 'system',
        content: '正在分析任务...',
      })

      const result = await analyzeTask(projectId, taskDescription)
      
      const roleNames: Record<string, string> = {
        questioner: '提问者',
        planner: '计划者',
        executor: '执行者',
        evaluator: '评价者',
        inspector: '检察官',
      }

      const taskTypeNames: Record<string, string> = {
        simple: '简单任务',
        complex: '复杂任务',
        research: '研究任务',
        coding: '编码任务',
        analysis: '分析任务',
        writing: '写作任务',
        planning: '规划任务',
      }

      addChatMessage({
        id: uuid(),
        timestamp: new Date().toISOString(),
        sender: 'agent',
        roleName: 'system',
        content: `任务分析完成:\n\n任务类型: ${taskTypeNames[result.taskType] || result.taskType}\n复杂度: ${result.complexity === 'high' ? '高' : result.complexity === 'medium' ? '中' : '低'}\n预计步骤: ${result.estimatedSteps}\n建议策略: ${result.suggestedStrategy}\n\n需要角色: ${result.requiredRoles.map((r) => roleNames[r] || r).join(', ')}`,
      })
    } catch (err) {
      addChatMessage({
        id: uuid(),
        timestamp: new Date().toISOString(),
        sender: 'agent',
        roleName: 'system',
        content: `分析失败: ${err instanceof Error ? err.message : String(err)}`,
      })
    }
  }

  const handleGeneratePlan = async (taskDescription: string) => {
    if (!taskDescription.trim()) {
      addChatMessage({
        id: uuid(),
        timestamp: new Date().toISOString(),
        sender: 'agent',
        roleName: 'system',
        content: '请提供任务描述，如: /plan 开发一个 Todo 应用',
      })
      return
    }

    addChatMessage({
      id: uuid(),
      timestamp: new Date().toISOString(),
      sender: 'human',
      content: `/plan ${taskDescription}`,
    })

    try {
      addChatMessage({
        id: uuid(),
        timestamp: new Date().toISOString(),
        sender: 'agent',
        roleName: 'system',
        content: '正在生成协作策略...',
      })

      const strategy = await generateStrategy(projectId, taskDescription)

      addChatMessage({
        id: uuid(),
        timestamp: new Date().toISOString(),
        sender: 'agent',
        roleName: 'system',
        content: `策略生成完成！\n\n策略名称: ${strategy.name}\n角色节点: ${strategy.nodes.filter((n) => n.type === 'role').length} 个\n\n策略描述:\n${strategy.description}`,
      })
    } catch (err) {
      addChatMessage({
        id: uuid(),
        timestamp: new Date().toISOString(),
        sender: 'agent',
        roleName: 'system',
        content: `生成失败: ${err instanceof Error ? err.message : String(err)}`,
      })
    }
  }

  const handleExecuteTask = async (taskDescription: string) => {
    if (!taskDescription.trim()) {
      addChatMessage({
        id: uuid(),
        timestamp: new Date().toISOString(),
        sender: 'agent',
        roleName: 'system',
        content: '请提供任务描述，如: /execute 开发一个 Todo 应用',
      })
      return
    }

    addChatMessage({
      id: uuid(),
      timestamp: new Date().toISOString(),
      sender: 'human',
      content: `/execute ${taskDescription}`,
    })

    try {
      addChatMessage({
        id: uuid(),
        timestamp: new Date().toISOString(),
        sender: 'agent',
        roleName: 'system',
        content: '正在分析任务并生成协作策略...',
      })

      const result = await executeTask(projectId, taskDescription)

      const roleNames: Record<string, string> = {
        questioner: '提问者',
        planner: '计划者',
        executor: '执行者',
        evaluator: '评价者',
        inspector: '检察官',
      }

      addChatMessage({
        id: uuid(),
        timestamp: new Date().toISOString(),
        sender: 'agent',
        roleName: 'system',
        content: `任务分析:\n类型: ${result.analysis.taskType}\n复杂度: ${result.analysis.complexity}\n预计步骤: ${result.analysis.estimatedSteps}\n需要角色: ${result.analysis.requiredRoles.map((r) => roleNames[r] || r).join(', ')}`,
      })

      addChatMessage({
        id: uuid(),
        timestamp: new Date().toISOString(),
        sender: 'agent',
        roleName: 'system',
        content: `策略已创建，执行已开始！\n执行ID: ${result.execution.id}\n状态: ${result.execution.status}`,
      })
    } catch (err) {
      addChatMessage({
        id: uuid(),
        timestamp: new Date().toISOString(),
        sender: 'agent',
        roleName: 'system',
        content: `执行失败: ${err instanceof Error ? err.message : String(err)}`,
      })
    }
  }

  const handleAgentCommand = async (raw: string) => {
    const spaceIdx = raw.indexOf(' ')
    const agentName = spaceIdx > 0 ? raw.slice(0, spaceIdx) : raw
    const command = spaceIdx > 0 ? raw.slice(spaceIdx + 1) : ''

    const agent = agentInstances.find(
      (a) =>
        a.roleName.toLowerCase().includes(agentName.toLowerCase()) ||
        a.id.startsWith(agentName) ||
        a.roleType === agentName,
    )

    if (!agent) {
      addChatMessage({
        id: uuid(),
        timestamp: new Date().toISOString(),
        sender: 'agent',
        roleName: 'system',
        content: `未找到 Agent: "${agentName}"。运行中: ${
          agentInstances.filter((a) => a.status === 'running').map((a) => a.roleName).join(', ') || '无'
        }`,
      })
      return
    }

    if (!command) {
      addChatMessage({
        id: uuid(),
        timestamp: new Date().toISOString(),
        sender: 'agent',
        roleId: agent.id,
        roleName: agent.roleName,
        content: `状态: ${agent.status} | 模型: ${agent.model} | 输出行: ${agent.outputLines.length}`,
      })
      return
    }

    addChatMessage({
      id: uuid(),
      timestamp: new Date().toISOString(),
      sender: 'human',
      content: `@${agent.roleName} ${command}`,
    })

    try {
      await sendAgentCommand(projectId, agent.id, command)
    } catch (err) {
      addChatMessage({
        id: uuid(),
        timestamp: new Date().toISOString(),
        sender: 'agent',
        roleName: 'system',
        content: `发送失败: ${err instanceof Error ? err.message : String(err)}`,
      })
    }
  }

  const showHelp = () => {
    addChatMessage({
      id: uuid(),
      timestamp: new Date().toISOString(),
      sender: 'human',
      content: 'help',
    })
    addChatMessage({
      id: uuid(),
      timestamp: new Date().toISOString(),
      sender: 'agent',
      roleName: 'system',
      content: '可用指令:\n\n 智能体命令:\n  @agent <名称> <命令> — 向指定 Agent 发送命令\n  @agent <名称> — 查看 Agent 状态\n\n 任务规划命令:\n  /analyze <任务描述> — 分析任务并推荐协作策略\n  /plan <任务描述> — 根据任务自动生成协作策略\n  /execute <任务描述> — 分析任务、生成策略并执行\n\n 系统命令:\n  help — 显示此帮助\n  status — 显示所有 Agent 状态\n\n示例:\n  /analyze 开发一个待办事项应用\n  /plan 写一篇关于人工智能的报告\n  /execute 分析销售数据并生成报告',
    })
  }

  const showStatus = () => {
    addChatMessage({
      id: uuid(),
      timestamp: new Date().toISOString(),
      sender: 'human',
      content: 'status',
    })

    if (agentInstances.length === 0) {
      addChatMessage({
        id: uuid(),
        timestamp: new Date().toISOString(),
        sender: 'agent',
        roleName: 'system',
        content: '暂无 Agent 实例。请先在左侧「集群」面板启动。',
      })
      return
    }

    const lines = agentInstances.map(
      (a) => `  ${a.status === 'running' ? '●' : '○'} ${a.roleName} (${a.roleType}) — ${a.status} — ${a.model}`,
    )
    addChatMessage({
      id: uuid(),
      timestamp: new Date().toISOString(),
      sender: 'agent',
      roleName: 'system',
      content: `Agent 状态 (${agentInstances.length} 个):\n${lines.join('\n')}`,
    })
  }

  const hasMessages = chatMessages.length > 0

  return (
    <div className="h-full flex flex-col bg-white">
      <div className="px-4 h-11 flex items-center justify-between border-b border-[var(--color-border-subtle)] flex-shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-orange-500 to-red-500 flex items-center justify-center">
            <Sparkles size={14} className="text-white" />
          </div>
          <span className="font-semibold text-xs">悟空</span>
        </div>
        <button className="p-1 rounded-lg hover:bg-[var(--color-bg-tertiary)] transition-colors">
          <Settings size={14} className="text-[var(--color-text-secondary)]" />
        </button>
      </div>

      {/* 欢迎页：仅无消息时显示 */}
      {!hasMessages && (
        <div className="flex-1 flex flex-col items-center justify-center py-8 px-4" style={{ background: 'linear-gradient(180deg, #fff7ed 0%, #fff 100%)' }}>
          <div className="text-center">
            <div className="w-12 h-12 mx-auto mb-3 rounded-xl bg-gradient-to-br from-orange-400 to-red-500 flex items-center justify-center shadow-md">
              <Sparkles size={24} className="text-white" />
            </div>
            <h3 className="text-base font-bold text-[var(--color-text-primary)] mb-1">你说，悟空干</h3>
            <p className="text-[10px] text-[var(--color-text-secondary)]">输入指令，悟空来帮你完成</p>
          </div>
        </div>
      )}

      {/* 聊天消息列表 */}
      {hasMessages && (
        <div ref={scrollRef} className="flex-1 overflow-auto p-3 space-y-2">
          {chatMessages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.sender === 'human' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-xl px-3 py-2 ${
                  msg.sender === 'human'
                    ? 'bg-gradient-to-r from-orange-500 to-red-500 text-white'
                    : 'bg-[var(--color-bg-tertiary)]'
                }`}
              >
                {msg.sender === 'agent' && msg.roleName && (
                  <div className="text-xs font-medium mb-1 text-orange-500">
                    {msg.roleName}
                  </div>
                )}
                <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                <div className="text-[10px] opacity-50 mt-1 text-right">
                  {new Date(msg.timestamp).toLocaleTimeString()}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <CommandInput onSend={handleSend} />
    </div>
  )
}
