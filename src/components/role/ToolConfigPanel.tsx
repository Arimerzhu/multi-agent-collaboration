import { useState } from 'react'
import type { ToolConfig, ToolType } from '@/types'
import { Plus, Trash2, ChevronDown, ChevronRight, Wrench, Terminal, Globe, Box } from 'lucide-react'

interface ToolConfigPanelProps {
  tools: ToolConfig[]
  onChange: (tools: ToolConfig[]) => void
}

const TOOL_TYPE_META: Record<ToolType, { label: string; icon: typeof Wrench; color: string; fields: { key: string; label: string; placeholder: string }[] }> = {
  mcp: {
    label: 'MCP 工具',
    icon: Globe,
    color: '#8b5cf6',
    fields: [
      { key: 'serverUrl', label: 'Server URL', placeholder: 'http://localhost:3000' },
      { key: 'toolName', label: '工具名称', placeholder: 'my_tool' },
    ],
  },
  cli: {
    label: 'CLI 工具',
    icon: Terminal,
    color: '#10b981',
    fields: [
      { key: 'command', label: '命令', placeholder: 'git' },
      { key: 'args', label: '参数（JSON 数组）', placeholder: '["status"]' },
    ],
  },
  api: {
    label: 'API 工具',
    icon: Globe,
    color: '#3b82f6',
    fields: [
      { key: 'endpoint', label: '端点', placeholder: 'https://api.example.com/search' },
      { key: 'method', label: '方法', placeholder: 'GET' },
      { key: 'headers', label: 'Headers（JSON）', placeholder: '{"Authorization":"Bearer ..."}' },
    ],
  },
  builtin: {
    label: '内置工具',
    icon: Box,
    color: '#f59e0b',
    fields: [],
  },
}

const BUILTIN_TOOLS = [
  { name: 'file_read', description: '读取文件内容' },
  { name: 'file_write', description: '写入文件内容' },
  { name: 'code_exec', description: '执行代码片段' },
  { name: 'web_search', description: '网络搜索' },
  { name: 'context_manage', description: '上下文管理' },
]

