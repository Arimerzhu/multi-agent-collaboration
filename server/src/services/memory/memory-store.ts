import { readFile, writeFile, mkdir, readdir, unlink } from 'fs/promises'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { existsSync } from 'fs'
import { v4 as uuid } from 'uuid'
import type {
  MemoryNode,
  AgentMemorySpace,
  ProjectMemory,
  UserMemory,
  PlatformMemory,
  CompressionRecord,
  MemoryQuery,
  MemoryStats,
  MemoryLevel,
  MemoryNodeType,
} from './memory-types.js'

const DATA_DIR = join(dirname(fileURLToPath(import.meta.url)), '../../../data/memory')

// ── 目录结构 ──
// data/memory/
//   platform.json
//   user.json
//   projects/{projectId}/
//     project.json
//     agents/{agentId}.json
//     compressions.json

function projectMemoryDir(projectId: string): string {
  return join(DATA_DIR, 'projects', projectId)
}

function agentMemoryPath(projectId: string, agentId: string): string {
  return join(projectMemoryDir(projectId), 'agents', `${agentId}.json`)
}

async function ensureDir(dir: string): Promise<void> {
  if (!existsSync(dir)) {
    await mkdir(dir, { recursive: true })
  }
}

async function readJSON<T>(path: string): Promise<T | null> {
  try {
    const data = await readFile(path, 'utf-8')
    return JSON.parse(data) as T
  } catch {
    return null
  }
}

async function writeJSON<T>(path: string, data: T): Promise<void> {
  await ensureDir(join(path, '..'))
  await writeFile(path, JSON.stringify(data, null, 2), 'utf-8')
}

// ── Memory Node CRUD ──

export async function saveMemoryNode(node: MemoryNode): Promise<void> {
  // Save to appropriate level
  if (node.level === 'platform') {
    const mem = await getPlatformMemory()
    mem.sharedKnowledge = mem.sharedKnowledge.filter((n) => n.id !== node.id)
    mem.sharedKnowledge.push(node)
    await savePlatformMemory(mem)
  } else if (node.level === 'user') {
    const mem = await getUserMemory()
    mem.preferences = mem.preferences.filter((n) => n.id !== node.id)
    mem.preferences.push(node)
    await saveUserMemory(mem)
  } else if (node.level === 'project' && node.projectId) {
    const mem = await getProjectMemory(node.projectId)
    mem.knowledgeBase = mem.knowledgeBase.filter((n) => n.id !== node.id)
    mem.knowledgeBase.push(node)
    await saveProjectMemory(node.projectId, mem)
  } else if (node.level === 'agent' && node.agentId && node.projectId) {
    const space = await getAgentMemorySpace(node.projectId, node.agentId)
    space.shortTerm = space.shortTerm.filter((n) => n.id !== node.id)
    space.shortTerm.push(node)
    await saveAgentMemorySpace(node.projectId, node.agentId, space)
  }
}

export async function queryMemory(query: MemoryQuery): Promise<MemoryNode[]> {
  const allNodes = await collectAllNodes(query.projectId)
  let results = allNodes

  if (query.level) {
    results = results.filter((n) => n.level === query.level)
  }
  if (query.agentId) {
    results = results.filter((n) => n.agentId === query.agentId)
  }
  if (query.projectId) {
    results = results.filter((n) => n.projectId === query.projectId)
  }
  if (query.workflowId) {
    results = results.filter((n) => n.workflowId === query.workflowId)
  }
  if (query.executionId) {
    results = results.filter((n) => n.executionId === query.executionId)
  }
  if (query.type) {
    results = results.filter((n) => n.type === query.type)
  }
  if (query.since) {
    results = results.filter((n) => n.timestamp >= query.since!)
  }
  if (query.until) {
    results = results.filter((n) => n.timestamp <= query.until!)
  }
  if (query.minImportance !== undefined) {
    results = results.filter((n) => n.importance >= query.minImportance!)
  }
  if (query.search) {
    const q = query.search.toLowerCase()
    results = results.filter((n) => n.content.toLowerCase().includes(q))
  }

  // Sort by importance desc, then timestamp desc
  results.sort((a, b) => b.importance - a.importance || b.timestamp.localeCompare(a.timestamp))

  if (query.limit) {
    results = results.slice(0, query.limit)
  }

  return results
}

