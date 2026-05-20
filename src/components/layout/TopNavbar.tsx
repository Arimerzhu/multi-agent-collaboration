import { Link } from 'react-router-dom'
import { Sparkles, WifiOff, ChevronLeft, RefreshCw, AlertCircle } from 'lucide-react'

interface TopNavbarProps {
  projectName?: string
  projectGoal?: string
  connectionStatus?: 'connected' | 'disconnected' | 'connecting' | 'error'
  reconnectCount?: number
  onReconnect?: () => void
}

export function TopNavbar({ projectName, projectGoal, connectionStatus = 'disconnected', reconnectCount = 0, onReconnect }: TopNavbarProps) {
  return (
    <header className="flex items-center h-14 px-5 bg-[var(--color-bg-elevated)] border-b border-[var(--color-border-subtle)] shadow-sm flex-shrink-0 gap-4">
      {/* Back to dashboard */}
      <Link
        to="/"
        className="flex items-center gap-2 text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors"
      >
        <ChevronLeft size={18} />
      </Link>

      {/* Logo */}
      <div className="flex items-center gap-2.5">
        <div className="flex items-center justify-center w-8 h-8 rounded-xl bg-gradient-to-br from-[var(--color-accent)] to-blue-400 text-white shadow-md">
          <Sparkles size={16} />
        </div>
        <span className="text-sm font-bold text-[var(--color-text-primary)] tracking-tight">
          AI Cluster Studio
        </span>
      </div>

      {/* Divider */}
      <div className="h-6 w-px bg-[var(--color-border)] mx-1" />

      {/* Project info */}
      {projectName && (
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-sm font-semibold text-[var(--color-text-primary)] truncate">
            {projectName}
          </span>
          {projectGoal && (
            <>
              <span className="text-[var(--color-text-tertiary)]">-</span>
              <span className="text-xs text-[var(--color-text-secondary)] truncate max-w-[300px]">
                {projectGoal}
              </span>
            </>
          )}
        </div>
      )}

      {/* Spacer */}
      <div className="flex-1" />

      {/* Connection status */}
      <div className="flex items-center gap-2">
        {connectionStatus === 'connected' ? (
          <>
            <span className="w-2 h-2 rounded-full bg-[var(--color-success)] animate-pulse" />
            <span className="text-xs text-[var(--color-success)] font-medium">已连接</span>
          </>
        ) : connectionStatus === 'connecting' ? (
          <>
            <RefreshCw size={14} className="text-[var(--color-warning)] animate-spin" />
            <span className="text-xs text-[var(--color-warning)] font-medium">
              连接中{reconnectCount > 0 ? ` (第${reconnectCount}次重试)` : ''}
            </span>
          </>
        ) : connectionStatus === 'error' ? (
          <>
            <AlertCircle size={14} className="text-[var(--color-danger)]" />
            <span className="text-xs text-[var(--color-danger)] font-medium">连接失败</span>
            {onReconnect && (
              <button
                onClick={onReconnect}
                className="ml-2 px-2 py-1 text-xs bg-[var(--color-danger)] text-white rounded hover:opacity-80 transition-opacity"
              >
                重试
              </button>
            )}
          </>
        ) : (
          <>
            <WifiOff size={14} className="text-[var(--color-danger)]" />
            <span className="text-xs text-[var(--color-danger)] font-medium">已断开</span>
          </>
        )}
      </div>
    </header>
  )
}
