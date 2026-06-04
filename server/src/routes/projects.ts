import { Router } from 'express'
import { v4 as uuid } from 'uuid'
import * as store from '../services/store.js'
import type { Project, Role, Strategy } from '../types.js'

const router = Router()

const defaultRoles: Role[] = [
  {
    id: 'questioner',
    name: '提问者',
    type: 'questioner',
    color: '#3B82F6',
    model: 'claude-3-5-sonnet',
    systemPrompt: '你是一个善于提问的分析师。你的任务是深入理解用户需求，提出有洞察力的问题，帮助明确任务目标和约束条件。',
    contextConfig: { maxTokens: 8192, includeFiles: [], summarization: true },
    tools: [
      { id: 'web_search', type: 'builtin', name: 'web_search', description: '网络搜索', config: { name: 'web_search' } },
      { id: 'context_manage', type: 'builtin', name: 'context_manage', description: '上下文管理', config: { name: 'context_manage' } },
    ],
  },
  {
    id: 'planner',
    name: '计划者',
    type: 'planner',
    color: '#8B5CF6',
    model: 'claude-3-5-sonnet',
    systemPrompt: '你是一个优秀的计划者。你的任务是根据需求制定详细的执行计划，将复杂任务分解为可执行的步骤，并合理安排资源。',
    contextConfig: { maxTokens: 8192, includeFiles: [], summarization: true },
    tools: [
      { id: 'file_write', type: 'builtin', name: 'file_write', description: '文件写入', config: { name: 'file_write' } },
      { id: 'context_manage', type: 'builtin', name: 'context_manage', description: '上下文管理', config: { name: 'context_manage' } },
    ],
  },
  {
    id: 'executor',
    name: '执行者',
    type: 'executor',
    color: '#10B981',
    model: 'claude-3-5-sonnet',
    systemPrompt: '你是一个高效的执行者。你的任务是按照计划执行具体任务，编写高质量代码，完成实际工作。',
    contextConfig: { maxTokens: 8192, includeFiles: [], summarization: true },
    tools: [
      { id: 'code_exec', type: 'builtin', name: 'code_exec', description: '代码执行', config: { name: 'code_exec' } },
      { id: 'file_write', type: 'builtin', name: 'file_write', description: '文件写入', config: { name: 'file_write' } },
      { id: 'file_read', type: 'builtin', name: 'file_read', description: '文件读取', config: { name: 'file_read' } },
    ],
  },
  {
    id: 'evaluator',
    name: '评价者',
    type: 'evaluator',
    color: '#F59E0B',
    model: 'claude-3-5-sonnet',
    systemPrompt: '你是一个严谨的评价者。你的任务是评估工作成果的质量，检查是否符合要求，并提供具体的改进建议。',
    contextConfig: { maxTokens: 8192, includeFiles: [], summarization: true },
    tools: [
      { id: 'file_read', type: 'builtin', name: 'file_read', description: '文件读取', config: { name: 'file_read' } },
      { id: 'context_manage', type: 'builtin', name: 'context_manage', description: '上下文管理', config: { name: 'context_manage' } },
    ],
  },
  {
    id: 'inspector',
    name: '检察官',
    type: 'inspector',
    color: '#EF4444',
    model: 'claude-3-5-sonnet',
    systemPrompt: '你是一个严格的检察官。你的任务是审查最终结果，确保所有要求都已满足，进行最终验收。',
    contextConfig: { maxTokens: 8192, includeFiles: [], summarization: true },
    tools: [
      { id: 'file_read', type: 'builtin', name: 'file_read', description: '文件读取', config: { name: 'file_read' } },
      { id: 'context_manage', type: 'builtin', name: 'context_manage', description: '上下文管理', config: { name: 'context_manage' } },
    ],
  },
]

