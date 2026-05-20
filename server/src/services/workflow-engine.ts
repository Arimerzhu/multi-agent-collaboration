import { v4 as uuid } from 'uuid'
import { broadcast } from './ws-broadcast.js'
import { getAgentManager } from './agent-manager.js'
import { getMessageBus } from './message-bus.js'
import { executeTool } from './tool-provider.js'
import * as store from './store.js'
import type {
  Strategy,
  StrategyNode,
  StrategyEdge,
  Role,
  ExecutionRun,
  AgentState,
  LogEntry,
} from '../types.js'

// ── Workflow node types (extends StrategyNode with orchestration types) ──
export type WorkflowNodeType =
  | 'start'
  | 'end'
  | 'role'
  | 'decision'
  | 'fork'
  | 'join'
  | 'parallel'

export interface WorkflowNode {
  id: string
  type: WorkflowNodeType
  label: string
  roleId?: string           // For role nodes
  condition?: string         // For decision nodes
  parallelBranches?: string[][] // For parallel nodes: array of branch node-id paths
  config?: Record<string, unknown>
}

export interface WorkflowEdge {
  id: string
  source: string
  target: string
  label?: string
  condition?: 'true' | 'false' | string  // For decision branches
  flowType?: 'data' | 'control'
}

export interface Workflow {
  id: string
  projectId: string
  name: string
  description: string
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
  createdAt: string
  updatedAt: string
}

// ── Execution context ──
interface ExecutionContext {
  projectId: string
  run: ExecutionRun
  strategy: Strategy
  roles: Role[]
  agentStates: Map<string, AgentState>
  depth: number
  visited: Set<string>
  branchDecisions: BranchDecision[]
  intermediateResults: Map<string, unknown>
}

export interface BranchDecision {
  nodeId: string
  condition: string
  chosenBranch: string
  timestamp: string
}

// ── Workflow Engine ──

export class WorkflowEngine {
  private projectId: string

  constructor(projectId: string) {
    this.projectId = projectId
  }