export async function deleteMemoryNode(nodeId: string): Promise<boolean> {
  // Search all levels
  const platform = await getPlatformMemory()
  const before1 = platform.sharedKnowledge.length
  platform.sharedKnowledge = platform.sharedKnowledge.filter((n) => n.id !== nodeId)
  if (platform.sharedKnowledge.length !== before1) {
    await savePlatformMemory(platform)
    return true
  }

  const user = await getUserMemory()
  const before2 = user.preferences.length
  user.preferences = user.preferences.filter((n) => n.id !== nodeId)
  if (user.preferences.length !== before2) {
    await saveUserMemory(user)
    return true
  }

  // Search project memories
  const projectsDir = join(DATA_DIR, 'projects')
  if (existsSync(projectsDir)) {
    const projects = await readdir(projectsDir)
    for (const pid of projects) {
      const pMem = await getProjectMemory(pid)
      const before = pMem.knowledgeBase.length
      pMem.knowledgeBase = pMem.knowledgeBase.filter((n) => n.id !== nodeId)
      if (pMem.knowledgeBase.length !== before) {
        await saveProjectMemory(pid, pMem)
        return true
      }

      // Search agent memories
      const agentsDir = join(projectsDir, pid, 'agents')
      if (existsSync(agentsDir)) {
        const agents = await readdir(agentsDir)
        for (const aidFile of agents) {
          const aid = aidFile.replace('.json', '')
          const aMem = await getAgentMemorySpace(pid, aid)
          const beforeA = aMem.shortTerm.length + aMem.longTerm.length
          aMem.shortTerm = aMem.shortTerm.filter((n) => n.id !== nodeId)
          aMem.longTerm = aMem.longTerm.filter((n) => n.id !== nodeId)
          if (aMem.shortTerm.length + aMem.longTerm.length !== beforeA) {
            await saveAgentMemorySpace(pid, aid, aMem)
            return true
          }
        }
      }
    }
  }

  return false
}

// ── Agent Memory Space ──

export async function getAgentMemorySpace(
  projectId: string,
  agentId: string,
): Promise<AgentMemorySpace> {
  const path = agentMemoryPath(projectId, agentId)
  const existing = await readJSON<AgentMemorySpace>(path)
  if (existing) return existing

  return {
    agentId,
    projectId,
    shortTerm: [],
    longTerm: [],
    preferences: [],
    contextWindow: 8192,
    compressedContext: '',
  }
}

export async function saveAgentMemorySpace(
  projectId: string,
  agentId: string,
  space: AgentMemorySpace,
): Promise<void> {
  await writeJSON(agentMemoryPath(projectId, agentId), space)
}

export async function deleteAgentMemorySpace(projectId: string, agentId: string): Promise<void> {
  const path = agentMemoryPath(projectId, agentId)
  if (existsSync(path)) {
    await unlink(path)
  }
}

// ── Project Memory ──

export async function getProjectMemory(projectId: string): Promise<ProjectMemory> {
  const path = join(projectMemoryDir(projectId), 'project.json')
  const existing = await readJSON<ProjectMemory>(path)
  if (existing) return existing

  return {
    projectId,
    knowledgeBase: [],
    executionHistory: [],
    branchDecisions: [],
    documents: [],
  }
}

export async function saveProjectMemory(projectId: string, mem: ProjectMemory): Promise<void> {
  await writeJSON(join(projectMemoryDir(projectId), 'project.json'), mem)
}

// ── User Memory ──

export async function getUserMemory(): Promise<UserMemory> {
  const path = join(DATA_DIR, 'user.json')
  const existing = await readJSON<UserMemory>(path)
  if (existing) return existing

  return {
    preferences: [],
    frequentPatterns: [],
    agentPreferences: {},
  }
}

