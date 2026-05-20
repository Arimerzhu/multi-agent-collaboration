import { useState, useMemo } from 'react'
import { MindMapCanvas } from '@/components/mindmap/MindMapCanvas'
import { createSampleWorkflow } from '@/data/sample-workflow'
import { collectPreorder, assignPreorderIndices } from '@/engine/layout'
import { ChevronLeft, ChevronRight, Play, Pause, SkipBack, SkipForward } from 'lucide-react'

export function MindMapDemo() {
  const root = useMemo(() => createSampleWorkflow(), [])
  const preorder = useMemo(() => {
    const p = collectPreorder(root)
    assignPreorderIndices(p)
    return p
  }, [root])

  const [activeIndex, setActiveIndex] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [overviewMode, setOverviewMode] = useState(false)

  // Auto-play
  useMemo(() => {
    if (!isPlaying) return
    const timer = setInterval(() => {
      setActiveIndex((prev) => {
        if (prev >= preorder.length - 1) {
          // 到达最后一个节点后，自动进入总览模式
          setOverviewMode(true)
          setIsPlaying(false)
          return prev
        }
        return prev + 1
      })
    }, 1500)
    return () => clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying])

  const activeNode = preorder[activeIndex]
  const progress = preorder.length > 0 ? ((activeIndex + 1) / preorder.length) * 100 : 0

  return (
    <div style={{ width: '100vw', height: '100vh', display: 'flex', flexDirection: 'column' }}>
      {/* Top bar */}
      <div style={{
        height: 48,
        background: 'rgba(255,255,255,0.9)',
        borderBottom: '1px solid rgba(0,0,0,0.06)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 16px',
        backdropFilter: 'blur(8px)',
        flexShrink: 0,
      }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: '#172033' }}>
          智能体编排平台 — 工作流可视化
        </div>
        <div style={{ fontSize: 12, color: '#6b745d' }}>
          {activeIndex + 1} / {preorder.length} 节点
        </div>
      </div>

      {/* Mindmap canvas */}
      <div style={{ flex: 1, position: 'relative' }}>
        <MindMapCanvas
          root={root}
          activeIndex={overviewMode ? preorder.length : activeIndex}
          onIndexChange={(idx) => { setOverviewMode(false); setActiveIndex(idx); }}
        />
      </div>

      {/* Bottom controls */}
      <div style={{
        height: 64,
        background: 'rgba(255,255,255,0.95)',
        borderTop: '1px solid rgba(0,0,0,0.06)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
        padding: '0 16px',
        backdropFilter: 'blur(8px)',
        flexShrink: 0,
      }}>
        {/* Progress slider */}
        <div style={{ flex: 1, maxWidth: 400, display: 'flex', alignItems: 'center', gap: 8 }}>
          <input
            type="range"
            min={0}
            max={preorder.length - 1}
            value={activeIndex}
            onChange={(e) => setActiveIndex(Number(e.target.value))}
            style={{ flex: 1, accentColor: '#d8894f' }}
          />
          <div style={{
            width: 48,
            height: 4,
            background: '#e5e7eb',
            borderRadius: 2,
            overflow: 'hidden',
          }}>
            <div style={{
              width: `${progress}%`,
              height: '100%',
              background: '#d8894f',
              borderRadius: 2,
              transition: 'width 300ms ease',
            }} />
          </div>
        </div>

        {/* Navigation buttons */}
        <button
          onClick={() => setActiveIndex(0)}
          disabled={activeIndex === 0}
          style={navBtnStyle}
          title="回到起点"
        >
          <SkipBack size={16} />
        </button>
        <button
          onClick={() => setActiveIndex(Math.max(0, activeIndex - 1))}
          disabled={activeIndex === 0}
          style={navBtnStyle}
          title="上一步"
        >
          <ChevronLeft size={16} />
        </button>
        <button
          onClick={() => setIsPlaying(!isPlaying)}
          style={{ ...navBtnStyle, background: isPlaying ? '#d8894f' : '#183a4a', color: '#fff' }}
          title={isPlaying ? '暂停' : '自动播放'}
        >
          {isPlaying ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <button
          onClick={() => setActiveIndex(Math.min(preorder.length - 1, activeIndex + 1))}
          disabled={activeIndex >= preorder.length - 1}
          style={navBtnStyle}
          title="下一步"
        >
          <ChevronRight size={16} />
        </button>
        <button
          onClick={() => setActiveIndex(preorder.length - 1)}
          disabled={activeIndex >= preorder.length - 1}
          style={navBtnStyle}
          title="跳到结尾"
        >
          <SkipForward size={16} />
        </button>

        {/* Overview / Active node info */}
        {overviewMode ? (
          <button
            onClick={() => { setOverviewMode(false); setActiveIndex(preorder.length - 1); }}
            style={{
              marginLeft: 16, padding: '6px 12px', background: '#7c3aed', color: '#fff',
              borderRadius: 8, fontSize: 12, border: 'none', cursor: 'pointer',
            }}
          >
            📋 总览模式 — 点击返回
          </button>
        ) : activeNode ? (
          <div style={{
            marginLeft: 16,
            padding: '6px 12px',
            background: '#f3f4f6',
            borderRadius: 8,
            fontSize: 12,
            color: '#374151',
            maxWidth: 200,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}>
            {activeNode.label.replace(/\n/g, ' / ')}
          </div>
        ) : null}
      </div>
    </div>
  )
}

const navBtnStyle: React.CSSProperties = {
  width: 36,
  height: 36,
  borderRadius: 8,
  border: '1px solid rgba(0,0,0,0.1)',
  background: '#fff',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'pointer',
  color: '#374151',
  transition: 'all 150ms ease',
}
