import { watch, type FSWatcher } from 'chokidar'
import { resolve } from 'path'
import { broadcast } from './ws-broadcast.js'

const watchers: Map<string, FSWatcher> = new Map()

export function startFileWatcher(projectId: string, projectPath: string): void {
  if (watchers.has(projectId)) return

  const watchPath = resolve(projectPath, '.agents')
  const watcher = watch(watchPath, {
    ignoreInitial: true,
    awaitWriteFinish: { stabilityThreshold: 300 },
  })

  watcher.on('change', (filePath) => {
    broadcast({
      type: 'file:update',
      projectId,
      payload: { action: 'change', path: filePath },
    })
  })

  watcher.on('add', (filePath) => {
    broadcast({
      type: 'file:update',
      projectId,
      payload: { action: 'add', path: filePath },
    })
  })

  watcher.on('unlink', (filePath) => {
    broadcast({
      type: 'file:update',
      projectId,
      payload: { action: 'remove', path: filePath },
    })
  })

  watchers.set(projectId, watcher)
}

export function stopFileWatcher(projectId: string): void {
  const watcher = watchers.get(projectId)
  if (watcher) {
    watcher.close()
    watchers.delete(projectId)
  }
}