export async function saveUserMemory(mem: UserMemory): Promise<void> {
  await writeJSON(join(DATA_DIR, 'user.json'), mem)
}

// ── Platform Memory ──

export async function getPlatformMemory(): Promise<PlatformMemory> {
  const path = join(DATA_DIR, 'platform.json')
  const existing = await readJSON<PlatformMemory>(path)
  if (existing) return existing

  return {
    systemConfig: {},
    toolRegistry: [],
    projectTemplates: [],
    sharedKnowledge: [],
  }
}

export async function savePlatformMemory(mem: PlatformMemory): Promise<void> {
  await writeJSON(join(DATA_DIR, 'platform.json'), mem)
}

// ── Compression Records ──

export async function saveCompressionRecord(
  projectId: string,
  record: CompressionRecord,
): Promise<void> {
  const path = join(projectMemoryDir(projectId), 'compressions.json')
  const records = await readJSON<CompressionRecord[]>(path) ?? []
  records.push(record)
  await writeJSON(path, records)
}

export async function getCompressionRecords(
  projectId: string,
  agentId?: string,
): Promise<CompressionRecord[]> {
  const path = join(projectMemoryDir(projectId), 'compressions.json')
  const records = await readJSON<CompressionRecord[]>(path) ?? []
  if (agentId) {
    return records.filter((r) => r.agentId === agentId)
  }
  return records
}

// ── Statistics ──

export async function getMemoryStats(projectId?: string): Promise<MemoryStats> {
  const allNodes = await collectAllNodes(projectId)
  const byLevel: Record<MemoryLevel, number> = { platform: 0, user: 0, project: 0, agent: 0 }
  const byType: Record<MemoryNodeType, number> = {
    fact: 0, dialogue: 0, task: 0, preference: 0, context: 0, result: 0,
  }

  let totalTokens = 0
  let lastActivity = ''

  for (const node of allNodes) {
    byLevel[node.level]++
    byType[node.type]++
    totalTokens += node.tokens
    if (node.timestamp > lastActivity) lastActivity = node.timestamp
  }

  let compressionCount = 0
  if (projectId) {
    const records = await getCompressionRecords(projectId)
    compressionCount = records.length
  }

  return {
    totalNodes: allNodes.length,
    byLevel,
    byType,
    totalTokens,
    compressionCount,
    lastActivity,
  }
}

// ── Helpers ──

async function collectAllNodes(projectId?: string): Promise<MemoryNode[]> {
  const nodes: MemoryNode[] = []

  // Platform
  const platform = await getPlatformMemory()
  nodes.push(...platform.sharedKnowledge)

  // User
  const user = await getUserMemory()
  nodes.push(...user.preferences)

  // Projects
  if (projectId) {
    const pMem = await getProjectMemory(projectId)
    nodes.push(...pMem.knowledgeBase)
    nodes.push(...pMem.executionHistory)
    nodes.push(...pMem.branchDecisions)

    // Agents
    const agentsDir = join(DATA_DIR, 'projects', projectId, 'agents')
    if (existsSync(agentsDir)) {
      const agentFiles = await readdir(agentsDir)
      for (const file of agentFiles) {
        if (!file.endsWith('.json')) continue
        const agentId = file.replace('.json', '')
        const aMem = await getAgentMemorySpace(projectId, agentId)
        nodes.push(...aMem.shortTerm)
        nodes.push(...aMem.longTerm)
        nodes.push(...aMem.preferences)
      }
    }
  } else {
    // All projects
    const projectsDir = join(DATA_DIR, 'projects')
    if (existsSync(projectsDir)) {
      const projects = await readdir(projectsDir)
      for (const pid of projects) {
        const pMem = await getProjectMemory(pid)
        nodes.push(...pMem.knowledgeBase)
        nodes.push(...pMem.executionHistory)
        nodes.push(...pMem.branchDecisions)
      }
    }
  }

  return nodes
}
