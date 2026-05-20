import { useRef, useEffect } from 'react'
import type { LayoutNode } from '@/engine/types'

interface AgentNodeProps {
  node: LayoutNode
  onClick: () => void
  onHover: (node: LayoutNode, e: React.MouseEvent) => void
  onLeave: () => void
}

export function AgentNode({ node, onClick, onHover, onLeave }: AgentNodeProps) {
  const groupRef = useRef<HTMLDivElement>(null)
  const isNew = useRef(true)

  // Entering animation: remove .entering after mount
  useEffect(() => {
    if (isNew.current) {
      const el = groupRef.current
      if (el) {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            el.classList.remove('entering')
            isNew.current = false
          })
        })
      }
    }
  }, [])

  const [subtitle, ...titleLines] = node.label.split('\n')
  const title = titleLines.length > 0 ? titleLines.join(' / ') : subtitle
  const hasSubtitle = titleLines.length > 0

  const statusClass = node.status || 'pending'

  return (
    <div
      ref={groupRef}
      className={`mind-node entering ${node.isActive ? 'active' : ''} ${node.isPath ? 'path-node' : ''} ${node.isComplete ? 'complete-node' : ''}`}
      style={{
        width: node.width,
        height: node.height,
        transform: `translate(${node.x - node.width / 2}px, ${node.y - node.height / 2}px)`,
      }}
      role="button"
      tabIndex={0}
      aria-label={`节点: ${node.label.replace(/\n/g, ' / ')}`}
      aria-current={node.isActive ? 'true' : undefined}
      onClick={onClick}
      onMouseEnter={(e) => onHover(node, e)}
      onMouseLeave={onLeave}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onClick()
        }
      }}
    >
      <div className={`node-content${hasSubtitle ? ' has-subtitle' : ''}`}>
        {node.agentType && (
          <span className="node-agent-type" style={{
            fontSize: '10px',
            fontWeight: 600,
            color: node.isActive ? 'rgba(255,255,255,0.6)' : '#9ca3af',
            textTransform: 'uppercase',
            letterSpacing: '0.5px',
          }}>
            {node.agentType}
          </span>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <span className={`node-status-dot ${statusClass}`} />
          {hasSubtitle && <span className="node-subtitle">{subtitle}</span>}
        </div>
        <span className="node-title">{title}</span>
      </div>
    </div>
  )
}
