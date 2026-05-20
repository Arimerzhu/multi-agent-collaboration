import { Router } from 'express'
import * as store from '../services/store.js'

const router = Router()

// GET /api/projects/:projectId/files
router.get('/:projectId/files', async (req, res) => {
  const files = await store.listSharedFiles(req.params.projectId)
  res.json(files)
})

// GET /api/projects/:projectId/files/:filename
router.get('/:projectId/files/:filename', async (req, res) => {
  try {
    const content = await store.readSharedFile(req.params.projectId, req.params.filename)
    res.json({ name: req.params.filename, content })
  } catch {
    res.status(404).json({ error: 'File not found' })
  }
})

// PUT /api/projects/:projectId/files/:filename
router.put('/:projectId/files/:filename', async (req, res) => {
  const { content } = req.body
  if (typeof content !== 'string') return res.status(400).json({ error: 'Content must be a string' })

  await store.writeSharedFile(req.params.projectId, req.params.filename, content)
  res.json({ name: req.params.filename, content })
})

export default router
