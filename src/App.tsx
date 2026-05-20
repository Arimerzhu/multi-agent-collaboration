import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { Layout } from '@/components/layout/Layout'
import { Dashboard } from '@/pages/Dashboard'
import { ProjectView } from '@/pages/ProjectView'
import { MindMapDemo } from '@/pages/MindMapDemo'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/project/:projectId" element={<ProjectView />} />
        </Route>
        <Route path="/mindmap" element={<MindMapDemo />} />
      </Routes>
    </BrowserRouter>
  )
}
