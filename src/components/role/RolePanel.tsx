import { useStore } from '@/store'
import { useState } from 'react'
import { Plus, Trash2, Edit2, X, Loader2, AlertCircle, RefreshCcw, Users, Sparkles, ChevronDown } from 'lucide-react'
import { ToolConfigPanel } from './ToolConfigPanel'
import type { Role, RoleType } from '@/types'

const ROLE_TEMPLATES: { type: RoleType; name: string; color: string }[] = [
  { type: 'questioner', name: '提问者', color: '#3b82f6' },
  { type: 'planner', name: '计划者', color: '#8b5cf6' },
  { type: 'executor', name: '执行者', color: '#10b981' },
  { type: 'evaluator', name: '评价者', color: '#f59e0b' },
  { type: 'inspector', name: '检察官', color: '#ef4444' },
]

const AGENT_TYPES = [
  { id: 'claude', name: 'Claude', icon: 'C', color: '#3b82f6', description: 'Anthropic Claude 模型' },
  { id: 'codex', name: 'CodeX', icon: 'X', color: '#8b5cf6', description: '代码专用模型' },
  { id: 'solo', name: 'Solo', icon: 'S', color: '#10b981', description: '独立运行智能体' },
  { id: 'wukong', name: '悟空', icon: '悟', color: '#f59e0b', description: '本地悟空智能体' },
  { id: 'custom', name: '自定义', icon: '自', color: '#6b7280', description: '自定义配置' },
]

const MODELS_BY_AGENT: Record<string, { name: string; value: string }[]> = {
  claude: [
    { name: 'Claude Sonnet', value: 'claude-sonnet-4-6' },
    { name: 'Claude Haiku', value: 'claude-haiku-4-5-20251001' },
    { name: 'Claude Opus', value: 'claude-opus-4-7' },
  ],
  codex: [
    { name: 'CodeLlama 7B', value: 'codellama-7b' },
    { name: 'CodeLlama 13B', value: 'codellama-13b' },
    { name: 'StarCoder', value: 'starcoder' },
  ],
  solo: [
    { name: 'Solo Lite', value: 'solo-lite' },
    { name: 'Solo Pro', value: 'solo-pro' },
  ],
  wukong: [
    { name: '悟空-标准', value: 'wukong-standard' },
    { name: '悟空-专业', value: 'wukong-pro' },
    { name: '悟空-企业', value: 'wukong-enterprise' },
  ],
  custom: [
    { name: '自定义模型', value: 'custom-model' },
  ],
}

interface RolePanelProps {
  projectId: string
}

