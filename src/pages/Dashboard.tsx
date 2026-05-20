import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '@/store'
import { Plus, Trash2, FolderOpen, ArrowRight, Sparkles } from 'lucide-react'

export function Dashboard() {
  const { projects, loadProjects, createProject, deleteProject } = useStore()
  const navigate = useNavigate()
  const [showCreate, setShowCreate] = useState(false)
  const [name, setName] = useState('')
  const [goal, setGoal] = useState('')

  useEffect(() => {
    loadProjects()
  }, [loadProjects])

  const handleCreate = async () => {
    if (!name.trim()) return
    const project = await createProject(name.trim(), goal.trim())
    setName('')
    setGoal('')
    setShowCreate(false)
    navigate(`/project/${project.id}`)
  }

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation()
    if (confirm('确定删除此项目？')) {
      await deleteProject(id)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-orange-50 via-white to-amber-50">
      <div className="max-w-6xl mx-auto px-6 py-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">项目</h1>
            <p className="text-sm text-[var(--color-text-secondary)] mt-1.5">
              管理多智能体协作项目
            </p>
          </div>
          {!showCreate && (
            <button
              onClick={() => setShowCreate(true)}
              className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-orange-500 to-red-500 hover:from-orange-600 hover:to-red-600 text-white font-medium rounded-xl text-sm transition-all duration-200 shadow-sm hover:shadow-md hover:-translate-y-0.5"
            >
              <Plus size={18} />
              新建项目
            </button>
          )}
        </div>

        {showCreate && (
          <div className="mb-8 p-6 bg-white rounded-2xl border border-[var(--color-border-subtle)] shadow-sm">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-100 to-red-100 flex items-center justify-center">
                <Sparkles size={20} className="text-orange-500" />
              </div>
              <h2 className="text-lg font-semibold">新建项目</h2>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1.5">
                  项目名称
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="给项目起个名字..."
                  className="w-full px-4 py-3 bg-white border border-[var(--color-border)] rounded-xl text-sm focus:border-orange-500 focus:ring-2 focus:ring-orange-100 transition-all"
                  autoFocus
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1.5">
                  项目目标
                </label>
                <textarea
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  placeholder="描述这个项目要完成什么..."
                  rows={2}
                  className="w-full px-4 py-3 bg-white border border-[var(--color-border)] rounded-xl text-sm focus:border-orange-500 focus:ring-2 focus:ring-orange-100 transition-all resize-none"
                />
              </div>
              <div className="flex gap-3 pt-1">
                <button
                  onClick={handleCreate}
                  className="px-6 py-2.5 bg-gradient-to-r from-orange-500 to-red-500 hover:from-orange-600 hover:to-red-600 text-white font-medium rounded-xl text-sm transition-all duration-200 shadow-sm hover:shadow-md"
                >
                  创建
                </button>
                <button
                  onClick={() => setShowCreate(false)}
                  className="px-6 py-2.5 bg-[var(--color-bg-tertiary)] hover:bg-[var(--color-border)] text-[var(--color-text-primary)] rounded-xl text-sm font-medium transition-all"
                >
                  取消
                </button>
              </div>
            </div>
          </div>
        )}

        {projects.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {projects.map((project) => (
              <div
                key={project.id}
                onClick={() => navigate(`/project/${project.id}`)}
                className="group p-5 bg-white rounded-2xl border border-[var(--color-border-subtle)] shadow-sm hover:shadow-md hover:border-orange-200 hover:-translate-y-0.5 active:scale-[0.99] cursor-pointer transition-all duration-200"
              >
                <div className="flex items-start justify-between mb-3">
                  <h3 className="font-semibold text-base group-hover:text-orange-500 transition-colors">
                    {project.name}
                  </h3>
                  <button
                    onClick={(e) => handleDelete(e, project.id)}
                    className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-[var(--color-text-secondary)] hover:text-red-500 hover:bg-red-50 transition-all"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>

                {project.goal && (
                  <p className="text-sm text-[var(--color-text-secondary)] line-clamp-2 mb-4 leading-relaxed">
                    {project.goal}
                  </p>
                )}

                <div className="flex items-center justify-between pt-3 border-t border-[var(--color-border-subtle)]">
                  <span
                    className={`px-3 py-1 text-xs rounded-full font-medium ${
                      project.status === 'running'
                        ? 'bg-green-50 text-green-600'
                        : project.status === 'completed'
                        ? 'bg-blue-50 text-blue-600'
                        : 'bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)]'
                    }`}
                  >
                    {project.status === 'idle'
                      ? '空闲'
                      : project.status === 'running'
                      ? '运行中'
                      : project.status === 'completed'
                      ? '已完成'
                      : '已暂停'}
                  </span>
                  <ArrowRight
                    size={16}
                    className="text-[var(--color-text-tertiary)] group-hover:text-orange-500 group-hover:translate-x-1 transition-all"
                  />
                </div>
              </div>
            ))}
          </div>
        ) : (
          !showCreate && (
            <div className="text-center py-20">
              <div className="w-24 h-24 mx-auto mb-6 rounded-2xl bg-gradient-to-br from-orange-100 to-red-100 border border-orange-100 flex items-center justify-center shadow-sm">
                <FolderOpen size={40} className="text-orange-400" />
              </div>
              <p className="text-xl font-medium text-[var(--color-text-primary)] mb-2">还没有项目</p>
              <p className="text-sm text-[var(--color-text-secondary)]">
                点击"新建项目"开始
              </p>
            </div>
          )
        )}
      </div>
    </div>
  )
}