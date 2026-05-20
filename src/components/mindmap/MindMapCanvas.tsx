import { useRef, useEffect, useState, useCallback, useMemo } from 'react'
import type { TreeNode, LayoutNode, LayoutLink, Viewport, NodeMetric } from '@/engine/types'
import { DEFAULT_LAYOUT, DEFAULT_INPUT } from '@/engine/types'
import { collectPreorder, assignPreorderIndices, buildVisibleModel, buildEndModel } from '@/engine/layout'
import { computeViewport, computeCanvasSize } from '@/engine/camera'
import { linkPath } from '@/engine/link-path'
import { AgentNode } from './AgentNode'
import { HoverPreview } from './HoverPreview'
import '@/engine/styles/engine.css'

interface MindMapCanvasProps {
  root: TreeNode
  activeIndex: number
  onNodeClick?: (nodeId: string, preorderIndex: number) => void
  onIndexChange?: (index: number) => void
}

export function MindMapCanvas({ root, activeIndex, onNodeClick, onIndexChange }: MindMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const measurerRef = useRef<HTMLDivElement | null>(null)
  const mapLayerRef = useRef<HTMLDivElement>(null)
  const linkLayerRef = useRef<SVGSVGElement>(null)

  const [viewport, setViewport] = useState<Viewport>({ x: 0, y: 0, width: 0, height: 0 })
  const [nodes, setNodes] = useState<LayoutNode[]>([])
  const [links, setLinks] = useState<LayoutLink[]>([])
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 })
  const [cameraZoom, _setCameraZoom] = useState(1)
  const [hoveredNode, setHoveredNode] = useState<LayoutNode | null>(null)
  const [hoverPos, setHoverPos] = useState({ x: 0, y: 0 })

  // Wheel navigation buffer
  const wheelBufferRef = useRef(0)
  const wheelTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Build preorder + idToNode map
  const { preorder, idToNode } = useMemo(() => {
    const p = collectPreorder(root)
    assignPreorderIndices(p)
    const map = new Map<string, TreeNode>()
    p.forEach((n) => map.set(n.id, n))
    return { preorder: p, idToNode: map }
  }, [root])

  // Measure nodes via hidden DOM measurer
  const measureNodes = useCallback((): Map<string, NodeMetric> => {
    const container = containerRef.current
    if (!container) return new Map()

    if (!measurerRef.current) {
      const el = document.createElement('div')
      el.style.cssText = 'position:fixed;top:-10000px;left:-10000px;visibility:hidden;pointer-events:none'
      document.body.appendChild(el)
      measurerRef.current = el
    }
    const measurer = measurerRef.current
    measurer.innerHTML = ''

    const metrics = new Map<string, NodeMetric>()
    preorder.forEach((node) => {
      const el = document.createElement('div')
      el.style.cssText = 'display:inline-block;white-space:nowrap'
      el.className = 'node-content'

      const [subtitle, ...titleLines] = node.label.split('\n')
      const title = titleLines.length > 0 ? titleLines.join(' / ') : subtitle

      if (titleLines.length > 0) {
        const sub = document.createElement('span')
        sub.className = 'node-subtitle'
        sub.textContent = subtitle
        el.appendChild(sub)
      }
      const titleEl = document.createElement('span')
      titleEl.className = 'node-title'
      titleEl.textContent = title
      el.appendChild(titleEl)

      measurer.appendChild(el)
      const rect = el.getBoundingClientRect()
      metrics.set(node.id, {
        width: Math.max(DEFAULT_LAYOUT.minNodeWidth, Math.ceil(rect.width)),
        height: Math.max(DEFAULT_LAYOUT.minNodeHeight, Math.ceil(rect.height)),
      })
    })
    measurer.innerHTML = ''
    return metrics
  }, [preorder])

  // Main render: compute layout + viewport
  const render = useCallback(() => {
    const container = containerRef.current
    if (!container || preorder.length === 0) return

    const vw = container.clientWidth
    const vh = container.clientHeight
    const metrics = measureNodes()

    const activeNode = preorder[activeIndex] ?? null
    const model = activeNode
      ? buildVisibleModel(activeNode, preorder, idToNode, metrics, DEFAULT_LAYOUT)
      : buildEndModel(root, preorder, idToNode, metrics, DEFAULT_LAYOUT)

    const vp = computeViewport(model, cameraZoom, vw, vh, DEFAULT_LAYOUT.cameraTargetCenterBand, null)
    const canvas = computeCanvasSize(model, vp, DEFAULT_LAYOUT.stagePaddingX, DEFAULT_LAYOUT.stagePaddingY)

    setNodes(model.nodes)
    setLinks(model.links)
    setViewport(vp)
    setCanvasSize(canvas)
  }, [preorder, idToNode, activeIndex, cameraZoom, root, measureNodes])

  // Re-render on index / zoom change
  useEffect(() => {
    render()
  }, [render])

  // Resize observer
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const ro = new ResizeObserver(() => render())
    ro.observe(container)
    return () => ro.disconnect()
  }, [render])

  // Keyboard navigation
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault()
        const next = Math.min(activeIndex + 1, preorder.length - 1)
        onIndexChange?.(next)
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault()
        const next = Math.max(activeIndex - 1, 0)
        onIndexChange?.(next)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [activeIndex, preorder.length, onIndexChange])

  // Wheel navigation
  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      if (e.ctrlKey || e.metaKey) return
      e.preventDefault()

      const delta = e.deltaY
      if (wheelBufferRef.current !== 0 && Math.sign(wheelBufferRef.current) !== Math.sign(delta)) {
        wheelBufferRef.current = 0
      }
      wheelBufferRef.current += delta

      const step = Math.trunc(wheelBufferRef.current / DEFAULT_INPUT.wheelThreshold)
      if (step === 0) {
        if (wheelTimerRef.current) clearTimeout(wheelTimerRef.current)
        wheelTimerRef.current = setTimeout(() => { wheelBufferRef.current = 0 }, DEFAULT_INPUT.wheelIdleResetMs)
        return
      }

      const next = Math.max(0, Math.min(activeIndex + step, preorder.length - 1))
      onIndexChange?.(next)
      wheelBufferRef.current -= step * DEFAULT_INPUT.wheelThreshold
      if (wheelTimerRef.current) clearTimeout(wheelTimerRef.current)
      wheelTimerRef.current = setTimeout(() => { wheelBufferRef.current = 0 }, DEFAULT_INPUT.wheelIdleResetMs)
    },
    [activeIndex, preorder.length, onIndexChange],
  )

  // Node hover
  const handleNodeHover = useCallback((node: LayoutNode | null, e?: React.MouseEvent) => {
    setHoveredNode(node)
    if (node && e) {
      setHoverPos({ x: e.clientX, y: e.clientY })
    }
  }, [])

  // Camera transform
  const transform = `scale(${cameraZoom}) translate(${-viewport.x}px, ${-viewport.y}px)`

  return (
    <div
      ref={containerRef}
      className="mindmap-container"
      onWheel={handleWheel}
    >
      {/* Map layer: transformed by camera */}
      <div ref={mapLayerRef} className="map-layer" style={{
        width: canvasSize.width,
        height: canvasSize.height,
        transform,
      }}>
        {/* SVG link layer */}
        <svg
          ref={linkLayerRef}
          className="link-layer"
          viewBox={`0 0 ${canvasSize.width} ${canvasSize.height}`}
          style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }}
        >
          {links.map((link) => (
            <path
              key={link.id}
              className={`mind-link ${link.isPathLink ? 'path-link' : ''} flow-${link.flowType}`}
              d={linkPath(link)}
              pathLength="1"
            />
          ))}
        </svg>

        {/* Node layer */}
        <div className="node-layer">
          {nodes.map((node) => (
            <AgentNode
              key={node.id}
              node={node}
              onClick={() => onNodeClick?.(node.id, node.preorderIndex)}
              onHover={(n, e) => handleNodeHover(n, e)}
              onLeave={() => handleNodeHover(null)}
            />
          ))}
        </div>
      </div>

      {/* Hover preview tooltip */}
      {hoveredNode && (
        <HoverPreview node={hoveredNode} x={hoverPos.x} y={hoverPos.y} />
      )}
    </div>
  )
}