export function RolePanel({ projectId }: RolePanelProps) {
  const { roles, createRole, updateRole, deleteRole, isLoading, error, clearError, loadRoles } = useStore()
  const [editing, setEditing] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [selectedAgent, setSelectedAgent] = useState('claude')
  const [showAgentDropdown, setShowAgentDropdown] = useState(false)
  const [form, setForm] = useState<Partial<Role>>({
    name: '',
    type: 'custom',
    color: '#6b7280',
    systemPrompt: '',
    model: 'claude-sonnet-4-6',
    contextConfig: { maxTokens: 4096, includeFiles: [], summarization: true },
    tools: [],
  })
  const [localError, setLocalError] = useState<string | null>(null)
  const [localLoading, setLocalLoading] = useState(false)

  const handleCreate = async () => {
    if (!form.name?.trim()) {
      setLocalError('请输入角色名称')
      return
    }
    try {
      setLocalLoading(true)
      setLocalError(null)
      if (editing) {
        await updateRole(projectId, editing, form)
      } else {
        await createRole(projectId, form)
      }
      setForm({
        name: '',
        type: 'custom',
        color: '#6b7280',
        systemPrompt: '',
        model: 'claude-sonnet-4-6',
        contextConfig: { maxTokens: 4096, includeFiles: [], summarization: true },
        tools: [],
      })
      setSelectedAgent('claude')
      setShowForm(false)
      setEditing(null)
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : '操作失败')
    } finally {
      setLocalLoading(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('确定删除此角色？')) return
    try {
      setLocalLoading(true)
      setLocalError(null)
      await deleteRole(projectId, id)
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : '删除失败')
    } finally {
      setLocalLoading(false)
    }
  }

  const handleRetry = () => {
    clearError()
    setLocalError(null)
    loadRoles(projectId)
  }

  const handleAgentChange = (agentId: string) => {
    setSelectedAgent(agentId)
    const models = MODELS_BY_AGENT[agentId] || []
    if (models.length > 0) {
      setForm((f) => ({ ...f, model: models[0].value }))
    }
    setShowAgentDropdown(false)
  }

  if (isLoading && roles.length === 0) {
    return (
      <div className="p-6 h-full flex flex-col items-center justify-center">
        <Loader2 className="w-10 h-10 animate-spin text-orange-500 mb-3" />
        <p className="text-[var(--color-text-secondary)]">加载角色中...</p>
      </div>
    )
  }

  if (error && roles.length === 0) {
    return (
      <div className="p-6 h-full flex flex-col items-center justify-center">
        <div className="w-16 h-16 rounded-full bg-red-50 flex items-center justify-center mb-4">
          <AlertCircle className="w-8 h-8 text-red-500" />
        </div>
        <h3 className="text-lg font-semibold text-[var(--color-text-primary)] mb-2">加载失败</h3>
        <p className="text-[var(--color-text-secondary)] mb-4 text-center max-w-md">{error}</p>
        <button
          onClick={handleRetry}
          className="flex items-center gap-2 px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-xl transition-all"
        >
          <RefreshCcw size={16} />
          重试
        </button>
      </div>
    )
  }

  const currentAgent = AGENT_TYPES.find((a) => a.id === selectedAgent)

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-100 to-red-100 flex items-center justify-center">
            <Users size={18} className="text-orange-500" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">角色管理</h2>
            <p className="text-sm text-[var(--color-text-secondary)]">配置协作中的 AI 角色</p>
          </div>
        </div>
        <button
          onClick={() => setShowForm(true)}
          disabled={localLoading}
          className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-orange-500 to-red-500 hover:from-orange-600 hover:to-red-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium rounded-xl text-sm transition-all shadow-sm hover:shadow-md"
        >
          <Plus size={18} />
          添加角色
        </button>
      </div>

      {(localError || error) && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3">
          <AlertCircle size={18} className="text-red-500 mt-0.5 flex-shrink-0" />
          <div className="flex-1">
            <p className="text-red-700 text-sm font-medium">{localError || error}</p>
          </div>
          <button
            onClick={() => { setLocalError(null); clearError() }}
            className="text-red-400 hover:text-red-600"
          >
            <X size={18} />
          </button>
        </div>
      )}

      <div className="flex gap-2 mb-5 flex-wrap">
        {ROLE_TEMPLATES.map((t) => (
          <button
            key={t.type}
            onClick={() => {
              setForm((f) => ({ ...f, type: t.type, name: t.name, color: t.color }))
              setShowForm(true)
            }}
            className="flex items-center gap-2.5 px-4 py-2.5 bg-white hover:bg-orange-50 border border-[var(--color-border-subtle)] rounded-xl text-sm font-medium transition-all hover:shadow-sm"
          >
            <span className="w-3 h-3 rounded-full" style={{ backgroundColor: t.color }} />
            {t.name}
          </button>
        ))}
      </div>

      {showForm && (
        <div className="mb-5 p-5 bg-white rounded-2xl border border-[var(--color-border-subtle)] shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Sparkles size={20} className="text-orange-500" />
              <h3 className="text-base font-semibold text-[var(--color-text-primary)]">{editing ? '编辑角色' : '新建角色'}</h3>
            </div>
            <button 
              onClick={() => { setShowForm(false); setEditing(null); setLocalError(null) }}
              className="p-2 rounded-lg hover:bg-[var(--color-bg-tertiary)] transition-colors"
            >
              <X size={20} className="text-[var(--color-text-secondary)]" />
            </button>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-2">角色名称</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="输入角色名称"
                  className="w-full px-4 py-2.5 bg-white border border-[var(--color-border)] rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-100 focus:border-orange-500 transition-all"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-2">角色颜色</label>
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    value={form.color}
                    onChange={(e) => setForm((f) => ({ ...f, color: e.target.value }))}
                    className="w-10 h-10 rounded-lg cursor-pointer border border-[var(--color-border)]"
                  />
                  <span className="text-sm font-mono text-[var(--color-text-secondary)]">{form.color}</span>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-2">智能体类型</label>
              <div className="relative">
                <button
                  onClick={() => setShowAgentDropdown(!showAgentDropdown)}
                  className="w-full px-4 py-2.5 bg-white border border-[var(--color-border)] rounded-xl text-sm flex items-center justify-between hover:border-orange-300 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <span 
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-sm font-medium"
                      style={{ backgroundColor: currentAgent?.color }}
                    >
                      {currentAgent?.icon}
                    </span>
                    <span className="font-medium">{currentAgent?.name}</span>
                    <span className="text-xs text-[var(--color-text-secondary)]">{currentAgent?.description}</span>
                  </div>
                  <ChevronDown size={18} className={`text-[var(--color-text-secondary)] transition-transform ${showAgentDropdown ? 'rotate-180' : ''}`} />
                </button>
                {showAgentDropdown && (
                  <div className="absolute z-10 w-full mt-2 bg-white border border-[var(--color-border)] rounded-xl shadow-lg overflow-hidden">
                    {AGENT_TYPES.map((agent) => (
                      <button
                        key={agent.id}
                        onClick={() => handleAgentChange(agent.id)}
                        className={`w-full px-4 py-3 flex items-center gap-3 hover:bg-orange-50 transition-colors ${selectedAgent === agent.id ? 'bg-orange-50' : ''}`}
                      >
                        <span 
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-sm font-medium"
                          style={{ backgroundColor: agent.color }}
                        >
                          {agent.icon}
                        </span>
                        <div className="text-left">
                          <p className="text-sm font-medium">{agent.name}</p>
                          <p className="text-xs text-[var(--color-text-secondary)]">{agent.description}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-2">模型选择</label>
              <select
                value={form.model}
                onChange={(e) => setForm((f) => ({ ...f, model: e.target.value }))}
                className="w-full px-4 py-2.5 bg-white border border-[var(--color-border)] rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-100 focus:border-orange-500 transition-all"
              >
                {(MODELS_BY_AGENT[selectedAgent] || []).map((m) => (
                  <option key={m.value} value={m.value}>{m.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-2">System Prompt</label>
              <textarea
                value={form.systemPrompt}
                onChange={(e) => setForm((f) => ({ ...f, systemPrompt: e.target.value }))}
                placeholder="描述这个角色的行为和功能..."
                rows={4}
                className="w-full px-4 py-2.5 bg-white border border-[var(--color-border)] rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-100 focus:border-orange-500 transition-all resize-none font-mono"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-2">最大 Token 数</label>
                <input
                  type="number"
                  value={form.contextConfig?.maxTokens ?? 4096}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      contextConfig: { ...f.contextConfig!, maxTokens: Number(e.target.value) },
                    }))
                  }
                  className="w-full px-4 py-2.5 bg-white border border-[var(--color-border)] rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-100 focus:border-orange-500 transition-all"
                />
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-3 text-sm text-[var(--color-text-primary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.contextConfig?.summarization ?? true}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        contextConfig: { ...f.contextConfig!, summarization: e.target.checked },
                      }))
                    }
                    className="w-4 h-4 rounded accent-orange-500"
                  />
                  自动压缩上下文
                </label>
              </div>
            </div>

            <div>
              <ToolConfigPanel
                tools={form.tools ?? []}
                onChange={(tools) => setForm((f) => ({ ...f, tools }))}
              />
            </div>

            <div className="flex gap-3 pt-2">
              <button
                onClick={handleCreate}
                disabled={localLoading}
                className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-orange-500 to-red-500 hover:from-orange-600 hover:to-red-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium rounded-xl text-sm transition-all shadow-sm hover:shadow-md"
              >
                {localLoading ? <Loader2 size={16} className="animate-spin" /> : null}
                {editing ? '保存修改' : '创建角色'}
              </button>
              <button
                onClick={() => { setShowForm(false); setEditing(null); setLocalError(null) }}
                disabled={localLoading}
                className="px-5 py-2.5 bg-[var(--color-bg-tertiary)] hover:bg-[var(--color-border)] disabled:opacity-50 text-[var(--color-text-primary)] rounded-xl text-sm font-medium transition-all"
              >
                取消
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="space-y-3">
        {roles.map((role) => (
          <div
            key={role.id}
            className="p-5 bg-white rounded-2xl border-l-[4px] border border-[var(--color-border-subtle)] shadow-sm hover:shadow-md hover:border-orange-200 transition-all"
            style={{ borderLeftColor: role.color }}
          >
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <h3 className="text-base font-semibold text-[var(--color-text-primary)]">{role.name}</h3>
                  <span className="px-2 py-0.5 text-xs bg-[var(--color-bg-tertiary)] rounded-full text-[var(--color-text-secondary)]">{role.type}</span>
                </div>
                <p className="text-sm text-[var(--color-text-secondary)] font-mono">{role.model}</p>
              </div>
              <div className="flex items-center gap-1 ml-4">
                <button
                  onClick={() => {
                    setForm(role)
                    setEditing(role.id)
                    const agentType = role.model.startsWith('claude') ? 'claude' :
                                      role.model.startsWith('wukong') ? 'wukong' :
                                      role.model.startsWith('code') ? 'codex' :
                                      role.model.startsWith('solo') ? 'solo' : 'custom'
                    setSelectedAgent(agentType)
                    setShowForm(true)
                  }}
                  className="p-2 rounded-lg text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-tertiary)] transition-all"
                >
                  <Edit2 size={18} />
                </button>
                <button
                  onClick={() => handleDelete(role.id)}
                  className="p-2 rounded-lg text-[var(--color-text-secondary)] hover:text-red-500 hover:bg-red-50 transition-all"
                >
                  <Trash2 size={18} />
                </button>
              </div>
            </div>

            {role.systemPrompt && (
              <p className="text-sm text-[var(--color-text-secondary)] mt-3 line-clamp-3 leading-relaxed font-mono">
                {role.systemPrompt}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-4 mt-4 pt-3 border-t border-[var(--color-border-subtle)]">
              <div className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                <span className="inline-block w-2 h-2 rounded-full bg-blue-400"></span>
                Token: {role.contextConfig.maxTokens}
              </div>
              <div className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                <span className="inline-block w-2 h-2 rounded-full bg-green-400"></span>
                压缩: {role.contextConfig.summarization ? '开启' : '关闭'}
              </div>
              <div className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                <span className="inline-block w-2 h-2 rounded-full bg-purple-400"></span>
                工具: {role.tools.length}
              </div>
            </div>
          </div>
        ))}

        {roles.length === 0 && !showForm && (
          <div className="text-center py-20">
            <div className="w-20 h-20 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-orange-100 to-red-100 border border-orange-100 flex items-center justify-center shadow-sm">
              <Users size={36} className="text-orange-400" />
            </div>
            <p className="text-lg font-medium text-[var(--color-text-primary)] mb-2">还没有角色</p>
            <p className="text-sm text-[var(--color-text-secondary)]">点击上方快捷模板或"添加角色"开始</p>
          </div>
        )}
      </div>
    </div>
  )
}