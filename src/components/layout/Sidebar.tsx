import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  LayoutDashboard,
  Users,
  GitBranch,
  Play,
  FileText,
  MessageSquare,
  Terminal,
  PanelLeftClose,
  PanelLeftOpen,
  Sparkles,
  Network,
  Brain,
  ChevronRight,
} from 'lucide-react'

interface SidebarProps {
  projectId?: string
  activePanel?: string
  onPanelChange?: (panel: string) => void
}

const navItems = [
  { id: 'dashboard', label: '项目', icon: LayoutDashboard, path: '/' },
]

const projectPanels = [
  { id: 'roles', label: '角色', icon: Users },
  { id: 'strategy', label: '策略', icon: GitBranch },
  { id: 'orchestration', label: '编排', icon: Play },
  { id: 'files', label: '文件', icon: FileText },
  { id: 'logs', label: '日志', icon: Terminal },
  { id: 'chat', label: '对话', icon: MessageSquare },
  { id: 'agents', label: '集群', icon: Network },
  { id: 'memory', label: '记忆', icon: Brain },
]

export function Sidebar({ projectId, activePanel, onPanelChange }: SidebarProps) {
  const location = useLocation()
  const [expanded, setExpanded] = useState(true)

  return (
    <aside
      className={`flex flex-col bg-[var(--color-bg-elevated)] border-r border-[var(--color-border-subtle)] transition-all duration-300 ease-in-out ${
        expanded ? 'w-56' : 'w-16'
      }`}
    >
      <div className="flex items-center gap-3 px-4 h-14 border-b border-[var(--color-border-subtle)] flex-shrink-0">
        <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500 to-red-500 text-white flex-shrink-0 shadow-md">
          <Sparkles size={18} />
        </div>
        {expanded && (
          <span className="text-base font-bold text-[var(--color-text-primary)] tracking-tight">
            悟空
          </span>
        )}
      </div>

      <div className="px-3 pt-4 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon
          const isActive = location.pathname === item.path
          return (
            <Link
              key={item.id}
              to={item.path}
              className={`flex items-center gap-3 px-3 h-10 rounded-xl transition-all duration-200 ${
                isActive
                  ? 'bg-orange-50 text-orange-500 shadow-sm'
                  : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] hover:text-[var(--color-text-primary)]'
              }`}
              title={item.label}
            >
              <Icon size={20} className="flex-shrink-0" />
              {expanded && <span className="text-sm font-medium">{item.label}</span>}
              {expanded && isActive && <ChevronRight size={14} className="ml-auto" />}
            </Link>
          )
        })}
      </div>

      {projectId && (
        <div className="px-3 pt-4 mt-2 border-t border-[var(--color-border-subtle)]">
          {expanded && (
            <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--color-text-tertiary)]">
              工作区
            </p>
          )}
          <div className="space-y-1">
            {projectPanels.map((panel) => {
              const Icon = panel.icon
              const isActive = activePanel === panel.id
              return (
                <button
                  key={panel.id}
                  onClick={() => onPanelChange?.(panel.id)}
                  className={`w-full flex items-center gap-3 px-3 h-10 rounded-xl transition-all duration-200 ${
                    isActive
                      ? 'bg-orange-50 text-orange-500 shadow-sm'
                      : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] hover:text-[var(--color-text-primary)]'
                  }`}
                  title={panel.label}
                >
                  <Icon size={20} className="flex-shrink-0" />
                  {expanded && <span className="text-sm font-medium">{panel.label}</span>}
                  {expanded && isActive && <ChevronRight size={14} className="ml-auto" />}
                </button>
              )
            })}
          </div>
        </div>
      )}

      <div className="flex-1" />

      <div className="px-3 pb-4">
        <button
          onClick={() => setExpanded((v) => !v)}
          className="w-full flex items-center gap-3 px-3 h-10 rounded-xl text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] hover:text-[var(--color-text-primary)] transition-all duration-200"
        >
          {expanded ? (
            <PanelLeftClose size={18} className="flex-shrink-0" />
          ) : (
            <PanelLeftOpen size={18} className="flex-shrink-0" />
          )}
          {expanded && <span className="text-sm font-medium">收起</span>}
        </button>
      </div>
    </aside>
  )
}