import { Router } from 'express'
import { getAgentManager } from '../services/agent-manager.js'
import { getMessageBus } from '../services/message-bus.js'

const router = Router({ mergeParams: true })

router.get('/:projectId/agents', async (req, res) => {
  try {
    const manager = getAgentManager(req.params.projectId)
    res.json(manager.list())
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

router.post('/:projectId/agents/spawn', async (req, res) => {
  try {
    const { roleId, model, projectPath, agentType } = req.body
    if (!roleId) {
      res.status(400).json({ error: 'roleId is required' })
      return
    }
    const manager = getAgentManager(req.params.projectId)
    const agent = await manager.spawn(roleId, model, projectPath, agentType)
    res.status(201).json(agent)
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

router.post('/:projectId/agents/:agentId/stop', async (req, res) => {
  try {
    const manager = getAgentManager(req.params.projectId)
    manager.stop(req.params.agentId)
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

router.post('/:projectId/agents/:agentId/command', async (req, res) => {
  try {
    const { command } = req.body
    if (!command) {
      res.status(400).json({ error: 'command is required' })
      return
    }
    const manager = getAgentManager(req.params.projectId)
    await manager.sendCommand(req.params.agentId, command)
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

router.post('/:projectId/agents/broadcast', async (req, res) => {
  try {
    const { message } = req.body
    if (!message) {
      res.status(400).json({ error: 'message is required' })
      return
    }
    const manager = getAgentManager(req.params.projectId)
    manager.broadcastToAll(message)
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

router.get('/:projectId/agents/messages', async (req, res) => {
  try {
    const bus = getMessageBus(req.params.projectId)
    res.json(bus.getHistory())
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

router.post('/:projectId/agents/message', async (req, res) => {
  try {
    const { from, to, type, content } = req.body
    const bus = getMessageBus(req.params.projectId)
    const msg = bus.send({ from, to, type: type ?? 'system', content })
    res.json(msg)
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

// Resize terminal
router.post('/:projectId/agents/:agentId/resize', async (req, res) => {
  try {
    const { cols, rows } = req.body
    const { ptyManager } = await import('../services/pty-manager.js')
    ptyManager.resize(req.params.agentId, cols, rows)
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

export default router
