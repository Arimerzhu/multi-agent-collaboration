import type {
  TreeNode,
  LayoutConfig,
  LayoutNode,
  LayoutLink,
  LayoutModel,
  NodeMetric,
} from './types.js'
import { DEFAULT_LAYOUT } from './types.js'

// ── Tree utilities ──

export function collectPreorder(node: TreeNode): TreeNode[] {
  const list: TreeNode[] = []
  walk(node, list)
  return list
}

function walk(node: TreeNode, list: TreeNode[]) {
  list.push(node)
  node.children.forEach((child) => walk(child, list))
}

export function assignPreorderIndices(preorder: TreeNode[]) {
  preorder.forEach((node, i) => {
    node.preorderIndex = i
  })
}

export function pathToRoot(node: TreeNode): TreeNode[] {
  const path: TreeNode[] = []
  let current: TreeNode | null = node
  while (current) {
    path.unshift(current)
    current = current.parent
  }
  return path
}

// ── Measurement (uses DOM measurer in browser) ──

export function measureNodes(
  nodes: TreeNode[],
  activeNode: TreeNode | null,
  layout: LayoutConfig,
  measurer: HTMLElement,
  createContentFn: (node: TreeNode, isActive: boolean) => HTMLElement,
): Map<string, NodeMetric> {
  const metrics = new Map<string, NodeMetric>()
  measurer.style.position = 'fixed'
  measurer.style.top = '-10000px'
  measurer.style.left = '-10000px'
  measurer.style.visibility = 'hidden'
  measurer.style.pointerEvents = 'none'
  document.body.appendChild(measurer)

  nodes.forEach((node) => {
    const content = createContentFn(node, node.id === activeNode?.id)
    measurer.appendChild(content)
    const rect = content.getBoundingClientRect()
    metrics.set(node.id, {
      width: Math.max(layout.minNodeWidth, Math.ceil(rect.width)),
      height: Math.max(layout.minNodeHeight, Math.ceil(rect.height)),
    })
    content.remove()
  })

  measurer.remove()
  return metrics
}

// ── Subtree measurement (pure math, no DOM) ──

function measureSubtreeHeight(
  node: TreeNode,
  visibleIds: Set<string>,
  metrics: Map<string, NodeMetric>,
  layout: LayoutConfig,
): number {
  const visibleChildren = node.children.filter((c) => visibleIds.has(c.id))
  const metric = metrics.get(node.id) ?? { width: layout.minNodeWidth, height: layout.minNodeHeight }
  if (visibleChildren.length === 0) return metric.height

  const childHeights = visibleChildren.map((c) =>
    measureSubtreeHeight(c, visibleIds, metrics, layout),
  )
  const totalChildHeight =
    childHeights.reduce((s, h) => s + h, 0) + (childHeights.length - 1) * layout.rowGap

  return Math.max(metric.height, totalChildHeight)
}

function getNodeMetric(node: TreeNode, metrics: Map<string, NodeMetric>, layout: LayoutConfig): NodeMetric {
  return metrics.get(node.id) ?? { width: layout.minNodeWidth, height: layout.minNodeHeight }
}

// ── Recursive subtree placement ──

function placeSubtree(
  node: TreeNode,
  visibleIds: Set<string>,
  positions: Map<string, { x: number; y: number }>,
  anchor: { x: number; y: number },
  metrics: Map<string, NodeMetric>,
  layout: LayoutConfig,
) {
  const visibleChildren = node.children.filter((c) => visibleIds.has(c.id))
  positions.set(node.id, { x: anchor.x, y: anchor.y })

  if (visibleChildren.length === 0) return

  const childMeasures = visibleChildren.map((child) => ({
    child,
    height: measureSubtreeHeight(child, visibleIds, metrics, layout),
  }))

  const totalHeight =
    childMeasures.reduce((s, m) => s + m.height, 0) +
    (childMeasures.length - 1) * layout.rowGap

  let childCursor = anchor.y - totalHeight / 2
  const nodeMetric = getNodeMetric(node, metrics, layout)

  childMeasures.forEach(({ child, height }) => {
    const childY = childCursor + height / 2
    const childMetric = getNodeMetric(child, metrics, layout)
    placeSubtree(
      child,
      visibleIds,
      positions,
      {
        x: anchor.x + nodeMetric.width / 2 + layout.pathGap + childMetric.width / 2,
        y: childY,
      },
      metrics,
      layout,
    )
    childCursor += height + layout.rowGap
  })
}

// ── Build visible model (progressive reveal) ──

