import { WebSocketServer, WebSocket } from 'ws'
import { handlePtyMessage, removeClient } from './pty-ws-handler.js'
import type { WSMessage } from '../types.js'

let wss: WebSocketServer | null = null

// Extended type for incoming client messages (includes 'subscribe')
type ClientMessage = WSMessage | { type: 'subscribe'; payload: { projectId: string } }

export function initWebSocket(server: import('http').Server): void {
  wss = new WebSocketServer({ server, path: '/ws' })

  wss.on('connection', (ws) => {
    console.log('[WS] Client connected')

    ws.on('message', (raw) => {
      try {
        const message = JSON.parse(raw.toString()) as ClientMessage
        if (message.type === 'subscribe' || message.type === 'pty:input' || message.type === 'pty:resize') {
          handlePtyMessage(ws, message)
        }
      } catch {
        // Not JSON or parse error, ignore
      }
    })

    ws.on('close', () => {
      console.log('[WS] Client disconnected')
      removeClient(ws)
    })
  })
}

export function broadcast(message: WSMessage): void {
  if (!wss) return

  const data = JSON.stringify(message)

  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(data)
    }
  })
}

export function getWss(): WebSocketServer | null {
  return wss
}

export function getClientCount(): number {
  return wss?.clients.size ?? 0
}
