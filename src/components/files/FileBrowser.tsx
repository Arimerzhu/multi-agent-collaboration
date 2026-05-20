import { useStore } from '@/store'
import { useEffect, useState } from 'react'
import { useApi } from '@/hooks/useApi'
import { FileText, RefreshCw } from 'lucide-react'

interface FileBrowserProps {
  projectId: string
}

export function FileBrowser({ projectId }: FileBrowserProps) {
  const { sharedFiles, loadFiles } = useStore()
  const api = useApi()
  const [selectedFile, setSelectedFile] = useState<string | null>(null)
  const [content, setContent] = useState<string>('')
  const [isEditing, setIsEditing] = useState(false)

  useEffect(() => {
    loadFiles(projectId)
  }, [projectId, loadFiles])

  const handleSelectFile = async (filename: string) => {
    setSelectedFile(filename)
    setIsEditing(false)
    try {
      const result = await api.getFile(projectId, filename)
      setContent(result.content)
    } catch {
      setContent('// 读取失败')
    }
  }

  const handleSave = async () => {
    if (!selectedFile) return
    try {
      await api.putFile(projectId, selectedFile, content)
      setIsEditing(false)
    } catch {
      alert('保存失败')
    }
  }

  const getFileIcon = (name: string) => {
    if (name.endsWith('.json')) return '{ }'
    if (name.endsWith('.jsonl')) return '[ ]'
    return '📄'
  }

  return (
    <div className="h-full flex">
      {/* File list */}
      <div className="w-56 bg-[var(--color-bg-secondary)] border-r border-[var(--color-border)] p-3 overflow-auto flex-shrink-0">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-xs">.agents/ 目录</h3>
          <button
            onClick={() => loadFiles(projectId)}
            className="p-1.5 text-[var(--color-text-secondary)] hover:text-[var(--color-accent)] transition-colors"
          >
            <RefreshCw size={16} />
          </button>
        </div>

        <div className="space-y-0.5">
          {sharedFiles.map((filename) => (
            <button
              key={filename}
              onClick={() => handleSelectFile(filename)}
              className={`w-full text-left px-3 py-2 rounded-xl text-sm transition-colors flex items-center gap-2 ${
                selectedFile === filename
                  ? 'bg-[var(--color-accent)]/15 text-[var(--color-accent)]'
                  : 'hover:bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)]'
              }`}
            >
              <span className="text-xs font-mono opacity-60">{getFileIcon(filename)}</span>
              {filename}
            </button>
          ))}

          {sharedFiles.length === 0 && (
            <p className="text-xs text-[var(--color-text-secondary)] py-4 text-center">
              暂无文件
            </p>
          )}
        </div>
      </div>

      {/* File content */}
      <div className="flex-1 flex flex-col">
        {selectedFile ? (
          <>
            <div className="px-4 h-10 bg-[var(--color-bg-secondary)] border-b border-[var(--color-border)] flex items-center justify-between flex-shrink-0">
              <span className="text-sm font-mono">{selectedFile}</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsEditing(!isEditing)}
                  className="px-2.5 py-1 text-xs bg-[var(--color-bg-tertiary)] hover:bg-[var(--color-border)] rounded-lg transition-colors"
                >
                  {isEditing ? '取消' : '编辑'}
                </button>
                {isEditing && (
                  <button
                    onClick={handleSave}
                    className="px-2.5 py-1 text-xs bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-[var(--color-bg-primary)] font-medium rounded-lg transition-colors"
                  >
                    保存
                  </button>
                )}
              </div>
            </div>
            <div className="flex-1 p-4">
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                readOnly={!isEditing}
                className={`w-full h-full p-4 bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] rounded-2xl font-mono text-sm resize-none ${
                  isEditing ? 'focus:border-[var(--color-accent)]' : ''
                }`}
              />
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-[var(--color-text-secondary)]">
            <div className="text-center">
              <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-[var(--color-bg-secondary)] border border-[var(--color-border)] flex items-center justify-center">
                <FileText size={24} className="text-[var(--color-text-secondary)]" />
              </div>
              <p className="font-medium text-[var(--color-text-primary)]">选择文件查看内容</p>
              <p className="text-sm mt-1">从左侧列表选择一个文件</p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