export function buildVisibleModel(
  activeNode: TreeNode,
  preorder: TreeNode[],
  idToNode: Map<string, TreeNode>,
  metrics: Map<string, NodeMetric>,
  layout: LayoutConfig = DEFAULT_LAYOUT,
): LayoutModel {
  const path = pathToRoot(activeNode)
  const pathIds = new Set(path.map((n) => n.id))
  const visibleIds = new Set(preorder.slice(0, activeNode.preorderIndex + 1).map((n) => n.id))
  const positions = new Map<string, { x: number; y: number }>()
  const nodes: LayoutNode[] = []
  const links: LayoutLink[] = []
  const completedSubtrees: { child: TreeNode; depthIndex: number; height: number }[] = []

  // Collect completed subtrees
  path.forEach((node, depthIndex) => {
    const completeChildren = node.children.filter(
      (c) => visibleIds.has(c.id) && !pathIds.has(c.id),
    )
    completeChildren.forEach((child) => {
      completedSubtrees.push({
        child,
        depthIndex,
        height: measureSubtreeHeight(child, visibleIds, metrics, layout),
      })
    })
  })

  const completedHeight =
    completedSubtrees.reduce((s, st) => s + st.height, 0) +
    Math.max(0, completedSubtrees.length - 1) * layout.rowGap

  const baseline = layout.centerBaseline
  let pathCursorX = layout.stagePaddingX

  // Place path nodes horizontally
  path.forEach((node) => {
    const metric = getNodeMetric(node, metrics, layout)
    positions.set(node.id, {
      x: pathCursorX + metric.width / 2,
      y: baseline,
    })
    pathCursorX += metric.width + layout.pathGap
  })

  // Place completed subtrees above the path
  let cursorY = baseline - layout.rowGap - completedHeight
  completedSubtrees.forEach((subtree) => {
    const parentPos = positions.get(path[subtree.depthIndex].id)!
    const parentMetric = getNodeMetric(path[subtree.depthIndex], metrics, layout)
    const childMetric = getNodeMetric(subtree.child, metrics, layout)
    placeSubtree(
      subtree.child,
      visibleIds,
      positions,
      {
        x: parentPos.x + parentMetric.width / 2 + layout.pathGap + childMetric.width / 2,
        y: cursorY + subtree.height / 2,
      },
      metrics,
      layout,
    )
    cursorY += subtree.height + layout.rowGap
  })

  // Build output nodes + links
  visibleIds.forEach((id) => {
    const node = idToNode.get(id)
    const position = positions.get(id)
    if (!position || !node) return

    const isPath = pathIds.has(id)
    nodes.push({
      id,
      label: node.label,
      x: position.x,
      y: position.y,
      width: getNodeMetric(node, metrics, layout).width,
      height: getNodeMetric(node, metrics, layout).height,
      depth: node.depth,
      preorderIndex: node.preorderIndex,
      isPath,
      isActive: node.id === activeNode.id,
      isComplete: !isPath,
      agentId: node.agentId,
      agentType: node.agentType,
      status: node.status,
      metadata: node.metadata,
    })

    if (node.parent && positions.has(node.parent.id)) {
      const parentMetric = getNodeMetric(node.parent, metrics, layout)
      const nodeMetric = getNodeMetric(node, metrics, layout)
      links.push({
        id: `${node.parent.id}->${node.id}`,
        from: positions.get(node.parent.id)!,
        fromWidth: parentMetric.width,
        to: position,
        toWidth: nodeMetric.width,
        isPathLink: pathIds.has(node.parent.id) && pathIds.has(node.id),
        flowType: 'data',
      })
    }
  })

  return { nodes, links, baseline, isEnd: false }
}

// ── Build end model (full tree overview) ──

export function buildEndModel(
  root: TreeNode,
  preorder: TreeNode[],
  idToNode: Map<string, TreeNode>,
  metrics: Map<string, NodeMetric>,
  layout: LayoutConfig = DEFAULT_LAYOUT,
): LayoutModel {
  const visibleIds = new Set(preorder.map((n) => n.id))
  const positions = new Map<string, { x: number; y: number }>()
  const nodes: LayoutNode[] = []
  const links: LayoutLink[] = []
  const rootMetric = getNodeMetric(root, metrics, layout)

  placeSubtree(
    root,
    visibleIds,
    positions,
    {
      x: layout.stagePaddingX + rootMetric.width / 2,
      y: layout.centerBaseline,
    },
    metrics,
    layout,
  )

  visibleIds.forEach((id) => {
    const node = idToNode.get(id)
    const position = positions.get(id)
    if (!position || !node) return

    nodes.push({
      id,
      label: node.label,
      x: position.x,
      y: position.y,
      width: getNodeMetric(node, metrics, layout).width,
      height: getNodeMetric(node, metrics, layout).height,
      depth: node.depth,
      preorderIndex: node.preorderIndex,
      isPath: false,
      isActive: false,
      isComplete: false,
      agentId: node.agentId,
      agentType: node.agentType,
      status: node.status,
      metadata: node.metadata,
    })

    if (node.parent && positions.has(node.parent.id)) {
      const parentMetric = getNodeMetric(node.parent, metrics, layout)
      const nodeMetric = getNodeMetric(node, metrics, layout)
      links.push({
        id: `${node.parent.id}->${node.id}`,
        from: positions.get(node.parent.id)!,
        fromWidth: parentMetric.width,
        to: position,
        toWidth: nodeMetric.width,
        isPathLink: false,
        flowType: 'data',
      })
    }
  })

  return { nodes, links, baseline: layout.centerBaseline, isEnd: true }
}
