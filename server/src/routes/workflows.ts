import { Router } from 'express'
import { v4 as uuid } from 'uuid'
import * as workflowStore from '../services/workflow-store.js'
import { getWorkflowEngine, WorkflowEngine } from '../services/workflow-engine.js'
import * as store from '../services/store.js'
import type { Workflow, WorkflowNode, WorkflowEdge } from '../services/workflow-engine.js'

const router = Router({ mergeParams: true })

// ── GET /api/projects/:projectId/workflows ──
router.get('/:projectId/workflows', async (req, res) => {
  try {
    const workflows = await workflowStore.listWorkflows(req.params.projectId)
    res.json(workflows)
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

// ── GET /api/projects/:projectId/workflows/:workflowId ──
router.get('/:projectId/workflows/:workflowId', async (req, res) => {
  try {
    const wf = await workflowStore.getWorkflow(req.params.projectId, req.params.workflowId)
    if (!wf) return res.status(404).json({ error: 'Workflow not found' })
    res.json(wf)
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

// ── POST /api/projects/:projectId/workflows ──
router.post('/:projectId/workflows', async (req, res) => {
  try {
    const { name, description, nodes, edges } = req.body

    const now = new Date().toISOString()
    const workflow: Workflow = {
      id: uuid(),
      projectId: req.params.projectId,
      name: name || '新工作流',
      description: description || '',
      nodes: (nodes || []) as WorkflowNode[],
      edges: (edges || []) as WorkflowEdge[],
      createdAt: now,
      updatedAt: now,
    }

    await workflowStore.saveWorkflow(req.params.projectId, workflow)
    res.status(201).json(workflow)
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

// ── PUT /api/projects/:projectId/workflows/:workflowId ──
router.put('/:projectId/workflows/:workflowId', async (req, res) => {
  try {
    const existing = await workflowStore.getWorkflow(req.params.projectId, req.params.workflowId)
    if (!existing) return res.status(404).json({ error: 'Workflow not found' })

    const updated: Workflow = {
      ...existing,
      ...req.body,
      id: existing.id,
      projectId: existing.projectId,
      updatedAt: new Date().toISOString(),
    }

    await workflowStore.saveWorkflow(req.params.projectId, updated)
    res.json(updated)
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

// ── DELETE /api/projects/:projectId/workflows/:workflowId ──
router.delete('/:projectId/workflows/:workflowId', async (req, res) => {
  try {
    const deleted = await workflowStore.deleteWorkflow(req.params.projectId, req.params.workflowId)
    if (!deleted) return res.status(404).json({ error: 'Workflow not found' })
    res.status(204).send()
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

// ── POST /api/projects/:projectId/workflows/:workflowId/execute ──
router.post('/:projectId/workflows/:workflowId/execute', async (req, res) => {
  try {
    const { humanInput } = req.body

    // Load strategy (workflow is based on strategy)
    const strategies = await store.listStrategies(req.params.projectId)
    const strategy = strategies.find((s) => s.id === req.params.workflowId)

    if (!strategy) {
      // Try loading from workflow store and convert
      const wf = await workflowStore.getWorkflow(req.params.projectId, req.params.workflowId)
      if (!wf) return res.status(404).json({ error: 'Workflow not found' })

      // Convert workflow back to strategy format for execution
      const pseudoStrategy = {
        id: wf.id,
        name: wf.name,
        description: wf.description,
        nodes: wf.nodes.map((n) => ({
          id: n.id,
          type: n.type,
          position: { x: 0, y: 0 },
          data: { label: n.label, roleId: n.roleId, condition: n.condition },
        })),
        edges: wf.edges.map((e) => ({
          id: e.id,
          source: e.source,
          target: e.target,
          label: e.label,
          condition: e.condition,
          flowType: e.flowType,
        })),
        isPreset: false,
      }

      const engine = getWorkflowEngine(req.params.projectId)
      const run = await engine.startExecution(pseudoStrategy as any, humanInput)
      res.status(201).json(run)
      return
    }

    const engine = getWorkflowEngine(req.params.projectId)
    const run = await engine.startExecution(strategy, humanInput)
    res.status(201).json(run)
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

// ── POST /api/projects/:projectId/workflows/from-strategy ──
router.post('/:projectId/workflows/from-strategy', async (req, res) => {
  try {
    const { strategyId } = req.body
    if (!strategyId) return res.status(400).json({ error: 'strategyId is required' })

    const strategies = await store.listStrategies(req.params.projectId)
    const strategy = strategies.find((s) => s.id === strategyId)
    if (!strategy) return res.status(404).json({ error: 'Strategy not found' })

    const workflow = await workflowStore.createWorkflowFromStrategy(
      req.params.projectId,
      strategyId,
      strategy,
    )
    res.status(201).json(workflow)
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

// ── POST /api/projects/:projectId/workflows/analyze-task ──
router.post('/:projectId/workflows/analyze-task', async (req, res) => {
  try {
    const { taskDescription } = req.body
    if (!taskDescription) return res.status(400).json({ error: 'taskDescription is required' })

    const engine = getWorkflowEngine(req.params.projectId)
    const analysis = engine.analyzeTask(taskDescription)
    res.json(analysis)
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

// ── POST /api/projects/:projectId/workflows/generate-strategy ──
router.post('/:projectId/workflows/generate-strategy', async (req, res) => {
  try {
    const { taskDescription } = req.body
    if (!taskDescription) return res.status(400).json({ error: 'taskDescription is required' })

    const engine = getWorkflowEngine(req.params.projectId)
    const strategy = engine.generateStrategy(taskDescription)
    
    const existingStrategies = await store.listStrategies(req.params.projectId)
    await store.saveStrategies(req.params.projectId, [...existingStrategies, strategy])
    res.status(201).json(strategy)
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

// ── POST /api/projects/:projectId/workflows/execute-task ──
router.post('/:projectId/workflows/execute-task', async (req, res) => {
  try {
    const { taskDescription } = req.body
    if (!taskDescription) return res.status(400).json({ error: 'taskDescription is required' })

    const engine = getWorkflowEngine(req.params.projectId)
    
    const analysis = engine.analyzeTask(taskDescription)
    const strategy = engine.generateStrategy(taskDescription)
    
    const existingStrategies = await store.listStrategies(req.params.projectId)
    await store.saveStrategies(req.params.projectId, [...existingStrategies, strategy])
    
    const run = await engine.startExecution(strategy, taskDescription)
    
    res.status(201).json({
      analysis,
      strategyId: strategy.id,
      execution: run,
    })
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

export default router
