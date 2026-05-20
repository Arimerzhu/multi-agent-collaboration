import { v4 as uuid } from 'uuid'
import { broadcast } from './ws-broadcast.js'
import { executeTool } from './tool-provider.js'
import * as store from './store.js'
import type {
  Role,
  Strategy,
  ExecutionRun,
  AgentState,
  LogEntry,
  StrategyNode,
} from '../types.js'

// Mock responses for each role type
const MOCK_RESPONSES: Record<string, string[]> = {
  questioner: [
    '用户的核心需求是什么？有没有明确的验收标准？',
    '这个功能的边界在哪里？哪些是必须的，哪些是可选的？',
    '有没有类似的成功案例可以参考？',
    '技术约束是什么？有没有不能使用的方案？',
  ],
  planner: [
    '已分析任务，建议分三步执行：1) 数据模型设计 2) API 实现 3) 前端集成。预计耗时 2 小时。',
    '根据需求拆解为 4 个子任务，优先级从高到低排列。建议先完成核心路径。',
    '识别到 2 个风险点：外部 API 依赖和并发处理。建议增加降级方案。',
  ],
  executor: [
    '已完成数据模型定义，创建了 3 个核心表。正在编写 API 路由。',
    '实现了用户认证模块，支持 JWT 和 OAuth2。单元测试覆盖率 85%。',
    '前端组件开发完成，实现了响应式布局和暗色模式支持。',
    '代码已提交，等待代码审查。所有 CI 检查通过。',
  ],
  evaluator: [
    '代码质量评分：8/10。优点：模块化清晰，类型安全。改进点：缺少错误边界处理。',
    '测试覆盖率 78%，建议补充边界条件测试。性能测试通过，响应时间 < 200ms。',
    'UI 符合设计稿，但移动端布局有 2 处需要调整。无障碍访问基本达标。',
  ],
  inspector: [
    '审查结果：执行质量合格，建议继续下一步。无阻塞性问题。',
    '发现 1 个潜在安全风险：未对用户输入做充分验证。建议在继续前修复。',
    '当前进度 60%，符合预期时间线。建议保持当前节奏继续执行。',
    '决策：通过。所有验收标准已满足，可以进入下一阶段。',
  ],
}

export function getRandomMockResponse(roleType: string): string {
  const responses = MOCK_RESPONSES[roleType] ?? ['[Mock] 角色执行完成。']
  return responses[Math.floor(Math.random() * responses.length)]
}

function createLog(
  roleId: string,
  roleName: string,
  roleColor: string,
  level: LogEntry['level'],
  content: string,
  toolCall?: LogEntry['toolCall'],
): LogEntry {
  return {
    id: uuid(),
    timestamp: new Date().toISOString(),
    roleId,
    roleName,
    roleColor,
    level,
    content,
    toolCall,
  }
}

export interface RunOptions {
  projectId: string
  strategyId: string
  humanInput?: string
}

export async function startExecution(options: RunOptions): Promise<ExecutionRun> {
  const { projectId, strategyId, humanInput } = options

  const roles = await store.listRoles(projectId)
  const strategies = await store.listStrategies(projectId)
  const strategy = strategies.find((s) => s.id === strategyId)

  if (!strategy) throw new Error('Strategy not found')

  const run: ExecutionRun = {
    id: uuid(),
    strategyId,
    status: 'running',
    startedAt: new Date().toISOString(),
    logs: [],
    currentState: {},
  }

  // Initialize agent states
  for (const role of roles) {
    run.currentState[role.id] = {
      roleId: role.id,
      status: 'idle',
      lastOutput: '',
      context: [],
    }
  }

  await store.saveExecution(projectId, run)

  // Broadcast execution start
  broadcast({
    type: 'execution:status',
    projectId,
    payload: { status: 'running', runId: run.id },
  })

  // Run strategy asynchronously
  executeStrategy(projectId, run, strategy, roles).catch((err) => {
    console.error('[AgentRunner] Execution failed:', err)
  })

  return run
}

async function executeStrategy(
  projectId: string,
  run: ExecutionRun,
  strategy: Strategy,
  roles: Role[],
): Promise<void> {
  try {
    // Find start node
    const startNode = strategy.nodes.find((n) => n.type === 'start')
    if (!startNode) throw new Error('No start node found')

    // Walk the strategy graph
    await walkNode(projectId, run, strategy, roles, startNode.id)

    // Complete
    run.status = 'completed'
    run.completedAt = new Date().toISOString()
    await store.saveExecution(projectId, run)

    broadcast({
      type: 'execution:status',
      projectId,
      payload: { status: 'completed', runId: run.id },
    })
  } catch (err) {
    run.status = 'failed'
    run.completedAt = new Date().toISOString()
    await store.saveExecution(projectId, run)

    broadcast({
      type: 'execution:status',
      projectId,
      payload: { status: 'failed', runId: run.id, error: String(err) },
    })
  }
}

