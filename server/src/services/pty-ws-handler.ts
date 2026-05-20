import type { WebSocket } from 'ws'
import type { WSMessage } from '../types.js'

type PtyMessage = WSMessage | { type: 'subscribe'; payload: { projectId: string } }

// Track which project each WebSocket client is subscribed to
const clientProjects = new Map<WebSocket, string>()

export function handlePtyMessage(ws: WebSocket, message: PtyMessage): void {
  switch (message.type) {
    case 'subscribe': {
      const { projectId } = message.payload as { projectId: string }
      clientProjects.set(ws, projectId)
      break
    }

    case 'pty:input': {
      const { agentId, data } = message.payload as { agentId: string; data: string }
      import('./pty-manager.js').then(({ ptyManager }) => {
        ptyManager.write(agentId, data)
      }).catch((err) => {
        console.error('[PtyWsHandler] Failed to write to PTY:', err)
      })
      break
    }

    case 'pty:resize': {
      const { agentId, cols, rows } = message.payload as { agentId: string; cols: number; rows: number }
      import('./pty-manager.js').then(({ ptyManager }) => {
        ptyManager.resize(agentId, cols, rows)
      }).catch((err) => {
        console.error('[PtyWsHandler] Failed to resize PTY:', err)
      })
      break
    }
  }
}

export function getProjectForClient(ws: WebSocket): string | undefined {
  return clientProjects.get(ws)
}

export function removeClient(ws: WebSocket): void {
  clientProjects.delete(ws)
}
