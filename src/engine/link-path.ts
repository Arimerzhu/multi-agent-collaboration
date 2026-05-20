import type { LayoutLink } from './types.js'

export function linkPath(link: LayoutLink): string {
  const startX = link.from.x + link.fromWidth / 2
  const startY = link.from.y
  const endX = link.to.x - link.toWidth / 2
  const endY = link.to.y
  const midX = startX + Math.max(36, (endX - startX) * 0.5)

  return `M ${startX} ${startY} C ${midX} ${startY}, ${midX} ${endY}, ${endX} ${endY}`
}

// Midpoint of the link (for placing data flow label / particle)
export function linkMidpoint(link: LayoutLink): { x: number; y: number } {
  const startX = link.from.x + link.fromWidth / 2
  const endX = link.to.x - link.toWidth / 2
  return {
    x: (startX + endX) / 2,
    y: (link.from.y + link.to.y) / 2,
  }
}
