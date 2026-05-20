import express from 'express'
import cors from 'cors'
import { createServer as createHttpServer } from 'http'
import { initWebSocket } from './services/ws-broadcast.js'
import projectsRouter from './routes/projects.js'
import rolesRouter from './routes/roles.js'
import strategiesRouter from './routes/strategies.js'
import filesRouter from './routes/files.js'
import tasksRouter from './routes/tasks.js'
import agentsRouter from './routes/agents.js'
import workflowsRouter from './routes/workflows.js'
import agentWrapperRouter from './routes/agent-wrapper.js'
import memoryRouter from './routes/memory.js'
import { startFileWatcher } from './services/file-watcher.js'
import { listProjects } from './services/store.js'

export function createServer(port = 3001) {
  const app = express()

  app.use(cors())
  app.use(express.json())

  app.use('/api/projects', projectsRouter)
  app.use('/api/projects', rolesRouter)
  app.use('/api/projects', strategiesRouter)
  app.use('/api/projects', filesRouter)
  app.use('/api/projects', tasksRouter)
  app.use('/api/projects', agentsRouter)
  app.use('/api/projects', workflowsRouter)
  app.use('/api/agent-wrapper', agentWrapperRouter)
  app.use('/api/projects', memoryRouter)
  app.use('/api/strategies', strategiesRouter)

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() })
  })

  const server = createHttpServer(app)
  initWebSocket(server)

  server.listen(port, () => {
    console.log(`[Server] Running on http://localhost:${port}`)
    console.log(`[Server] WebSocket on ws://localhost:${port}/ws`)
  })

  // Start file watchers for existing projects
  listProjects().then((projects) => {
    for (const project of projects) {
      startFileWatcher(project.id, `server/data/projects/${project.id}`)
    }
  }).catch((e) => {
    console.warn('[FileWatcher] Could not init watchers:', e)
  })

  return server
}

// Standalone mode (direct node execution)
if (process.env.ELECTRON !== 'true') {
  const PORT = Number(process.env.PORT) || 3001
  createServer(PORT)
}