async function walkNode(
  projectId: string,
  run: ExecutionRun,
  strategy: Strategy,
  roles: Role[],
  nodeId: string,
  depth: number = 0,
): Promise<void> {
  if (depth > 50) return // Prevent infinite loops
  if (run.status !== 'running') return

  const node = strategy.nodes.find((n) => n.id === nodeId)
  if (!node) return

  // Broadcast current node highlight
  broadcast({
    type: 'agent:state',
    projectId,
    payload: { nodeId, status: 'active' },
  })

  if (node.type === 'end') {
    const log = createLog('system', '系统', '#6b7280', 'system', '策略执行完成')
    run.logs.push(log)
    broadcast({ type: 'log:append', projectId, payload: log })
    return
  }

  if (node.type === 'role') {
    await executeRoleNode(projectId, run, roles, node)
  }

  // Find next edges
  const outEdges = strategy.edges.filter((e) => e.source === nodeId)

  if (node.type === 'decision') {
    // Decision nodes: pick first edge (mock: always "yes")
    const yesEdge = outEdges.find((e) => e.label === '是') ?? outEdges[0]
    if (yesEdge) {
      await new Promise((r) => setTimeout(r, 500))
      await walkNode(projectId, run, strategy, roles, yesEdge.target, depth + 1)
    }
  } else {
    // Linear: follow first edge
    for (const edge of outEdges) {
      await walkNode(projectId, run, strategy, roles, edge.target, depth + 1)
    }
  }
}

async function executeRoleNode(
  projectId: string,
  run: ExecutionRun,
  roles: Role[],
  node: StrategyNode,
): Promise<void> {
  const roleId = node.data.roleId
  const role = roles.find((r) => r.id === roleId) ?? roles.find((r) => r.type === roleId)

  if (!role) {
    const log = createLog('unknown', node.data.label ?? '未知', '#6b7280', 'warn', `未找到角色: ${roleId}`)
    run.logs.push(log)
    broadcast({ type: 'log:append', projectId, payload: log })
    return
  }

  // Update state: thinking
  run.currentState[role.id] = { ...run.currentState[role.id], status: 'thinking' }
  broadcast({
    type: 'agent:state',
    projectId,
    payload: run.currentState[role.id],
  })

  // Simulate thinking delay
  await new Promise((r) => setTimeout(r, 1000 + Math.random() * 2000))

  // Generate mock response
  const response = getRandomMockResponse(role.type)

  // Update state: acting
  run.currentState[role.id] = {
    ...run.currentState[role.id],
    status: 'acting',
    lastOutput: response,
    context: [...(run.currentState[role.id]?.context ?? []), response],
  }

  const thinkingLog = createLog(role.id, role.name, role.color, 'info', response)
  run.logs.push(thinkingLog)
  broadcast({ type: 'log:append', projectId, payload: thinkingLog })

  // Execute tools if configured
  for (const tool of role.tools) {
    const toolLog = createLog(role.id, role.name, role.color, 'tool', `调用工具: ${tool.name}`)
    run.logs.push(toolLog)
    broadcast({ type: 'log:append', projectId, payload: toolLog })

    try {
      const result = await executeTool(tool, { context: response })

      const toolResultLog = createLog(
        role.id,
        role.name,
        role.color,
        result.success ? 'tool' : 'error',
        result.success ? result.output : result.error ?? 'Tool execution failed',
        { name: tool.name, input: {}, output: result.output },
      )
      run.logs.push(toolResultLog)
      broadcast({ type: 'log:append', projectId, payload: toolResultLog })
    } catch (err) {
      const errLog = createLog(
        role.id,
        role.name,
        role.color,
        'error',
        `工具执行失败: ${err instanceof Error ? err.message : String(err)}`,
      )
      run.logs.push(errLog)
      broadcast({ type: 'log:append', projectId, payload: errLog })
    }
  }

  // Update state: done
  run.currentState[role.id] = { ...run.currentState[role.id], status: 'done' }
  broadcast({
    type: 'agent:state',
    projectId,
    payload: run.currentState[role.id],
  })

  await store.saveExecution(projectId, run)
}
