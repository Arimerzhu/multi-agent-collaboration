import { Router } from 'express'
import * as scanner from '../services/agent-scanner.js'

const router = Router()

// ── GET /api/agent-wrapper/scan — Scan common locations for agents ──
router.get('/scan', async (_req, res) => {
  try {
    const agents = await scanner.scanCommonLocations()
    res.json(agents)
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

// ── POST /api/agent-wrapper/scan — Scan a specific directory ──
router.post('/scan', async (req, res) => {
  try {
    const { path } = req.body
    if (!path) return res.status(400).json({ error: 'path is required' })
    const agents = await scanner.scanDirectory(path)
    res.json(agents)
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

// ── POST /api/agent-wrapper/load-config — Load agent from config file ──
router.post('/load-config', async (req, res) => {
  try {
    const { configPath } = req.body
    if (!configPath) return res.status(400).json({ error: 'configPath is required' })
    const agent = await scanner.loadAgentConfig(configPath)
    if (!agent) return res.status(404).json({ error: 'Could not load agent config' })
    res.json(agent)
  } catch (err) {
    res.status(500).json({ error: String(err) })
  }
})

export default router