const defaultStrategies: Strategy[] = [
  {
    id: 'preset-basic',
    name: '基础执行流程',
    description: '简单的执行流程：计划 -> 执行 -> 评价',
    nodes: [
      { id: 'start', type: 'start', position: { x: 400, y: 20 }, data: { label: '开始' } },
      { id: 'planner', type: 'role', position: { x: 400, y: 120 }, data: { label: '制定计划', roleId: 'planner' } },
      { id: 'executor', type: 'role', position: { x: 400, y: 220 }, data: { label: '执行任务', roleId: 'executor' } },
      { id: 'evaluator', type: 'role', position: { x: 400, y: 320 }, data: { label: '质量评估', roleId: 'evaluator' } },
      { id: 'end', type: 'end', position: { x: 400, y: 420 }, data: { label: '完成' } },
    ],
    edges: [
      { id: 'e1', source: 'start', target: 'planner', animated: true },
      { id: 'e2', source: 'planner', target: 'executor', animated: true },
      { id: 'e3', source: 'executor', target: 'evaluator', animated: true },
      { id: 'e4', source: 'evaluator', target: 'end', animated: true },
    ],
    isPreset: true,
  },
  {
    id: 'preset-research',
    name: '研究分析流程',
    description: '用于研究和分析类任务：分析 -> 研究 -> 总结',
    nodes: [
      { id: 'start', type: 'start', position: { x: 400, y: 20 }, data: { label: '开始' } },
      { id: 'questioner', type: 'role', position: { x: 400, y: 120 }, data: { label: '需求分析', roleId: 'questioner' } },
      { id: 'executor', type: 'role', position: { x: 400, y: 220 }, data: { label: '执行研究', roleId: 'executor' } },
      { id: 'evaluator', type: 'role', position: { x: 400, y: 320 }, data: { label: '分析评估', roleId: 'evaluator' } },
      { id: 'end', type: 'end', position: { x: 400, y: 420 }, data: { label: '完成' } },
    ],
    edges: [
      { id: 'e1', source: 'start', target: 'questioner', animated: true },
      { id: 'e2', source: 'questioner', target: 'executor', animated: true },
      { id: 'e3', source: 'executor', target: 'evaluator', animated: true },
      { id: 'e4', source: 'evaluator', target: 'end', animated: true },
    ],
    isPreset: true,
  },
  {
    id: 'preset-full',
    name: '完整协作流程',
    description: '完整的五角色协作流程：提问 -> 计划 -> 执行 -> 评价 -> 审查',
    nodes: [
      { id: 'start', type: 'start', position: { x: 400, y: 20 }, data: { label: '开始' } },
      { id: 'questioner', type: 'role', position: { x: 400, y: 100 }, data: { label: '需求分析', roleId: 'questioner' } },
      { id: 'planner', type: 'role', position: { x: 400, y: 180 }, data: { label: '制定计划', roleId: 'planner' } },
      { id: 'executor', type: 'role', position: { x: 400, y: 260 }, data: { label: '执行任务', roleId: 'executor' } },
      { id: 'evaluator', type: 'role', position: { x: 400, y: 340 }, data: { label: '质量评估', roleId: 'evaluator' } },
      { id: 'inspector', type: 'role', position: { x: 400, y: 420 }, data: { label: '结果审查', roleId: 'inspector' } },
      { id: 'end', type: 'end', position: { x: 400, y: 500 }, data: { label: '完成' } },
    ],
    edges: [
      { id: 'e1', source: 'start', target: 'questioner', animated: true },
      { id: 'e2', source: 'questioner', target: 'planner', animated: true },
      { id: 'e3', source: 'planner', target: 'executor', animated: true },
      { id: 'e4', source: 'executor', target: 'evaluator', animated: true },
      { id: 'e5', source: 'evaluator', target: 'inspector', animated: true },
      { id: 'e6', source: 'inspector', target: 'end', animated: true },
    ],
    isPreset: true,
  },
]

// GET /api/projects
router.get('/', async (_req, res) => {
  const projects = await store.listProjects()
  res.json(projects)
})

// GET /api/projects/:id
router.get('/:id', async (req, res) => {
  const project = await store.getProject(req.params.id)
  if (!project) return res.status(404).json({ error: 'Project not found' })
  res.json(project)
})

// POST /api/projects
router.post('/', async (req, res) => {
  const { name, goal } = req.body
  const now = new Date().toISOString()

  const project: Project = {
    id: uuid(),
    name: name || 'New Project',
    goal: goal || '',
    status: 'idle',
    createdAt: now,
    updatedAt: now,
  }

  await store.saveProject(project)

  // Create default roles
  await store.saveRoles(project.id, defaultRoles)

  // Create default strategies
  await store.saveStrategies(project.id, defaultStrategies)

  // Create default .agents directory files
  await store.writeSharedFile(project.id, 'plan.json', JSON.stringify({ tasks: [] }, null, 2))
  await store.writeSharedFile(project.id, 'status.json', JSON.stringify({ phase: 'init', progress: 0 }, null, 2))

  res.status(201).json(project)
})

// PUT /api/projects/:id
router.put('/:id', async (req, res) => {
  const existing = await store.getProject(req.params.id)
  if (!existing) return res.status(404).json({ error: 'Project not found' })

  const updated: Project = {
    ...existing,
    ...req.body,
    id: existing.id,
    createdAt: existing.createdAt,
    updatedAt: new Date().toISOString(),
  }

  await store.saveProject(updated)
  res.json(updated)
})

// DELETE /api/projects/:id
router.delete('/:id', async (req, res) => {
  const existing = await store.getProject(req.params.id)
  if (!existing) return res.status(404).json({ error: 'Project not found' })

  await store.deleteProject(req.params.id)
  res.status(204).send()
})

export default router
