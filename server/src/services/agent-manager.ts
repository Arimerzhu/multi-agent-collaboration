import { v4 as uuid } from 'uuid'
import { broadcast } from './ws-broadcast.js'
import { getMessageBus } from './message-bus.js'
import { ptyManager } from './pty-manager.js'
import * as store from './store.js'
import type { AgentInstance, AgentOutputLine, AgentMessage, AgentType } from '../types.js'

// 智能体类型配置
interface AgentTypeConfig {
  type: AgentType
  name: string
  command: string
  defaultArgs: string[]
  defaultModel: string
  availableModels: string[]
}

// 检测可用的命令
function getAvailableCommand(): string {
  // Windows 下使用 cmd，Linux/Mac 使用 bash
  if (process.platform === 'win32') {
    return 'cmd.exe'
  }
  return 'bash'
}

const AGENT_TYPE_CONFIGS: Record<AgentType, AgentTypeConfig> = {
  claude: {
    type: 'claude',
    name: 'Claude',
    command: getAvailableCommand(),
    defaultArgs: process.platform === 'win32' ? ['/c', 'echo'] : ['-c', 'echo "Claude Agent Ready"'],
    defaultModel: 'claude-sonnet-4-6',
    availableModels: ['claude-sonnet-4-6', 'claude-haiku-4-5-20251001', 'claude-opus-4-7'],
  },
  codex: {
    type: 'codex',
    name: 'CodeX',
    command: getAvailableCommand(),
    defaultArgs: process.platform === 'win32' ? ['/c', 'echo'] : ['-c', 'echo "CodeX Agent Ready"'],
    defaultModel: 'codellama-13b',
    availableModels: ['codellama-7b', 'codellama-13b', 'starcoder'],
  },
  solo: {
    type: 'solo',
    name: 'Solo',
    command: getAvailableCommand(),
    defaultArgs: process.platform === 'win32' ? ['/c', 'echo'] : ['-c', 'echo "Solo Agent Ready"'],
    defaultModel: 'solo-lite',
    availableModels: ['solo-lite', 'solo-pro'],
  },
  wukong: {
    type: 'wukong',
    name: '悟空',
    command: getAvailableCommand(),
    defaultArgs: process.platform === 'win32' ? ['/c', 'echo'] : ['-c', 'echo "悟空 Agent Ready"'],
    defaultModel: 'wukong-standard',
    availableModels: ['wukong-standard', 'wukong-pro', 'wukong-enterprise'],
  },
  custom: {
    type: 'custom',
    name: '自定义',
    command: getAvailableCommand(),
    defaultArgs: process.platform === 'win32' ? ['/c', 'echo'] : ['-c', 'echo "Custom Agent Ready"'],
    defaultModel: 'custom-model',
    availableModels: ['custom-model'],
  },
}

class AgentManager {
  private agents: Map<string, AgentInstance> = new Map()
  private projectId: string

  constructor(projectId: string) {
    this.projectId = projectId
  }

  async spawn(
    roleId: string,
    modelOverride?: string,
    projectPath?: string,
    agentTypeOverride?: AgentType
  ): Promise<AgentInstance> {
    const roles = await store.listRoles(this.projectId)
    const role = roles.find((r: any) => r.id === roleId)
    if (!role) throw new Error(`Role ${roleId} not found`)

    // 确定智能体类型和配置
    const agentType = agentTypeOverride ?? 'claude'
    const config = AGENT_TYPE_CONFIGS[agentType]

    const agentId = uuid()
    const model = modelOverride ?? role.model ?? config.defaultModel
    const cwd = projectPath ?? process.cwd()

    const agent: AgentInstance = {
      id: agentId,
      roleId: role.id,
      roleName: role.name,
      roleType: role.type,
      roleColor: role.color,
      agentType, // 新增字段
      model,
      status: 'running',
      projectPath: cwd,
      createdAt: new Date().toISOString(),
      lastActivity: new Date().toISOString(),
      outputLines: [],
    }

    this.agents.set(agentId, agent)

    // Subscribe to message bus
    const bus = getMessageBus(this.projectId)
    bus.subscribe(agentId, (msg) => this.handleIncomingMessage(agentId, msg))

    // 根据智能体类型准备启动参数
    // 对于 cmd/bash，我们只传递简单的命令，不添加模型参数
    const args = [...config.defaultArgs]
    // 添加一个提示符，让用户知道 Agent 已启动
    if (process.platform === 'win32') {
      args.push(`${config.name} Agent Ready. Type commands to interact.`)
    } else {
      args.push(`"${config.name} Agent Ready. Type commands to interact."`)
    }

    try {
      this.appendOutput(agentId, 'system', `正在启动 ${config.name} 智能体...`)

      // 启动 PTY 进程
      ptyManager.spawn(agentId, config.command, args, { cwd })

      // Stream PTY output to WebSocket
      ptyManager.onData(agentId, (data: string) => {
        agent.lastActivity = new Date().toISOString()
        broadcast({
          type: 'pty:output',
          projectId: this.projectId,
          payload: { agentId, data },
        })
      })

      // Handle PTY exit
      ptyManager.onExit(agentId, (code: number) => {
        agent.status = code === 0 ? 'stopped' : 'error'
        this.appendOutput(agentId, 'system', `进程退出 (code: ${code})`)
        broadcast({
          type: 'agent:stopped',
          projectId: this.projectId,
          payload: { agentId, exitCode: code },
        })
      })

      this.appendOutput(agentId, 'system', `${config.name} 智能体已启动，模型: ${model}`)
    } catch (err) {
      agent.status = 'error'
      const errorMsg = err instanceof Error ? err.message : String(err)
      this.appendOutput(agentId, 'error', `启动失败: ${errorMsg}`)
      
      // 如果失败，尝试使用 mock 模式
      this.appendOutput(agentId, 'system', '回退到模拟模式运行...')
      this.startMockMode(agentId)
    }

    // Broadcast agent spawned
    broadcast({
      type: 'agent:spawned',
      projectId: this.projectId,
      payload: agent,
    })

    return agent
  }

