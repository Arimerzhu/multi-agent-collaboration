import { useEffect, useRef, useCallback } from 'react'
import { useStore } from '@/store'
import type { WSMessage } from '@/types'

type MessageHandler = (message: WSMessage) => void

export function useWebSocket(projectId: string | null, onMessage?: MessageHandler) {
  const wsRef = useRef<WebSocket | null>(null)
  const handlersRef = useRef(new Set<MessageHandler>())
  const { setConnectionStatus } = useStore()

  useEffect(() => {
    if (onMessage) {
      handlersRef.current.add(onMessage)
      return () => { handlersRef.current.delete(onMessage) }
    }
  }, [onMessage])

  useEffect(() => {
    if (!projectId) return

    setConnectionStatus('connecting')
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const ws = new WebSocket(`${protocol}//${window.location.hostname}:3001/ws`)
    wsRef.current = ws

    ws.onopen = () => {
      console.log('[WS] Connected')
      setConnectionStatus('connected')
      // Subscribe to project-specific messages
      ws.send(JSON.stringify({ type: 'subscribe', payload: { projectId } }))
    }

    ws.onmessage = (event) => {
      try {
        const message: WSMessage = JSON.parse(event.data)
        if (message.projectId === projectId || message.type === 'pty:output' || message.type === 'pty:exit') {
          handlersRef.current.forEach((handler) => handler(message))
        }
      } catch (e) {
        console.error('[WS] Parse error:', e)
      }
    }

    ws.onclose = () => {
      console.log('[WS] Disconnected')
      setConnectionStatus('disconnected')
    }

    ws.onerror = () => {
      setConnectionStatus('disconnected')
    }

    return () => {
      ws.close()
      wsRef.current = null
    }
  }, [projectId, setConnectionStatus])

  const send = useCallback((message: WSMessage) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message))
    }
  }, [])

  const sendPtyInput = useCallback((agentId: string, data: string) => {
    send({
      type: 'pty:input',
      projectId: projectId ?? '',
      payload: { agentId, data },
    })
  }, [send, projectId])

  const sendPtyResize = useCallback((agentId: string, cols: number, rows: number) => {
    send({
      type: 'pty:resize',
      projectId: projectId ?? '',
      payload: { agentId, cols, rows },
    })
  }, [send, projectId])

  return { send, sendPtyInput, sendPtyResize }
}
