import { v4 as uuid } from 'uuid'
import * as store from './memory-store.js'
import type {
  MemoryNode,
  MemoryLevel,
  MemoryNodeType,
  AgentMemorySpace,
  CompressionRecord,
  MemoryQuery,
  MemoryStats,
} from './memory-types.js'

// ── Token 估算（简单实现：1 token ≈ 4 字符） ──
function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4)
}

// ── 重要性评估 ──
function assessImportance(content: string, type: MemoryNodeType): number {
  let score = 0.5

  // Type-based base score
  const typeScores: Record<MemoryNodeType, number> = {
    fact: 0.7,
    result: 0.8,
    task: 0.6,
    preference: 0.9,
    context: 0.4,
    dialogue: 0.3,
  }
  score = typeScores[type] ?? 0.5

  // Length bonus (longer content tends to be more informative)
  if (content.length > 200) score += 0.1
  if (content.length > 500) score += 0.05

  // Keyword boosts
  const importantKeywords = ['决定', '决策', '结论', '结果', '完成', '失败', '错误', '重要', '关键']
  for (const kw of importantKeywords) {
    if (content.includes(kw)) {
      score += 0.05
      break
    }
  }

  return Math.min(1, score)
}

// ── Memory Manager ──

export class MemoryManager {
  private projectId: string

  constructor(projectId: string) {
    this.projectId = projectId
  }

  // ── 创建记忆节点 ──
  async remember(params: {
    level: MemoryLevel
    type: MemoryNodeType
    content: string
    agentId?: string
    workflowId?: string
    executionId?: string
    relations?: string[]
    metadata?: Record<string, unknown>
  }): Promise<MemoryNode> {
    const node: MemoryNode = {
      id: uuid(),
      level: params.level,
      type: params.type,
      content: params.content,
      agentId: params.agentId,
      projectId: this.projectId,
      workflowId: params.workflowId,
      executionId: params.executionId,
      timestamp: new Date().toISOString(),
      importance: assessImportance(params.content, params.type),
      tokens: estimateTokens(params.content),
      relations: params.relations ?? [],
      metadata: params.metadata ?? {},
    }

    await store.saveMemoryNode(node)
    return node
  }

  // ── 查询记忆 ──
  async recall(query: MemoryQuery): Promise<MemoryNode[]> {
    return store.queryMemory({ ...query, projectId: this.projectId })
  }

  // ── 获取智能体上下文（用于注入到 prompt） ──
  async getAgentContext(agentId: string, maxTokens = 4096): Promise<string> {
    const space = await store.getAgentMemorySpace(this.projectId, agentId)

    // Combine long-term + short-term, sorted by importance
    const allNodes = [...space.longTerm, ...space.shortTerm]
    allNodes.sort((a, b) => b.importance - a.importance)

    let totalTokens = 0
    const selected: MemoryNode[] = []

    for (const node of allNodes) {
      if (totalTokens + node.tokens > maxTokens) break
      selected.push(node)
      totalTokens += node.tokens
    }

    if (selected.length === 0) {
      return space.compressedContext || '（无历史记忆）'
    }

    // Format as context
    const lines = selected.map((n) => {
      const time = new Date(n.timestamp).toLocaleString('zh-CN')
      return `[${time}] ${n.content}`
    })

    return lines.join('\n')
  }

  // ── 上下文压缩 ──
  async compressContext(agentId: string): Promise<CompressionRecord> {
    const space = await store.getAgentMemorySpace(this.projectId, agentId)

    const allNodes = [...space.shortTerm]
    const originalTokens = allNodes.reduce((sum, n) => sum + n.tokens, 0)
    const originalCount = allNodes.length

    if (originalTokens <= space.contextWindow) {
      // No compression needed
      return {
        id: uuid(),
        agentId,
        projectId: this.projectId,
        originalTokens,
        compressedTokens: originalTokens,
        originalCount,
        compressedCount: originalCount,
        strategy: 'summarize',
        timestamp: new Date().toISOString(),
        summary: '上下文未超出窗口，无需压缩',
      }
    }

    // Compression strategy: keep high-importance, summarize low-importance
    allNodes.sort((a, b) => b.importance - a.importance)

    const kept: MemoryNode[] = []
    const toCompress: MemoryNode[] = []
    let runningTokens = 0

    for (const node of allNodes) {
      if (runningTokens + node.tokens <= space.contextWindow * 0.7) {
        kept.push(node)
        runningTokens += node.tokens
      } else {
        toCompress.push(node)
      }
    }

    // Move compressed nodes to long-term
    const summary = this.summarizeNodes(toCompress)
    const summaryNode: MemoryNode = {
      id: uuid(),
      level: 'agent',
      type: 'context',
      content: `[记忆摘要] ${summary}`,
      agentId,
      projectId: this.projectId,
      timestamp: new Date().toISOString(),
      importance: 0.6,
      tokens: estimateTokens(summary),
      relations: toCompress.map((n) => n.id),
      metadata: { compressed: true, originalCount: toCompress.length },
    }

    // Update space
    space.shortTerm = kept
    space.longTerm.push(summaryNode)
    space.compressedContext = this.buildCompressedContext(kept, summary)
    space.lastCompressedAt = new Date().toISOString()

    await store.saveAgentMemorySpace(this.projectId, agentId, space)

    const record: CompressionRecord = {
      id: uuid(),
      agentId,
      projectId: this.projectId,
      originalTokens,
      compressedTokens: kept.reduce((sum, n) => sum + n.tokens, 0) + summaryNode.tokens,
      originalCount,
      compressedCount: kept.length + 1,
      strategy: 'summarize',
      timestamp: new Date().toISOString(),
      summary,
    }

    await store.saveCompressionRecord(this.projectId, record)
    return record
  }

