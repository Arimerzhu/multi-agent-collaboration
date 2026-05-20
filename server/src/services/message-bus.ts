import { v4 as uuid } from 'uuid'
import { broadcast } from './ws-broadcast.js'
import type { AgentMessage } from '../types.js'

type Listener = (message: AgentMessage) => void

class MessageBus {
  private listeners: Map<string, Listener[]> = new Map()
  private history: AgentMessage[] = []

  subscribe(agentId: string, listener: Listener): () => void {
    const existing = this.listeners.get(agentId) ?? []
    existing.push(listener)
    this.listeners.set(agentId, existing)
    return () => {
      const list = this.listeners.get(agentId) ?? []
      this.listeners.set(agentId, list.filter((l) => l !== listener))
    }
  }

  send(message: Omit<AgentMessage, 'id' | 'timestamp'>): AgentMessage {
    const full: AgentMessage = {
      ...message,
      id: uuid(),
      timestamp: new Date().toISOString(),
    }
    this.history.push(full)

    if (full.to === 'all') {
      this.listeners.forEach((list) => list.forEach((fn) => fn(full)))
    } else {
      const list = this.listeners.get(full.to) ?? []
      list.forEach((fn) => fn(full))
    }

    broadcast({
      type: 'agent:message',
      projectId: '',
      payload: full,
    })

    return full
  }

  getHistory(limit = 50): AgentMessage[] {
    return this.history.slice(-limit)
  }

  clear(): void {
    this.history = []
    this.listeners.clear()
  }
}

const buses = new Map<string, MessageBus>()

export function getMessageBus(projectId: string): MessageBus {
  if (!buses.has(projectId)) {
    buses.set(projectId, new MessageBus())
  }
  return buses.get(projectId)!
}

export function removeMessageBus(projectId: string): void {
  buses.delete(projectId)
}
