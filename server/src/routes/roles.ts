import { Router } from 'express'
import { v4 as uuid } from 'uuid'
import * as store from '../services/store.js'
import type { Role, RoleType } from '../types.js'

const router = Router()

const DEFAULT_COLORS: Record<RoleType, string> = {
  questioner: '#3b82f6',
  planner: '#8b5cf6',
  executor: '#10b981',
  evaluator: '#f59e0b',
  inspector: '#ef4444',
  custom: '#6b7280',
}

const DEFAULT_PROMPTS: Record<RoleType, string> = {
  questioner: '你是一个提问者。你的职责是提出关键问题，澄清需求，确保团队理解目标。',
  planner: '你是一个计划者。你的职责是分析任务，制定计划，分配资源。',
  executor: '你是一个执行者。你的职责是按照计划执行具体任务，完成代码和操作。',
  evaluator: '你是一个评价者。你的职责是评估结果质量，提供改进建议。',
  inspector: '你是一个检察官。你的职责是审查决策，判断是否继续、回退或终止。',
  custom: '自定义角色。请配置 system prompt。',
}

// GET /api/projects/:projectId/roles
router.get('/:projectId/roles', async (req, res) => {
  const roles = await store.listRoles(req.params.projectId)
  res.json(roles)
})

// POST /api/projects/:projectId/roles
router.post('/:projectId/roles', async (req, res) => {
  const { name, type, systemPrompt, model, color, contextConfig, tools } = req.body
  const roleType: RoleType = type || 'custom'

  const role: Role = {
    id: uuid(),
    name: name || DEFAULT_PROMPTS[roleType].slice(0, 6),
    type: roleType,
    color: color || DEFAULT_COLORS[roleType],
    systemPrompt: systemPrompt || DEFAULT_PROMPTS[roleType],
    model: model || 'claude-sonnet-4-6',
    contextConfig: contextConfig || {
      maxTokens: 4096,
      includeFiles: [],
      summarization: true,
    },
    tools: tools || [],
  }

  const roles = await store.listRoles(req.params.projectId)
  roles.push(role)
  await store.saveRoles(req.params.projectId, roles)

  res.status(201).json(role)
})

// PUT /api/projects/:projectId/roles/:roleId
router.put('/:projectId/roles/:roleId', async (req, res) => {
  const roles = await store.listRoles(req.params.projectId)
  const index = roles.findIndex((r) => r.id === req.params.roleId)
  if (index === -1) return res.status(404).json({ error: 'Role not found' })

  roles[index] = { ...roles[index], ...req.body, id: roles[index].id }
  await store.saveRoles(req.params.projectId, roles)

  res.json(roles[index])
})

// DELETE /api/projects/:projectId/roles/:roleId
router.delete('/:projectId/roles/:roleId', async (req, res) => {
  const roles = await store.listRoles(req.params.projectId)
  const filtered = roles.filter((r) => r.id !== req.params.roleId)
  if (filtered.length === roles.length) return res.status(404).json({ error: 'Role not found' })

  await store.saveRoles(req.params.projectId, filtered)
  res.status(204).send()
})

export default router
