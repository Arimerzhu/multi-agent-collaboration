import { Outlet, useParams, useLocation } from 'react-router-dom'
import { useStore } from '@/store'
import { useEffect, useState } from 'react'
import { Sidebar } from './Sidebar'
import { TopNavbar } from './TopNavbar'
import { ProjectWorkspace } from '../workspace/ProjectWorkspace'

export function Layout() {
  const { projectId } = useParams<{ projectId: string }>()
  const location = useLocation()
  const { loadProject, currentProject, activePanel, setActivePanel, connectionStatus } = useStore()
  const [reconnectCount, setReconnectCount] = useState(0)

  useEffect(() => {
    if (projectId) {
      loadProject(projectId)
    }
  }, [projectId, loadProject])

  // Poll for reconnect count from window
  useEffect(() => {
    const interval = setInterval(() => {
      if (typeof window !== 'undefined' && (window as any).__wsReconnectCount !== undefined) {
        setReconnectCount((window as any).__wsReconnectCount)
      }
    }, 500)
    return () => clearInterval(interval)
  }, [])

  const handleReconnect = () => {
    if (typeof window !== 'undefined' && (window as any).__wsReconnect) {
      (window as any).__wsReconnect()
    }
  }

  const isProjectRoute = location.pathname.startsWith('/project/') && projectId

  if (isProjectRoute) {
    // Project workspace: TopNavbar + dual-panel layout
    return (
      <div className="h-screen flex flex-col overflow-hidden bg-[var(--color-bg-secondary)]">
        <TopNavbar
          projectName={currentProject?.name}
          projectGoal={currentProject?.goal}
          connectionStatus={connectionStatus}
          reconnectCount={reconnectCount}
          onReconnect={handleReconnect}
        />
        <ProjectWorkspace projectId={projectId} />
      </div>
    )
  }

  // Dashboard: Sidebar + content
  return (
    <div className="h-screen flex overflow-hidden bg-[var(--color-bg-secondary)]">
      <Sidebar
        projectId={projectId}
        activePanel={activePanel}
        onPanelChange={(panel) => {
          setActivePanel(panel as any)
        }}
      />
      <main className="flex-1 overflow-auto">
        <Outlet />
      </main>
    </div>
  )
}
