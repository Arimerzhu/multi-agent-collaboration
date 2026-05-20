import { useState, useRef, useEffect, useCallback } from 'react'
import { useStore } from '@/store'
import { useWebSocket } from '@/hooks/useWebSocket'
import { v4 as uuid } from 'uuid'
import { Send, Sparkles, Settings } from 'lucide-react'
import type { WSMessage, AgentMessage } from '@/types'

interface ChatPanelProps {
  projectId: string
}

export function ChatPanel({ projectId }: ChatPanelProps) {
  const {
    chatMessages,
    addChatMessage,
    sendAgentCommand,
    addAgentMessage,
  } = useStore()
  const [input, setInput] = useState('')
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [chatMessages])

  const handleMessage = useCallback(
    (msg: WSMessage) => {
      if (msg.type === 'agent:message') {
        const agentMsg = msg.payload as AgentMessage
        addAgentMessage(agentMsg)
        if (agentMsg.from !== 'human') {
          const agent = useStore.getState().agentInstances.find((a) => a.id === agentMsg.from)
          addChatMessage({
            id: uuid(),
            timestamp: new Date().toISOString(),
            sender: 'agent',
            roleId: agentMsg.from,
            roleName: agent?.roleName ?? agentMsg.from,
            content: agentMsg.content,
          })
        }
      }
    },
    [addAgentMessage, addChatMessage],
  )

  useWebSocket(projectId, handleMessage)

  const handleSend = async () => {
    if (!input.trim()) return
    const text = input.trim()
    setInput('')

    if (text.startsWith('@agent ')) {
      await handleAgentCommand(text.slice(7).trim())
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

    const coordinator = useStore.getState().agentInstances.find(
      (a) => a.status === 'running' && a.roleName.includes('指挥'),
    )
    if (coordinator) {
      try {
        await sendAgentCommand(projectId, coordinator.id, text)
      } catch { }
    }
  }

  const handleAgentCommand = async (raw: string) => {
    const spaceIdx = raw.indexOf(' ')
    const agentName = spaceIdx > 0 ? raw.slice(0, spaceIdx) : raw
    const command = spaceIdx > 0 ? raw.slice(spaceIdx + 1) : ''

    const agents = useStore.getState().agentInstances
    const agent = agents.find(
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
        content: `未找到匹配的 Agent: "${agentName}"。运行中的 Agent: ${
          agents
            .filter((a) => a.status === 'running')
            .map((a) => a.roleName)
            .join(', ') || '无'
        }`,
      })
      return
    }

    if (!command) {
      addChatMessage({
        id: uuid(),
        timestamp: new Date().toISOString(),
        sender: 'human',
        content: `@${agent.roleName} (查看状态)`,
      })
      addChatMessage({
        id: uuid(),
        timestamp: new Date().toISOString(),
        sender: 'agent',
        roleId: agent.id,
        roleName: agent.roleName,
        content: `状态: ${agent.status}\n模型: ${agent.model}\n最近活动: ${new Date(agent.lastActivity).toLocaleString()}\n输出行数: ${agent.outputLines.length}`,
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
      content: [
        '可用指令:',
        '  @agent <名称> <命令>  — 向指定 Agent 发送命令',
        '  @agent <名称>          — 查看 Agent 状态',
        '  help                   — 显示此帮助',
        '  status                 — 显示所有 Agent 状态',
        '',
        'Agent 名称支持模糊匹配（角色名、类型名、ID前缀）',
      ].join('\n'),
    })
  }

  const showStatus = () => {
    addChatMessage({
      id: uuid(),
      timestamp: new Date().toISOString(),
      sender: 'human',
      content: 'status',
    })

    const agents = useStore.getState().agentInstances
    if (agents.length === 0) {
      addChatMessage({
        id: uuid(),
        timestamp: new Date().toISOString(),
        sender: 'agent',
        roleName: 'system',
        content: '当前没有运行中的 Agent 实例。请先在「集群」面板启动。',
      })
      return
    }

    const lines = agents.map(
      (a) => `  ${a.status === 'running' ? '●' : '○'} ${a.roleName} (${a.roleType}) — ${a.status} — ${a.model}`,
    )
    addChatMessage({
      id: uuid(),
      timestamp: new Date().toISOString(),
      sender: 'agent',
      roleName: 'system',
      content: `Agent 状态 (${agents.length} 个):\n${lines.join('\n')}`,
    })
  }

  return (
    <div className="h-full flex flex-col bg-white">
      <div className="px-5 h-12 flex items-center justify-between border-b border-[var(--color-border-subtle)] flex-shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-orange-500 to-red-500 flex items-center justify-center">
            <Sparkles size={16} className="text-white" />
          </div>
          <span className="font-semibold text-sm">悟空</span>
        </div>
        <button className="p-1.5 rounded-lg hover:bg-[var(--color-bg-tertiary)] transition-colors">
          <Settings size={16} className="text-[var(--color-text-secondary)]" />
        </button>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center py-12 px-6" style={{ background: 'linear-gradient(180deg, #fff7ed 0%, #fff 100%)' }}>
        <div className="text-center">
          <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-orange-400 to-red-500 flex items-center justify-center shadow-lg">
            <Sparkles size={32} className="text-white" />
          </div>
          <h2 className="text-xl font-bold text-[var(--color-text-primary)] mb-2">你说，悟空干</h2>
          <p className="text-sm text-[var(--color-text-secondary)]">
            输入指令，悟空来帮你完成
          </p>
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-auto p-4 space-y-3">
        {chatMessages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.sender === 'human' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[70%] rounded-2xl px-4 py-3 ${
                msg.sender === 'human'
                  ? 'bg-gradient-to-r from-orange-500 to-red-500 text-white'
                  : 'bg-[var(--color-bg-tertiary)]'
              }`}
            >
              {msg.sender === 'agent' && msg.roleName && (
                <div
                  className="text-xs font-medium mb-1 text-orange-500"
                >
                  {msg.roleName}
                </div>
              )}
              <p className="text-sm whitespace-pre-wrap leading-relaxed">{msg.content}</p>
              <div className="text-[10px] opacity-50 mt-1 text-right">
                {new Date(msg.timestamp).toLocaleTimeString()}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="p-4 border-t border-[var(--color-border-subtle)]">
        <div className="flex items-center gap-3">
          <button className="p-2 rounded-xl text-[var(--color-text-secondary)] hover:text-orange-500 hover:bg-orange-50 transition-all">
            <Sparkles size={18} />
          </button>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder="输入目标，如: 帮我做一个俄罗斯方块网页游戏"
            className="flex-1 px-4 py-3 bg-[var(--color-bg-tertiary)] border-none rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-100 transition-all"
          />
          <button
            onClick={handleSend}
            disabled={!input.trim()}
            className="p-3 bg-gradient-to-r from-orange-500 to-red-500 hover:from-orange-600 hover:to-red-600 disabled:opacity-40 text-white rounded-xl transition-all"
          >
            <Send size={18} />
          </button>
        </div>
        <div className="flex items-center justify-between mt-2 px-1">
          <span className="text-[10px] text-[var(--color-text-tertiary)]">
            Tab 输入
          </span>
          <span className="text-[10px] text-[var(--color-text-tertiary)]">
            自动
          </span>
        </div>
      </div>
    </div>
  )
}