  // ── Convert Strategy → Workflow (adds orchestration semantics) ──
  static strategyToWorkflow(
    strategy: Strategy,
    projectId: string,
  ): Workflow {
    const nodes: WorkflowNode[] = strategy.nodes.map((n) => ({
      id: n.id,
      type: n.type as WorkflowNodeType,
      label: n.data.label ?? n.type,
      roleId: n.data.roleId,
      condition: n.data.condition,
    }))

    const edges: WorkflowEdge[] = strategy.edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      label: e.label,
      condition: e.label === '是' ? 'true' : e.label === '否' ? 'false' : undefined,
      flowType: e.animated ? 'control' : 'data',
    }))

    const now = new Date().toISOString()
    return {
      id: strategy.id,
      projectId,
      name: strategy.name,
      description: strategy.description,
      nodes,
      edges,
      createdAt: now,
      updatedAt: now,
    }
  }

  // ── Start execution ──
  async startExecution(
    strategy: Strategy,
    humanInput?: string,
  ): Promise<ExecutionRun> {
    const roles = await store.listRoles(this.projectId)

    const run: ExecutionRun = {
      id: uuid(),
      strategyId: strategy.id,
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

    await store.saveExecution(this.projectId, run)

    broadcast({
      type: 'execution:status',
      projectId: this.projectId,
      payload: { status: 'running', runId: run.id },
    })

    // Build context and run asynchronously
    const ctx: ExecutionContext = {
      projectId: this.projectId,
      run,
      strategy,
      roles,
      agentStates: new Map(),
      depth: 0,
      visited: new Set(),
      branchDecisions: [],
      intermediateResults: new Map(),
    }

    if (humanInput) {
      ctx.intermediateResults.set('humanInput', humanInput)
    }

    this.execute(ctx).catch((err) => {
      console.error('[WorkflowEngine] Execution failed:', err)
    })

    return run
  }

  // ── Main execution loop ──
  private async execute(ctx: ExecutionContext): Promise<void> {
    const startNode = ctx.strategy.nodes.find((n) => n.type === 'start')
    if (!startNode) {
      throw new Error('No start node found in strategy')
    }

    try {
      await this.walkNode(ctx, startNode.id)

      ctx.run.status = 'completed'
      ctx.run.completedAt = new Date().toISOString()
      await store.saveExecution(ctx.projectId, ctx.run)

      broadcast({
        type: 'execution:status',
        projectId: ctx.projectId,
        payload: { status: 'completed', runId: ctx.run.id },
      })
    } catch (err) {
      ctx.run.status = 'failed'
      ctx.run.completedAt = new Date().toISOString()
      await store.saveExecution(ctx.projectId, ctx.run)

      broadcast({
        type: 'execution:status',
        projectId: ctx.projectId,
        payload: { status: 'failed', runId: ctx.run.id, error: String(err) },
      })
    }
  }

  // ── Walk a single node ──
  private async walkNode(ctx: ExecutionContext, nodeId: string): Promise<void> {
    if (ctx.depth > 100) {
      throw new Error('Max execution depth exceeded (possible infinite loop)')
    }
    if (ctx.run.status !== 'running') return

    const node = ctx.strategy.nodes.find((n) => n.id === nodeId)
    if (!node) return

    // Detect loops
    if (ctx.visited.has(nodeId)) {
      // Allow revisiting decision nodes (loop backs)
      if (node.type !== 'decision') {
        console.warn(`[WorkflowEngine] Loop detected at node ${nodeId}, skipping`)
        return
      }
    }
    ctx.visited.add(nodeId)

    // Broadcast current node
    broadcast({
      type: 'agent:state',
      projectId: ctx.projectId,
      payload: { nodeId, status: 'active' },
    })

    const nodeType = node.type as string
    switch (nodeType) {
      case 'start':
        await this.handleStartNode(ctx, node)
        break
      case 'end':
        await this.handleEndNode(ctx, node)
        break
      case 'role':
        await this.handleRoleNode(ctx, node)
        break
      case 'decision':
        await this.handleDecisionNode(ctx, node)
        break
      case 'fork':
        await this.handleForkNode(ctx, node)
        break
      case 'join':
        await this.handleJoinNode(ctx, node)
        break
      case 'parallel':
        await this.handleParallelNode(ctx, node)
        break
      default:
        console.warn(`[WorkflowEngine] Unknown node type: ${node.type}`)
    }
  }

  // ── Node handlers ──

  private async handleStartNode(ctx: ExecutionContext, node: StrategyNode): Promise<void> {
    this.log(ctx, 'system', '系统', '#6b7280', 'info', `▶ 工作流开始: ${ctx.strategy.name}`)
    await this.followEdges(ctx, node.id, 'data')
  }

  private async handleEndNode(ctx: ExecutionContext, node: StrategyNode): Promise<void> {
    this.log(ctx, 'system', '系统', '#6b7280', 'info', '■ 工作流执行完成')
  }

  private async handleRoleNode(ctx: ExecutionContext, node: StrategyNode): Promise<void> {
    const roleId = node.data.roleId
    if (!roleId) {
      this.log(ctx, 'system', '系统', '#6b7280', 'warn', `角色节点 ${node.data.label} 未配置 roleId`)
      await this.followEdges(ctx, node.id, 'data')
      return
    }

    const role = ctx.roles.find((r) => r.id === roleId) ?? ctx.roles.find((r) => r.type === roleId)
    if (!role) {
      this.log(ctx, 'unknown', node.data.label ?? '未知', '#6b7280', 'warn', `未找到角色: ${roleId}`)
      await this.followEdges(ctx, node.id, 'data')
      return
    }

    // Update state: thinking
    this.updateAgentState(ctx, role.id, { status: 'thinking' })

    // Try to spawn a real agent, fall back to mock
    const agentManager = getAgentManager(ctx.projectId)
    let agentSpawned = false

    try {
      const agent = await agentManager.spawn(role.id, undefined, process.cwd())
      this.log(ctx, role.id, role.name, role.color, 'info',
        `🤖 Agent 已启动: ${role.name} (${agent.id})`)

      // Wait for agent to produce output (simplified: wait for PTY output)
      const output = await this.waitForAgentOutput(agent.id, 5000)
      if (output) {
        this.updateAgentState(ctx, role.id, { status: 'done', lastOutput: output })
        this.log(ctx, role.id, role.name, role.color, 'info', output)
        agentSpawned = true
      }
    } catch {
      // Agent spawn failed, use mock
    }

    if (!agentSpawned) {
      // Mock execution
      await this.delay(800 + Math.random() * 1200)
      this.updateAgentState(ctx, role.id, { status: 'acting' })

      const mockOutput = this.generateMockOutput(role.type, node.data.label)
      this.updateAgentState(ctx, role.id, { status: 'done', lastOutput: mockOutput })
      this.log(ctx, role.id, role.name, role.color, 'info', mockOutput)
    }

    // Execute tools
    for (const tool of role.tools) {
      this.log(ctx, role.id, role.name, role.color, 'tool', `🔧 调用工具: ${tool.name}`)
      try {
        const result = await executeTool(tool, { context: ctx.run.currentState[role.id]?.lastOutput })
        this.log(ctx, role.id, role.name, role.color, result.success ? 'tool' : 'error',
          result.success ? result.output : result.error ?? '工具执行失败')
      } catch (err) {
        this.log(ctx, role.id, role.name, role.color, 'error',
          `工具执行失败: ${err instanceof Error ? err.message : String(err)}`)
      }
    }

    await store.saveExecution(ctx.projectId, ctx.run)
    await this.followEdges(ctx, node.id, 'data')
  }

  private async handleDecisionNode(ctx: ExecutionContext, node: StrategyNode): Promise<void> {
    const condition = node.data.condition ?? 'true'
    this.log(ctx, 'system', '系统', '#6b7280', 'info', `◇ 决策节点: ${node.data.label} (条件: ${condition})`)

    // Evaluate condition (simplified: check intermediate results)
    const result = this.evaluateCondition(condition, ctx)

    ctx.branchDecisions.push({
      nodeId: node.id,
      condition,
      chosenBranch: result ? 'true' : 'false',
      timestamp: new Date().toISOString(),
    })

    this.log(ctx, 'system', '系统', '#6b7280', 'info',
      `  → 决策结果: ${result ? '是' : '否'}`)

    // Follow the matching edge
    const outEdges = this.getOutEdges(ctx, node.id)
    const matchingEdge = outEdges.find((e) =>
      (result && (e.condition === 'true' || e.label === '是')) ||
      (!result && (e.condition === 'false' || e.label === '否'))
    ) ?? outEdges[0]

    if (matchingEdge) {
      ctx.depth++
      await this.walkNode(ctx, matchingEdge.target)
    }
  }

  private async handleForkNode(ctx: ExecutionContext, node: StrategyNode): Promise<void> {
    this.log(ctx, 'system', '系统', '#6b7280', 'info', `⑂ 分叉节点: ${node.data.label}`)
    const outEdges = this.getOutEdges(ctx, node.id)

    // Execute all branches sequentially (parallel would need async coordination)
    for (const edge of outEdges) {
      ctx.depth++
      await this.walkNode(ctx, edge.target)
    }
  }

  private async handleJoinNode(ctx: ExecutionContext, node: StrategyNode): Promise<void> {
    this.log(ctx, 'system', '系统', '#6b7280', 'info', `⑃ 汇聚节点: ${node.data.label}`)
    await this.followEdges(ctx, node.id, 'data')
  }

  private async handleParallelNode(ctx: ExecutionContext, node: StrategyNode): Promise<void> {
    this.log(ctx, 'system', '系统', '#6b7280', 'info', `═ 并行节点: ${node.data.label}`)
    const outEdges = this.getOutEdges(ctx, node.id)

    // Execute all branches in parallel
    await Promise.all(outEdges.map((edge) => {
      ctx.depth++
      return this.walkNode(ctx, edge.target)
    }))
  }

  // ── Helpers ──

  private async followEdges(ctx: ExecutionContext, nodeId: string, flowType?: string): Promise<void> {
    const edges = this.getOutEdges(ctx, nodeId).filter(
      (e) => !flowType || !e.flowType || e.flowType === flowType,
    )

    for (const edge of edges) {
      if (ctx.run.status !== 'running') break
      await this.delay(300) // Small delay between nodes for visual effect
      ctx.depth++
      await this.walkNode(ctx, edge.target)
    }
  }

  private getOutEdges(ctx: ExecutionContext, nodeId: string): StrategyEdge[] {
    return ctx.strategy.edges.filter((e) => e.source === nodeId)
  }

  private updateAgentState(ctx: ExecutionContext, roleId: string, update: Partial<AgentState>): void {
    const current = ctx.run.currentState[roleId] ?? {
      roleId,
      status: 'idle',
      lastOutput: '',
      context: [],
    }
    ctx.run.currentState[roleId] = { ...current, ...update }
    ctx.agentStates.set(roleId, ctx.run.currentState[roleId])

    broadcast({
      type: 'agent:state',
      projectId: ctx.projectId,
      payload: ctx.run.currentState[roleId],
    })
  }

  private log(
    ctx: ExecutionContext,
    roleId: string,
    roleName: string,
    roleColor: string,
    level: LogEntry['level'],
    content: string,
  ): void {
    const entry: LogEntry = {
      id: uuid(),
      timestamp: new Date().toISOString(),
      roleId,
      roleName,
      roleColor,
      level,
      content,
    }
    ctx.run.logs.push(entry)
    broadcast({ type: 'log:append', projectId: ctx.projectId, payload: entry })
  }

  private evaluateCondition(condition: string, ctx: ExecutionContext): boolean {
    // Simplified condition evaluation
    // Check intermediate results
    if (condition === 'true') return true
    if (condition === 'false') return false

    // Check if a previous result satisfies a threshold
    if (condition.includes('>=')) {
      const [, thresholdStr] = condition.split('>=')
      const threshold = parseFloat(thresholdStr)
      // Mock: random quality score
      const quality = ctx.intermediateResults.get('quality') as number ?? (Math.random() * 10)
      ctx.intermediateResults.set('quality', quality)
      return quality >= threshold
    }

    // Check intermediate results map
    if (ctx.intermediateResults.has(condition)) {
      return Boolean(ctx.intermediateResults.get(condition))
    }

    // Default: true
    return true
  }

  private generateMockOutput(roleType: string, label: string): string {
    const responses: Record<string, string[]> = {
      questioner: [
        '已收集到用户需求，核心功能点 3 个，优先级已排序。',
        '需求澄清完成，边界条件已明确。',
        '用户反馈已整理，新增 2 个可选需求。',
      ],
      planner: [
        `已制定执行计划：${label} 分为 3 个子任务，预计耗时 2 小时。`,
        '任务拆解完成，依赖关系已识别，关键路径已标注。',
        '风险评估完成，识别到 2 个潜在风险点，已制定应对方案。',
      ],
      executor: [
        `${label} 执行完成，代码已提交，所有测试通过。`,
        '功能实现完毕，代码覆盖率 85%，CI 检查全部通过。',
        '开发任务已完成，已提交 PR，等待代码审查。',
      ],
      evaluator: [
        '质量评估完成：代码评分 8/10，建议补充错误边界处理。',
        '测试覆盖率 78%，性能测试通过，响应时间 < 200ms。',
        '审查通过，所有验收标准已满足。',
      ],
      inspector: [
        '审查结果：执行质量合格，建议继续下一步。',
        '决策：通过。所有检查项已完成，可以进入下一阶段。',
        '发现 1 个潜在问题，建议修复后继续。',
      ],
    }

    const roleResponses = responses[roleType] ?? [`[${label}] 执行完成。`]
    return roleResponses[Math.floor(Math.random() * roleResponses.length)]
  }

  private async waitForAgentOutput(agentId: string, timeoutMs: number): Promise<string | null> {
    return new Promise((resolve) => {
      const bus = getMessageBus(this.projectId)
      let resolved = false

      const timer = setTimeout(() => {
        if (!resolved) {
          resolved = true
          resolve(null)
        }
      }, timeoutMs)

      const handler = (msg: { from: string; content: string }) => {
        if (msg.from === agentId && !resolved) {
          resolved = true
          clearTimeout(timer)
          resolve(msg.content)
        }
      }

      // Subscribe temporarily
      bus.subscribe(`__workflow_${agentId}`, handler)
    })
  }

  private delay(ms: number): Promise<void> {
    return new Promise((r) => setTimeout(r, ms))
  }
}

// ── Singleton per project ──
const engines = new Map<string, WorkflowEngine>()

export function getWorkflowEngine(projectId: string): WorkflowEngine {
  if (!engines.has(projectId)) {
    engines.set(projectId, new WorkflowEngine(projectId))
  }
  return engines.get(projectId)!
}
