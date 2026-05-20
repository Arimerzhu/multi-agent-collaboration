import { Router } from 'express'
import { getMemoryManager } from '../services/memory/memory-manager.js'
import type { MemoryLevel, MemoryNodeType } from '../services/memory/memory-types.js'

const router = Router({ mergeParams: true })

// ── GET /api/projects/:projectId/memory/stats ──
router.get('/:projectId/memory/stats', async (req, res) => {
  try {
    const manager = getMemoryManager(req.params.projectId)
    const stats = await manager.getStats()
    res.json(stats)
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

// ── GET /api/projects/:projectId/memory/query ──
router.get('/:projectId/memory/query', async (req, res) => {
  try {
    const { level, agentId, type, since, until, minImportance, limit, search, workflowId, executionId } = req.query
    const manager = getMemoryManager(req.params.projectId)
    const nodes = await manager.recall({
      level: level as MemoryLevel | undefined,
      agentId: agentId as string | undefined,
      type: type as MemoryNodeType | undefined,
      since: since as string | undefined,
      until: until as string | undefined,
      minImportance: minImportance ? Number(minImportance) : undefined,
      limit: limit ? Number(limit) : 50,
      search: search as string | undefined,
      workflowId: workflowId as string | undefined,
      executionId: executionId as string | undefined,
    })
    res.json(nodes)
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

// ── POST /api/projects/:projectId/memory/remember ──
router.post('/:projectId/memory/remember', async (req, res) => {
  try {
    const { level, type, content, agentId, workflowId, executionId, relations, metadata } = req.body
    if (!level || !type || !content) {
      return res.status(400).json({ error: 'level, type, content are required' })
    }
    const manager = getMemoryManager(req.params.projectId)
    const node = await manager.remember({
      level,
      type,
      content,
      agentId,
      workflowId,
      executionId,
      relations,
      metadata,
    })
    res.status(201).json(node)
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

// ── DELETE /api/projects/:projectId/memory/:nodeId ──
router.delete('/:projectId/memory/:nodeId', async (req, res) => {
  try {
    const manager = getMemoryManager(req.params.projectId)
    const deleted = await manager.forget(req.params.nodeId)
    if (!deleted) return res.status(404).json({ error: 'Memory node not found' })
    res.status(204).send()
  } catch (err) {
 res.status(500).json({ error: String(err) })
  }
})

// ── GET /api/projects/:projectId/memory/agents/:agentId/context ──
router.get('/:projectId/memory/agents/:agentId/context', async (req, res) => {
  try {
    const maxTokens = Number(req.query.maxTokens) || 4096
    const manager = getMemoryManager(req.params.projectId)
    const context = await manager.getAgentContext(req.params.agentId, maxTokens)
    res.json({ context })
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

// ── POST /api/projects/:projectId/memory/agents/:agentId/compress ──
router.post('/:projectId/memory/agents/:agentId/compress', async (req, res) => {
  try {
    const manager = getMemoryManager(req.params.projectId)
    const record = await manager.compressContext(req.params.agentId)
    res.json(record)
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

// ── POST /api/projects/:projectId/memory/agents/:agentId/preference ──
router.post('/:projectId/memory/agents/:agentId/preference', async (req, res) => {
  try {
    const { key, value } = req.body
    if (!key || !value) {
      return res.status(400).json({ error: 'key and value are required' })
    }
    const manager = getMemoryManager(req.params.projectId)
    await manager.setAgentPreference(req.params.agentId, key, value)
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

// ── POST /api/projects/:projectId/memory/extract ──
router.post('/:projectId/memory/extract', async (req, res) => {
  try {
    const { agentId, executionId, logs } = req.body
    if (!agentId || !executionId || !logs) {
      return res.status(400).json({ error: 'agentId, executionId, logs are required' })
    }
    const manager = getMemoryManager(req.params.projectId)
    const nodes = await manager.extractFromExecution(agentId, executionId, logs)
    res.json(nodes)
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

export default router
