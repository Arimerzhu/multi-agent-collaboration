import { useEffect, useRef, useCallback, useState } from 'react'
import { useStore } from '@/store'
import type { WSMessage } from '@/types'

type MessageHandler = (message: WSMessage) => void

interface QueuedMessage {
  id: string
  message: WSMessage
  timestamp: number
}

// 重连配置
const RECONNECT_CONFIG = {
  initialDelay: 1000,    // 初始延迟 1s
  maxDelay: 30000,       // 最大延迟 30s
  backoffMultiplier: 2,  // 退避倍数
  maxRetries: 10,        // 最大重试次数
  messageQueueLimit: 100 // 消息队列上限
}

export function useWebSocket(projectId: string | null, onMessage?: MessageHandler) {
  const wsRef = useRef<WebSocket | null>(null)
  const handlersRef = useRef(new Set<MessageHandler>())
  const reconnectTimerRef = useRef<NodeJS.Timeout | null>(null)
  const reconnectAttemptRef = useRef(0)
  const messageQueueRef = useRef<QueuedMessage[]>([])
  const isIntentionalCloseRef = useRef(false)
  
  const { setConnectionStatus } = useStore()
  const [reconnectCount, setReconnectCount] = useState(0)

  // 计算退避延迟
  const getReconnectDelay = useCallback(() => {
    const delay = RECONNECT_CONFIG.initialDelay * Math.pow(
      RECONNECT_CONFIG.backoffMultiplier, 
      reconnectAttemptRef.current
    )
    return Math.min(delay, RECONNECT_CONFIG.maxDelay)
  }, [])

  // 清空重连定时器
  const clearReconnectTimer = useCallback(() => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current)
      reconnectTimerRef.current = null
    }
  }, [])

  // 清空消息队列
  const clearMessageQueue = useCallback(() => {
    messageQueueRef.current = []
  }, [])

  // 发送队列中的消息
  const flushMessageQueue = useCallback(() => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return
    
    while (messageQueueRef.current.length > 0) {
      const queued = messageQueueRef.current.shift()
      if (queued) {
        try {
          wsRef.current.send(JSON.stringify(queued.message))
        } catch (e) {
          console.error('[WS] Failed to send queued message:', e)
          // 放回队列头部，下次重试
          messageQueueRef.current.unshift(queued)
          break
        }
      }
    }
  }, [])

  // 连接到 WebSocket
  const connect = useCallback(() => {
    if (!projectId || wsRef.current?.readyState === WebSocket.CONNECTING) return

    // 关闭现有连接
    if (wsRef.current) {
      isIntentionalCloseRef.current = true
      wsRef.current.close()
      wsRef.current = null
    }

    setConnectionStatus('connecting')
    
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const ws = new WebSocket(`${protocol}//${window.location.hostname}:3001/ws`)
    wsRef.current = ws

    ws.onopen = () => {
      console.log('[WS] Connected')
      setConnectionStatus('connected')
      reconnectAttemptRef.current = 0
      setReconnectCount(0)
      
      // 订阅项目消息
      ws.send(JSON.stringify({ type: 'subscribe', payload: { projectId } }))
      
      // 发送队列中的消息
      flushMessageQueue()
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

    ws.onclose = (event) => {
      console.log('[WS] Disconnected', { code: event.code, reason: event.reason })
      setConnectionStatus('disconnected')
      wsRef.current = null

      // 非主动关闭且未达到最大重试次数，则自动重连
      if (!isIntentionalCloseRef.current && 
          reconnectAttemptRef.current < RECONNECT_CONFIG.maxRetries) {
        const delay = getReconnectDelay()
        console.log(`[WS] Reconnecting in ${delay}ms (attempt ${reconnectAttemptRef.current + 1}/${RECONNECT_CONFIG.maxRetries})`)
        
        reconnectAttemptRef.current++
        setReconnectCount(reconnectAttemptRef.current)
        
        reconnectTimerRef.current = setTimeout(() => {
          isIntentionalCloseRef.current = false
          connect()
        }, delay)
      } else if (reconnectAttemptRef.current >= RECONNECT_CONFIG.maxRetries) {
        console.error('[WS] Max reconnection attempts reached')
        setConnectionStatus('error')
      }
      
      isIntentionalCloseRef.current = false
    }

    ws.onerror = (error) => {
      console.error('[WS] Error:', error)
      setConnectionStatus('disconnected')
    }
  }, [projectId, setConnectionStatus, getReconnectDelay, flushMessageQueue])

  // 断开连接
  const disconnect = useCallback(() => {
    isIntentionalCloseRef.current = true
    clearReconnectTimer()
    
    if (wsRef.current) {
      wsRef.current.close()
      wsRef.current = null
    }
    
    reconnectAttemptRef.current = 0
    setReconnectCount(0)
    setConnectionStatus('disconnected')
  }, [setConnectionStatus, clearReconnectTimer])

  // 注册消息处理器
  useEffect(() => {
    if (onMessage) {
      handlersRef.current.add(onMessage)
      return () => { handlersRef.current.delete(onMessage) }
    }
  }, [onMessage])

  // 初始化连接
  useEffect(() => {
    if (!projectId) {
      disconnect()
      return
    }

    connect()

    return () => {
      disconnect()
      clearMessageQueue()
    }
  }, [projectId, connect, disconnect, clearMessageQueue])

  // 发送消息（带队列）
  const send = useCallback((message: WSMessage) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      try {
        wsRef.current.send(JSON.stringify(message))
      } catch (e) {
        console.error('[WS] Send error:', e)
        // 发送失败，加入队列
        if (messageQueueRef.current.length < RECONNECT_CONFIG.messageQueueLimit) {
          messageQueueRef.current.push({
            id: `${Date.now()}-${Math.random()}`,
            message,
            timestamp: Date.now()
          })
        } else {
          console.warn('[WS] Message queue full, dropping message')
        }
      }
    } else {
      // 未连接，加入队列
      if (messageQueueRef.current.length < RECONNECT_CONFIG.messageQueueLimit) {
        messageQueueRef.current.push({
          id: `${Date.now()}-${Math.random()}`,
          message,
          timestamp: Date.now()
        })
        console.log('[WS] Message queued, will send when connected')
      } else {
        console.warn('[WS] Message queue full, dropping message')
      }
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

  // 手动重连
  const reconnect = useCallback(() => {
    reconnectAttemptRef.current = 0
    setReconnectCount(0)
    connect()
  }, [connect])

  return { 
    send, 
    sendPtyInput, 
    sendPtyResize,
    reconnect,
    reconnectCount,
    queueLength: messageQueueRef.current.length
  }
}