  // ── 从执行日志自动提取记忆 ──
  async extractFromExecution(
    agentId: string,
    executionId: string,
    logs: Array<{ level: string; content: string; timestamp: string }>,
  ): Promise<MemoryNode[]> {
    const nodes: MemoryNode[] = []

    for (const log of logs) {
      // Extract meaningful content
      if (log.level === 'error') {
        nodes.push(await this.remember({
          level: 'agent',
          type: 'result',
          content: `执行错误: ${log.content}`,
          agentId,
          executionId,
          metadata: { source: 'execution_log', logLevel: log.level },
        }))
      } else if (log.content.includes('完成') || log.content.includes('通过')) {
        nodes.push(await this.remember({
          level: 'agent',
          type: 'result',
          content: log.content,
          agentId,
          executionId,
          metadata: { source: 'execution_log', logLevel: log.level },
        }))
      }
    }

    return nodes
  }

  // ── 获取统计 ──
  async getStats(): Promise<MemoryStats> {
    return store.getMemoryStats(this.projectId)
  }

  // ── 删除记忆 ──
  async forget(nodeId: string): Promise<boolean> {
    return store.deleteMemoryNode(nodeId)
  }

  // ── 获取智能体记忆空间 ──
  async getAgentSpace(agentId: string): Promise<AgentMemorySpace> {
    return store.getAgentMemorySpace(this.projectId, agentId)
  }

  // ── 更新智能体偏好 ──
  async setAgentPreference(agentId: string, key: string, value: string): Promise<void> {
    const space = await store.getAgentMemorySpace(this.projectId, agentId)
    const existing = space.preferences.find(
      (n) => n.metadata.key === key,
    )
    if (existing) {
      existing.content = value
      existing.timestamp = new Date().toISOString()
    } else {
      space.preferences.push({
        id: uuid(),
        level: 'agent',
        type: 'preference',
        content: value,
        agentId,
        projectId: this.projectId,
        timestamp: new Date().toISOString(),
        importance: 0.9,
        tokens: estimateTokens(value),
        relations: [],
        metadata: { key },
      })
    }
    await store.saveAgentMemorySpace(this.projectId, agentId, space)
  }

  // ── Private helpers ──

  private summarizeNodes(nodes: MemoryNode[]): string {
    if (nodes.length === 0) return '无内容'

    const parts: string[] = []
    const byType: Partial<Record<MemoryNodeType, MemoryNode[]>> = {}

    for (const n of nodes) {
      const list = byType[n.type] ?? []
      list.push(n)
      byType[n.type] = list
    }

    for (const [type, list] of Object.entries(byType)) {
      if (list!.length === 0) continue
      const preview = list!.slice(0, 3).map((n) => n.content.slice(0, 80)).join('; ')
      parts.push(`[${type}] ${list!.length} 条: ${preview}${list!.length > 3 ? '...' : ''}`)
    }

    return parts.join(' | ')
  }

  private buildCompressedContext(kept: MemoryNode[], summary: string): string {
    const lines = kept.map((n) => n.content.slice(0, 200))
    lines.push(`\n[历史摘要] ${summary}`)
    return lines.join('\n')
  }
}

// ── Singleton per project ──
const managers = new Map<string, MemoryManager>()

export function getMemoryManager(projectId: string): MemoryManager {
  if (!managers.has(projectId)) {
    managers.set(projectId, new MemoryManager(projectId))
  }
  return managers.get(projectId)!
}
