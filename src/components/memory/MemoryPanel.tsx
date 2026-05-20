import { useState, useEffect, useCallback } from 'react'
import { useStore } from '@/store'
import type { MemoryLevel, MemoryNodeType } from '@/types'

interface MemoryPanelProps {
  projectId: string
  agentId?: string
}

const LEVEL_COLORS: Record<MemoryLevel, string> = {
  platform: '#8b5cf6',
  user: '#3b82f6',
  project: '#10b981',
  agent: '#f59e0b',
}

const TYPE_ICONS: Record<MemoryNodeType, string> = {
  fact: '📌',
  dialogue: '💬',
  task: '✅',
  preference: '⭐',
  context: '📄',
  result: '🎯',
}

export function MemoryPanel({ projectId, agentId }: MemoryPanelProps) {
  const {
    memoryNodes, memoryStats,
    loadMemoryStats, queryMemory, remember, forget, compressAgentMemory,
  } = useStore()

  const [filterLevel, setFilterLevel] = useState<MemoryLevel | ''>('')
  const [filterType, setFilterType] = useState<MemoryNodeType | ''>('')
  const [searchText, setSearchText] = useState('')
  const [showAddForm, setShowAddForm] = useState(false)
  const [newContent, setNewContent] = useState('')
  const [newType, setNewType] = useState<MemoryNodeType>('fact')
  const [newLevel, setNewLevel] = useState<MemoryLevel>(agentId ? 'agent' : 'project')
  const [compressing, setCompressing] = useState(false)

  useEffect(() => {
    loadMemoryStats(projectId)
    queryMemory(projectId, buildQuery())
  }, [projectId])

  const buildQuery = useCallback(() => {
    const q: Record<string, string | number> = { limit: '100' }
    if (agentId) q.agentId = agentId
    if (filterLevel) q.level = filterLevel
    if (filterType) q.type = filterType
    if (searchText) q.search = searchText
    return q
  }, [agentId, filterLevel, filterType, searchText])

  const handleSearch = () => {
    queryMemory(projectId, buildQuery())
  }

  const handleRemember = async () => {
    if (!newContent.trim()) return
    await remember(projectId, {
      level: newLevel,
      type: newType,
      content: newContent.trim(),
      agentId,
    })
    setNewContent('')
    setShowAddForm(false)
    handleSearch()
    loadMemoryStats(projectId)
  }

  const handleForget = async (nodeId: string) => {
    await forget(projectId, nodeId)
    loadMemoryStats(projectId)
  }

  const handleCompress = async () => {
    if (!agentId) return
    setCompressing(true)
    try {
      await compressAgentMemory(projectId, agentId)
      handleSearch()
      loadMemoryStats(projectId)
    } finally {
      setCompressing(false)
    }
  }

  const formatTime = (ts: string) => {
    const d = new Date(ts)
    return d.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
  }

  const importanceBar = (imp: number) => {
    const width = Math.round(imp * 100)
    const color = imp > 0.7 ? '#10b981' : imp > 0.4 ? '#f59e0b' : '#6b7280'
    return (
      <div style={{ width: 40, height: 4, background: '#374151', borderRadius: 2 }}>
        <div style={{ width: `${width}%`, height: '100%', background: color, borderRadius: 2 }} />
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', color: '#e5e7eb' }}>
      {/* Header */}
      <div style={{ padding: '12px 16px', borderBottom: '1px solid #374151' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>🧠 记忆面板</h3>
          <div style={{ display: 'flex', gap: 6 }}>
            {agentId && (
              <button
                onClick={handleCompress}
                disabled={compressing}
                style={{
                  padding: '4px 10px', fontSize: 11, borderRadius: 4,
                  background: '#7c3aed', color: '#fff', border: 'none', cursor: compressing ? 'wait' : 'pointer',
                  opacity: compressing ? 0.6 : 1,
                }}
              >
                {compressing ? '压缩中...' : '压缩上下文'}
              </button>
            )}
            <button
              onClick={() => setShowAddForm(!showAddForm)}
              style={{
                padding: '4px 10px', fontSize: 11, borderRadius: 4,
                background: '#10b981', color: '#fff', border: 'none', cursor: 'pointer',
              }}
            >
              {showAddForm ? '取消' : '+ 添加记忆'}
            </button>
          </div>
        </div>

        {/* Stats */}
        {memoryStats && (
          <div style={{ display: 'flex', gap: 12, fontSize: 11, color: '#9ca3af' }}>
            <span>总计 {memoryStats.totalNodes} 条</span>
            <span>~{memoryStats.totalTokens} tokens</span>
            {memoryStats.compressionCount > 0 && (
              <span style={{ color: '#a78bfa' }}>已压缩 {memoryStats.compressionCount} 次</span>
            )}
          </div>
        )}
      </div>

      {/* Add form */}
      {showAddForm && (
        <div style={{ padding: '12px 16px', borderBottom: '1px solid #374151', background: '#1f2937' }}>
          <textarea
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            placeholder="输入记忆内容..."
            style={{
              width: '100%', minHeight: 60, padding: 8, borderRadius: 4,
              background: '#111827', border: '1px solid #374151', color: '#e5e7eb',
              fontSize: 12, resize: 'vertical', marginBottom: 8,
            }}
          />
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <select
              value={newLevel}
              onChange={(e) => setNewLevel(e.target.value as MemoryLevel)}
              style={{ padding: '4px 8px', borderRadius: 4, background: '#111827', border: '1px solid #374151', color: '#e5e7eb', fontSize: 11 }}
            >
              <option value="agent">智能体</option>
              <option value="project">项目</option>
              <option value="user">用户</option>
              <option value="platform">平台</option>
            </select>
            <select
              value={newType}
              onChange={(e) => setNewType(e.target.value as MemoryNodeType)}
              style={{ padding: '4px 8px', borderRadius: 4, background: '#111827', border: '1px solid #374151', color: '#e5e7eb', fontSize: 11 }}
            >
              <option value="fact">📌 事实</option>
              <option value="result">🎯 结果</option>
              <option value="task">✅ 任务</option>
              <option value="preference">⭐ 偏好</option>
              <option value="context">📄 上下文</option>
              <option value="dialogue">💬 对话</option>
            </select>
            <button
              onClick={handleRemember}
              disabled={!newContent.trim()}
              style={{
                padding: '4px 12px', borderRadius: 4, background: '#10b981',
                color: '#fff', border: 'none', cursor: newContent.trim() ? 'pointer' : 'not-allowed',
                fontSize: 11, opacity: newContent.trim() ? 1 : 0.5,
              }}
            >
              保存
            </button>
          </div>
        </div>
      )}

      {/* Filters */}
      <div style={{ padding: '8px 16px', borderBottom: '1px solid #374151', display: 'flex', gap: 8, alignItems: 'center' }}>
        <input
          type="text"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
          placeholder="搜索记忆..."
          style={{
            flex: 1, padding: '4px 8px', borderRadius: 4,
            background: '#111827', border: '1px solid #374151', color: '#e5e7eb',
            fontSize: 11,
          }}
        />
        <select
          value={filterLevel}
          onChange={(e) => { setFilterLevel(e.target.value as MemoryLevel | ''); handleSearch(); }}
          style={{ padding: '4px 8px', borderRadius: 4, background: '#111827', border: '1px solid #374151', color: '#e5e7eb', fontSize: 11 }}
        >
          <option value="">全部层级</option>
          <option value="agent">智能体</option>
          <option value="project">项目</option>
          <option value="user">用户</option>
          <option value="platform">平台</option>
        </select>
        <select
          value={filterType}
          onChange={(e) => { setFilterType(e.target.value as MemoryNodeType | ''); handleSearch(); }}
          style={{ padding: '4px 8px', borderRadius: 4, background: '#111827', border: '1px solid #374151', color: '#e5e7eb', fontSize: 11 }}
        >
          <option value="">全部类型</option>
          <option value="fact">事实</option>
          <option value="result">结果</option>
          <option value="task">任务</option>
          <option value="preference">偏好</option>
          <option value="context">上下文</option>
          <option value="dialogue">对话</option>
        </select>
        <button
          onClick={handleSearch}
          style={{
            padding: '4px 10px', borderRadius: 4, background: '#374151',
            color: '#e5e7eb', border: 'none', cursor: 'pointer', fontSize: 11,
          }}
        >
          搜索
        </button>
      </div>

      {/* Memory list */}
      <div style={{ flex: 1, overflow: 'auto', padding: '8px 0' }}>
        {memoryNodes.length === 0 ? (
          <div style={{ padding: 24, textAlign: 'center', color: '#6b7280', fontSize: 12 }}>
            暂无记忆数据
          </div>
        ) : (
          memoryNodes.map((node) => (
            <div
              key={node.id}
              style={{
                padding: '8px 16px', borderBottom: '1px solid #1f2937',
                display: 'flex', gap: 8, alignItems: 'flex-start',
              }}
            >
              <span style={{ fontSize: 14, flexShrink: 0, marginTop: 2 }}>
                {TYPE_ICONS[node.type]}
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12, lineHeight: 1.4, color: '#d1d5db', wordBreak: 'break-all' }}>
                  {node.content}
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 4 }}>
                  <span
                    style={{
                      fontSize: 10, padding: '1px 6px', borderRadius: 3,
                      background: LEVEL_COLORS[node.level] + '22',
                      color: LEVEL_COLORS[node.level],
                    }}
                  >
                    {node.level}
                  </span>
                  <span style={{ fontSize: 10, color: '#6b7280' }}>
                    {formatTime(node.timestamp)}
                  </span>
                  {importanceBar(node.importance)}
                  <span style={{ fontSize: 10, color: '#6b7280' }}>
                    {node.tokens}t
                  </span>
                </div>
              </div>
              <button
                onClick={() => handleForget(node.id)}
                style={{
                  padding: '2px 6px', fontSize: 10, borderRadius: 3,
                  background: 'transparent', border: '1px solid #374151',
                  color: '#6b7280', cursor: 'pointer', flexShrink: 0,
                }}
                title="删除"
              >
                ✕
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
