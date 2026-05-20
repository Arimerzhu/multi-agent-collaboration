import { Router } from 'express'
import * as store from '../services/store.js'
import { startExecution } from '../services/agent-runner.js'

const router = Router()

// POST /api/projects/:projectId/execute
router.post('/:projectId/execute', async (req, res) => {
  const { strategyId, humanInput } = req.body

  if (!strategyId) {
    return res.status(400).json({ error: 'strategyId is required' })
  }

  try {
    const run = await startExecution({
      projectId: req.params.projectId,
      strategyId,
      humanInput,
    })
    res.status(201).json(run)
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

// GET /api/projects/:projectId/executions
router.get('/:projectId/executions', async (req, res) => {
  const runs = await store.listExecutions(req.params.projectId)
  res.json(runs)
})

// GET /api/projects/:projectId/executions/:runId
router.get('/:projectId/executions/:runId', async (req, res) => {
  const run = await store.getExecution(req.params.projectId, req.params.runId)
  if (!run) return res.status(404).json({ error: 'Execution not found' })
  res.json(run)
})

export default router
