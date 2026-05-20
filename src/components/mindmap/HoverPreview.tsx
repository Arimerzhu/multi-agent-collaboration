import { useRef, useEffect, useState } from 'react'
import type { LayoutNode } from '@/engine/types'

interface HoverPreviewProps {
  node: LayoutNode
  x: number
  y: number
}

export function HoverPreview({ node, x, y }: HoverPreviewProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ x: 0, y: 0 })

  useEffect(() => {
    const el = ref.current
    if (!el) return

    const rect = el.getBoundingClientRect()
    const pad = 12
    let left = x + pad
    let top = y - rect.height / 2

    // Keep within viewport
    if (left + rect.width > window.innerWidth - pad) {
      left = x - rect.width - pad
    }
    if (top < pad) top = pad
    if (top + rect.height > window.innerHeight - pad) {
      top = window.innerHeight - rect.height - pad
    }

    setPos({ x: left, y: top })
  }, [x, y])

  const statusLabels: Record<string, string> = {
    pending: '等待中',
    running: '执行中',
    completed: '已完成',
    failed: '失败',
    paused: '已暂停',
  }

  return (
    <div
      ref={ref}
      className="node-tooltip visible"
      style={{ left: pos.x, top: pos.y }}
    >
      <div style={{ fontWeight: 700, fontSize: '14px', marginBottom: '6px' }}>
        {node.label.replace(/\n/g, ' / ')}
      </div>
      {node.agentType && (
        <div style={{ fontSize: '12px', color: '#6b745d', marginBottom: '4px' }}>
          类型: {node.agentType}
        </div>
      )}
      <div style={{ fontSize: '12px', color: '#6b745d' }}>
        状态: <span style={{
          color: node.status === 'completed' ? '#22c55e'
            : node.status === 'failed' ? '#ef4444'
            : node.status === 'running' ? '#3b82f6'
            : '#9ca3af',
          fontWeight: 600,
        }}>
          {statusLabels[node.status || 'pending']}
        </span>
      </div>
      {node.metadata && Object.keys(node.metadata).length > 0 && (
        <div style={{ marginTop: '6px', fontSize: '11px', color: '#9ca3af', borderTop: '1px solid #e5e7eb', paddingTop: '4px' }}>
          {Object.entries(node.metadata).map(([k, v]) => (
            <div key={k}>{k}: {String(v)}</div>
          ))}
        </div>
      )}
    </div>
  )
}
