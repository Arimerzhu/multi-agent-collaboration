import { Router } from 'express'
import { v4 as uuid } from 'uuid'
import * as store from '../services/store.js'
import type { Strategy } from '../types.js'

const router = Router()

const PRESET_STRATEGIES: Omit<Strategy, 'id'>[] = [
  {
    name: 'Plan-Execute',
    description: '计划-执行循环：先规划再执行，适合明确目标的任务',
    isPreset: true,
    nodes: [
      { id: 'start', type: 'start', position: { x: 250, y: 0 }, data: { label: '开始' } },
      { id: 'plan', type: 'role', position: { x: 250, y: 100 }, data: { label: '计划者', roleId: 'planner' } },
      { id: 'exec', type: 'role', position: { x: 250, y: 250 }, data: { label: '执行者', roleId: 'executor' } },
      { id: 'eval', type: 'role', position: { x: 250, y: 400 }, data: { label: '评价者', roleId: 'evaluator' } },
      { id: 'decide', type: 'decision', position: { x: 250, y: 550 }, data: { label: '是否完成？', condition: 'quality >= threshold' } },
      { id: 'end', type: 'end', position: { x: 250, y: 700 }, data: { label: '结束' } },
    ],
    edges: [
      { id: 'e1', source: 'start', target: 'plan' },
      { id: 'e2', source: 'plan', target: 'exec' },
      { id: 'e3', source: 'exec', target: 'eval' },
      { id: 'e4', source: 'eval', target: 'decide' },
      { id: 'e5', source: 'decide', target: 'end', label: '是' },
      { id: 'e6', source: 'decide', target: 'plan', label: '否', animated: true },
    ],
  },
  {
    name: 'OODA',
    description: '观察-判断-决策-行动：快速响应循环，适合动态环境',
    isPreset: true,
    nodes: [
      { id: 'start', type: 'start', position: { x: 250, y: 0 }, data: { label: '开始' } },
      { id: 'observe', type: 'role', position: { x: 250, y: 100 }, data: { label: '观察者', roleId: 'questioner' } },
      { id: 'orient', type: 'role', position: { x: 250, y: 250 }, data: { label: '分析者', roleId: 'planner' } },
      { id: 'decide', type: 'role', position: { x: 250, y: 400 }, data: { label: '决策者', roleId: 'inspector' } },
      { id: 'act', type: 'role', position: { x: 250, y: 550 }, data: { label: '执行者', roleId: 'executor' } },
      { id: 'loop', type: 'decision', position: { x: 250, y: 700 }, data: { label: '继续观察？' } },
      { id: 'end', type: 'end', position: { x: 450, y: 700 }, data: { label: '结束' } },
    ],
    edges: [
      { id: 'e1', source: 'start', target: 'observe' },
      { id: 'e2', source: 'observe', target: 'orient' },
      { id: 'e3', source: 'orient', target: 'decide' },
      { id: 'e4', source: 'decide', target: 'act' },
      { id: 'e5', source: 'act', target: 'loop' },
      { id: 'e6', source: 'loop', target: 'observe', label: '是', animated: true },
      { id: 'e7', source: 'loop', target: 'end', label: '否' },
    ],
  },
  {
    name: 'PDCA',
    description: '计划-执行-检查-处理：质量改进循环',
    isPreset: true,
    nodes: [
      { id: 'start', type: 'start', position: { x: 250, y: 0 }, data: { label: '开始' } },
      { id: 'plan', type: 'role', position: { x: 250, y: 100 }, data: { label: '计划', roleId: 'planner' } },
      { id: 'do', type: 'role', position: { x: 250, y: 250 }, data: { label: '执行', roleId: 'executor' } },
      { id: 'check', type: 'role', position: { x: 250, y: 400 }, data: { label: '检查', roleId: 'evaluator' } },
      { id: 'act', type: 'role', position: { x: 250, y: 550 }, data: { label: '处理', roleId: 'inspector' } },
      { id: 'improve', type: 'decision', position: { x: 250, y: 700 }, data: { label: '需要改进？' } },
      { id: 'end', type: 'end', position: { x: 450, y: 700 }, data: { label: '结束' } },
    ],
    edges: [
      { id: 'e1', source: 'start', target: 'plan' },
      { id: 'e2', source: 'plan', target: 'do' },
      { id: 'e3', source: 'do', target: 'check' },
      { id: 'e4', source: 'check', target: 'act' },
      { id: 'e5', source: 'act', target: 'improve' },
      { id: 'e6', source: 'improve', target: 'plan', label: '是', animated: true },
      { id: 'e7', source: 'improve', target: 'end', label: '否' },
    ],
  },
]

// GET /api/projects/:projectId/strategies
router.get('/:projectId/strategies', async (req, res) => {
  const strategies = await store.listStrategies(req.params.projectId)
  res.json(strategies)
})

// GET /api/strategies/presets
router.get('/presets/list', async (_req, res) => {
  res.json(PRESET_STRATEGIES.map((s, i) => ({ ...s, id: `preset-${i}` })))
})

// POST /api/projects/:projectId/strategies
router.post('/:projectId/strategies', async (req, res) => {
  const { name, description, nodes, edges, isPreset } = req.body

  const strategy: Strategy = {
    id: uuid(),
    name: name || 'New Strategy',
    description: description || '',
    nodes: nodes || [],
    edges: edges || [],
    isPreset: isPreset || false,
  }

  const strategies = await store.listStrategies(req.params.projectId)
  strategies.push(strategy)
  await store.saveStrategies(req.params.projectId, strategies)

  res.status(201).json(strategy)
})

// PUT /api/projects/:projectId/strategies/:strategyId
router.put('/:projectId/strategies/:strategyId', async (req, res) => {
  const strategies = await store.listStrategies(req.params.projectId)
  const index = strategies.findIndex((s) => s.id === req.params.strategyId)
  if (index === -1) return res.status(404).json({ error: 'Strategy not found' })

  strategies[index] = { ...strategies[index], ...req.body, id: strategies[index].id }
  await store.saveStrategies(req.params.projectId, strategies)

  res.json(strategies[index])
})

// DELETE /api/projects/:projectId/strategies/:strategyId
router.delete('/:projectId/strategies/:strategyId', async (req, res) => {
  const strategies = await store.listStrategies(req.params.projectId)
  const filtered = strategies.filter((s) => s.id !== req.params.strategyId)
  if (filtered.length === strategies.length) return res.status(404).json({ error: 'Strategy not found' })

  await store.saveStrategies(req.params.projectId, filtered)
  res.status(204).send()
})

export default router