  // 模拟模式 - 用于在无法启动真实命令时提供基本功能
  private startMockMode(agentId: string): void {
    const agent = this.agents.get(agentId)
    if (!agent) return

    // 保持 running 状态
    agent.status = 'running'
    
    // 发送初始化消息
    setTimeout(() => {
      this.appendOutput(agentId, 'output', '▶ 模拟模式已激活\n')
      this.appendOutput(agentId, 'output', '→ 这是一个模拟智能体，用于演示\n')
    }, 500)
  }

  stop(agentId: string): void {
    const agent = this.agents.get(agentId)
    if (!agent) return

    ptyManager.kill(agentId)
    agent.status = 'stopped'
    this.appendOutput(agentId, 'system', '智能体已停止')

    broadcast({
      type: 'agent:stopped',
      projectId: this.projectId,
      payload: { agentId },
    })
  }

  list(): AgentInstance[] {
    return Array.from(this.agents.values())
  }

  get(agentId: string): AgentInstance | undefined {
    return this.agents.get(agentId)
  }

  async sendCommand(agentId: string, command: string): Promise<void> {
    const agent = this.agents.get(agentId)
    if (!agent || agent.status !== 'running') {
      throw new Error(`Agent ${agentId} is not running`)
    }

    agent.lastActivity = new Date().toISOString()
    
    // 检查是否有真实 PTY 进程
    if (ptyManager.has(agentId)) {
      // Write command to PTY stdin
      this.appendOutput(agentId, 'input', `> ${command}`)
      ptyManager.write(agentId, command + '\n')
    } else {
      // 模拟模式
      this.appendOutput(agentId, 'input', `> ${command}`)
      this.handleMockCommand(agentId, command)
    }
  }

  // 处理模拟命令
  private handleMockCommand(agentId: string, command: string): void {
    const agent = this.agents.get(agentId)
    if (!agent) return

    setTimeout(() => {
      const mockResponses = [
        '已收到指令，正在处理...',
        '这是一个模拟响应。',
        `正在执行: "${command}"`,
        '操作完成。',
        '模拟智能体: 任务已处理。'
      ]
      const randomResponse = mockResponses[Math.floor(Math.random() * mockResponses.length)]
      this.appendOutput(agentId, 'output', randomResponse + '\n')
    }, 300)
  }

  broadcastToAll(message: string): void {
    const bus = getMessageBus(this.projectId)
    bus.send({
      from: 'coordinator',
      to: 'all',
      type: 'broadcast',
      content: message,
    })

    // Also write to all running PTYs
    for (const agent of this.agents.values()) {
      if (agent.status === 'running') {
        if (ptyManager.has(agent.id)) {
          ptyManager.write(agent.id, `[广播] ${message}\n`)
        } else {
          this.appendOutput(agent.id, 'system', `[广播] ${message}`)
        }
      }
    }
  }

  private handleIncomingMessage(agentId: string, message: AgentMessage): void {
    if (message.from === agentId) return
    // Write message to PTY as a system notification
    if (ptyManager.has(agentId)) {
      ptyManager.write(agentId, `[消息 from ${message.from}] ${message.content}\n`)
    } else {
      this.appendOutput(agentId, 'system', `[消息 from ${message.from}] ${message.content}`)
    }
  }

  private appendOutput(agentId: string, type: AgentOutputLine['type'], content: string): void {
    const agent = this.agents.get(agentId)
    if (!agent) return

    const line: AgentOutputLine = {
      id: uuid(),
      timestamp: new Date().toISOString(),
      type,
      content,
    }
    agent.outputLines.push(line)
    agent.lastActivity = line.timestamp

    if (agent.outputLines.length > 200) {
      agent.outputLines = agent.outputLines.slice(-200)
    }

    broadcast({
      type: 'agent:output-line',
      projectId: this.projectId,
      payload: { agentId, line },
    })
  }
}

const managers = new Map<string, AgentManager>()

export function getAgentManager(projectId: string): AgentManager {
  if (!managers.has(projectId)) {
    managers.set(projectId, new AgentManager(projectId))
  }
  return managers.get(projectId)!
}

export function removeAgentManager(projectId: string): void {
  managers.delete(projectId)
}
