import { Router } from 'express'
import { v4 as uuid } from 'uuid'
import * as store from '../services/store.js'
import type { Project } from '../types.js'

const router = Router()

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