export function ToolConfigPanel({ tools, onChange }: ToolConfigPanelProps) {
  const [expanded, setExpanded] = useState<string | null>(null)
  const [showAdd, setShowAdd] = useState(false)

  const addTool = (type: ToolType) => {
    const meta = TOOL_TYPE_META[type]
    const newTool: ToolConfig = {
      id: `tool-${Date.now()}`,
      type,
      name: meta.label,
      description: '',
      config: type === 'builtin' ? { name: BUILTIN_TOOLS[0].name } : {},
    }
    onChange([...tools, newTool])
    setShowAdd(false)
    setExpanded(newTool.id)
  }

  const addBuiltinTool = (name: string, description: string) => {
    const newTool: ToolConfig = {
      id: `tool-${Date.now()}`,
      type: 'builtin',
      name,
      description,
      config: { name },
    }
    onChange([...tools, newTool])
    setShowAdd(false)
  }

  const updateTool = (id: string, updates: Partial<ToolConfig>) => {
    onChange(tools.map((t) => (t.id === id ? { ...t, ...updates } : t)))
  }

  const removeTool = (id: string) => {
    onChange(tools.filter((t) => t.id !== id))
  }

  const updateToolConfig = (id: string, key: string, value: string) => {
    onChange(
      tools.map((t) =>
        t.id === id ? { ...t, config: { ...t.config, [key]: value } } : t,
      ),
    )
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <label className="block text-sm text-[var(--color-text-secondary)]">工具配置</label>
        <button
          onClick={() => setShowAdd(!showAdd)}
          className="flex items-center gap-1 text-xs text-[var(--color-accent)] hover:text-[var(--color-accent-hover)]"
        >
          <Plus size={14} />
          添加工具
        </button>
      </div>

      {showAdd && (
        <div className="mb-3 p-3 bg-[var(--color-bg-tertiary)] rounded-xl border border-[var(--color-border)]">
          <div className="grid grid-cols-2 gap-2 mb-3">
            {(Object.entries(TOOL_TYPE_META) as [ToolType, typeof TOOL_TYPE_META[ToolType]][]).map(
              ([type, meta]) => {
                const Icon = meta.icon
                return (
                  <button
                    key={type}
                    onClick={() => type === 'builtin' ? undefined : addTool(type)}
                    className="flex items-center gap-2 p-2 rounded-lg hover:bg-[var(--color-border)] transition-colors text-left"
                  >
                    <Icon size={16} style={{ color: meta.color }} />
                    <span className="text-sm">{meta.label}</span>
                  </button>
                )
              },
            )}
          </div>

          <div>
            <p className="text-xs text-[var(--color-text-secondary)] mb-2">内置工具：</p>
            <div className="flex flex-wrap gap-1.5">
              {BUILTIN_TOOLS.map((bt) => (
                <button
                  key={bt.name}
                  onClick={() => addBuiltinTool(bt.name, bt.description)}
                  className="px-2 py-1 text-xs bg-[var(--color-bg-secondary)] hover:bg-[var(--color-accent)]/10 border border-[var(--color-border)] rounded-lg transition-colors"
                  title={bt.description}
                >
                  {bt.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="space-y-2">
        {tools.map((tool) => {
          const meta = TOOL_TYPE_META[tool.type]
          const Icon = meta.icon
          const isExpanded = expanded === tool.id

          return (
            <div
              key={tool.id}
              className="bg-[var(--color-bg-tertiary)] rounded-xl border border-[var(--color-border)]"
            >
              <div
                className="flex items-center gap-2 px-3 py-2 cursor-pointer"
                onClick={() => setExpanded(isExpanded ? null : tool.id)}
              >
                {isExpanded ? (
                  <ChevronDown size={14} className="text-[var(--color-text-secondary)]" />
                ) : (
                  <ChevronRight size={14} className="text-[var(--color-text-secondary)]" />
                )}
                <Icon size={14} style={{ color: meta.color }} />
                <span className="text-sm flex-1">{tool.name}</span>
                <span
                  className="text-[10px] px-1.5 py-0.5 rounded-md"
                  style={{ backgroundColor: meta.color + '20', color: meta.color }}
                >
                  {meta.label}
                </span>
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    removeTool(tool.id)
                  }}
                  className="p-0.5 text-[var(--color-text-secondary)] hover:text-red-400"
                >
                  <Trash2 size={12} />
                </button>
              </div>

              {isExpanded && (
                <div className="px-3 pb-3 space-y-2">
                  <div>
                    <label className="block text-xs text-[var(--color-text-secondary)] mb-1">名称</label>
                    <input
                      type="text"
                      value={tool.name}
                      onChange={(e) => updateTool(tool.id, { name: e.target.value })}
                      className="w-full px-2 py-1.5 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-lg text-sm focus:border-[var(--color-accent)] transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--color-text-secondary)] mb-1">描述</label>
                    <input
                      type="text"
                      value={tool.description}
                      onChange={(e) => updateTool(tool.id, { description: e.target.value })}
                      placeholder="工具用途描述..."
                      className="w-full px-2 py-1.5 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-lg text-sm focus:border-[var(--color-accent)] transition-colors"
                    />
                  </div>

                  {tool.type === 'builtin' ? (
                    <div>
                      <label className="block text-xs text-[var(--color-text-secondary)] mb-1">内置工具</label>
                      <select
                        value={tool.config.name as string}
                        onChange={(e) => updateToolConfig(tool.id, 'name', e.target.value)}
                        className="w-full px-2 py-1.5 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-lg text-sm focus:border-[var(--color-accent)] transition-colors"
                      >
                        {BUILTIN_TOOLS.map((bt) => (
                          <option key={bt.name} value={bt.name}>
                            {bt.name} — {bt.description}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    meta.fields.map((field) => (
                      <div key={field.key}>
                        <label className="block text-xs text-[var(--color-text-secondary)] mb-1">
                          {field.label}
                        </label>
                        <input
                          type="text"
                          value={(tool.config[field.key] as string) ?? ''}
                          onChange={(e) => updateToolConfig(tool.id, field.key, e.target.value)}
                          placeholder={field.placeholder}
                          className="w-full px-2 py-1.5 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-lg text-sm font-mono focus:border-[var(--color-accent)] transition-colors"
                        />
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )
        })}

        {tools.length === 0 && (
          <p className="text-xs text-[var(--color-text-secondary)] text-center py-3">
            暂未配置工具
          </p>
        )}
      </div>
    </div>
  )
}
