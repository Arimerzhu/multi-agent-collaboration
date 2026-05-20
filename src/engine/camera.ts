import type { LayoutModel, LayoutNode, Viewport } from './types.js'

export function computeViewport(
  model: LayoutModel,
  cameraZoom: number,
  viewportWidth: number,
  viewportHeight: number,
  centerBandRatio: number,
  targetIndex: number | null,
): Viewport {
  const logicalWidth = viewportWidth / cameraZoom
  const logicalHeight = viewportHeight / cameraZoom

  if (model.nodes.length === 0) {
    return { x: 0, y: 0, width: logicalWidth, height: logicalHeight }
  }

  if (model.isEnd) {
    return computeEndViewport(model, logicalWidth, logicalHeight, centerBandRatio, targetIndex)
  }

  const pathNodes = model.nodes.filter((n) => n.isPath)
  const pathMinX = Math.min(...pathNodes.map((n) => n.x - n.width / 2))
  const pathMaxX = Math.max(...pathNodes.map((n) => n.x + n.width / 2))
  const pathCenterX = (pathMinX + pathMaxX) / 2

  const activeNode = model.nodes.find((n) => n.isActive)
  const targetNode =
    targetIndex === null
      ? activeNode
      : model.nodes.find((n) => n.preorderIndex === targetIndex) ?? activeNode

  let viewportX = pathCenterX - logicalWidth / 2
  let viewportY = model.baseline - logicalHeight / 2

  if (targetNode) {
    viewportX = keepInCenterBand(viewportX, logicalWidth, targetNode.x, centerBandRatio)
    viewportY = keepInCenterBand(viewportY, logicalHeight, targetNode.y, centerBandRatio)
  }

  return { x: viewportX, y: viewportY, width: logicalWidth, height: logicalHeight }
}

function computeEndViewport(
  model: LayoutModel,
  logicalWidth: number,
  logicalHeight: number,
  centerBandRatio: number,
  targetIndex: number | null,
): Viewport {
  const bounds = computeModelBounds(model.nodes)
  const graphCenterX = (bounds.minX + bounds.maxX) / 2
  const graphCenterY = (bounds.minY + bounds.maxY) / 2

  const targetNode = model.nodes.find((n) => n.preorderIndex === targetIndex)

  let viewportX = graphCenterX - logicalWidth / 2
  let viewportY = graphCenterY - logicalHeight / 2

  if (targetNode) {
    viewportX = keepInCenterBand(viewportX, logicalWidth, targetNode.x, centerBandRatio)
    viewportY = keepInCenterBand(viewportY, logicalHeight, targetNode.y, centerBandRatio)
  }

  return { x: viewportX, y: viewportY, width: logicalWidth, height: logicalHeight }
}

function computeModelBounds(nodes: LayoutNode[]) {
  return nodes.reduce(
    (b, n) => ({
      minX: Math.min(b.minX, n.x - n.width / 2),
      maxX: Math.max(b.maxX, n.x + n.width / 2),
      minY: Math.min(b.minY, n.y - n.height / 2),
      maxY: Math.max(b.maxY, n.y + n.height / 2),
    }),
    { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity },
  )
}

function keepInCenterBand(
  viewportStart: number,
  viewportSize: number,
  nodeCenter: number,
  centerBandRatio: number,
): number {
  const bandPadding = (viewportSize * (1 - centerBandRatio)) / 2
  const bandStart = viewportStart + bandPadding
  const bandEnd = viewportStart + viewportSize - bandPadding

  if (nodeCenter < bandStart) return nodeCenter - bandPadding
  if (nodeCenter > bandEnd) return nodeCenter - viewportSize + bandPadding
  return viewportStart
}

// ── Canvas size computation ──

export function computeCanvasSize(
  model: LayoutModel,
  viewport: Viewport,
  stagePaddingX: number,
  stagePaddingY: number,
): { width: number; height: number } {
  const maxRight = model.nodes.reduce((m, n) => Math.max(m, n.x + n.width / 2), 0)
  const maxBottom = model.nodes.reduce((m, n) => Math.max(m, n.y + n.height / 2), 0)

  return {
    width: Math.max(viewport.x + viewport.width, maxRight + stagePaddingX),
    height: Math.max(viewport.y + viewport.height, maxBottom + stagePaddingY),
  }
}
