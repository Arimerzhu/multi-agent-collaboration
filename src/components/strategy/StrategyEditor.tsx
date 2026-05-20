import { useCallback, useState } from 'react'
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  addEdge,
  useNodesState,
  useEdgesState,
  type Connection,
  type NodeTypes,
} from 'reactflow'
import 'reactflow/dist/style.css'
import { useStore } from '@/store'
import { Plus, Save, Trash2, FileText } from 'lucide-react'
import type { Strategy } from '@/types'

interface StrategyEditorProps {
  projectId: string
}

function StartNode({ data }: { data: { label: string } }) {
  return (
    <div className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-sm font-medium shadow-lg">
      {data.label}
    </div>
  )
}

function EndNode({ data }: { data: { label: string } }) {
  return (
    <div className="px-4 py-2 bg-red-600 text-white rounded-xl text-sm font-medium shadow-lg">
      {data.label}
    </div>
  )
}

function RoleNode({ data }: { data: { label: string; roleId?: string } }) {
  return (
    <div className="px-4 py-3 bg-[var(--color-bg-tertiary)] border-2 border-[var(--color-accent)] rounded-xl text-sm shadow-lg min-w-[120px] text-center">
      <div className="font-medium">{data.label}</div>
      {data.roleId && (
        <div className="text-xs text-[var(--color-text-secondary)] mt-1 font-mono">{data.roleId}</div>
      )}
    </div>
  )
}

function DecisionNode({ data }: { data: { label: string; condition?: string } }) {
  return (
    <div className="px-4 py-3 bg-amber-100 border-2 border-amber-400/60 text-amber-800 text-sm shadow-lg rounded-xl min-w-[100px] text-center">
      <div className="font-medium">{data.label}</div>
      {data.condition && (
        <div className="text-xs opacity-70 mt-1">{data.condition}</div>
      )}
    </div>
  )
}

const nodeTypes: NodeTypes = {
  start: StartNode,
  end: EndNode,
  role: RoleNode,
  decision: DecisionNode,
}

export function StrategyEditor({ projectId }: StrategyEditorProps) {
  const { strategies, createStrategy, updateStrategy, deleteStrategy, roles } = useStore()
  const [selectedStrategy, setSelectedStrategy] = useState<Strategy | null>(null)
  const [nodes, setNodes, onNodesChange] = useNodesState([])
  const [edges, setEdges, onEdgesChange] = useEdgesState([])

  const onConnect = useCallback(
    (params: Connection) => setEdges((eds) => addEdge({ ...params, animated: true }, eds)),
    [setEdges],
  )

  const loadStrategy = (strategy: Strategy) => {
    setSelectedStrategy(strategy)
    setNodes(strategy.nodes.map((n) => ({ ...n, type: n.type })))
    setEdges(strategy.edges)
  }

  const handleSave = async () => {
    if (!selectedStrategy) return
    const data = {
      ...selectedStrategy,
      nodes: nodes.map((n) => ({
        id: n.id,
        type: n.type as Strategy['nodes'][0]['type'],
        position: n.position,
        data: n.data,
      })),
      edges: edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        label: typeof e.label === 'string' ? e.label : undefined,
        animated: e.animated,
      })),
    }
    await updateStrategy(projectId, selectedStrategy.id, data)
  }

  const handleCreate = async () => {
    await createStrategy(projectId, {
      name: '新策略',
      description: '',
      nodes: [
        { id: 'start', type: 'start', position: { x: 250, y: 0 }, data: { label: '开始' } },
        { id: 'end', type: 'end', position: { x: 250, y: 400 }, data: { label: '结束' } },
      ],
      edges: [],
      isPreset: false,
    })
  }

  const addNode = (type: 'role' | 'decision') => {
    const id = `node-${Date.now()}`
    const newNode = {
      id,
      type,
      position: { x: 250, y: 200 },
      data: {
        label: type === 'role' ? '角色节点' : '判断节点',
        roleId: type === 'role' ? roles[0]?.id : undefined,
      },
    }
    setNodes((nds) => [...nds, newNode])
  }

  return (
    <div className="h-full flex">
      {/* Strategy list */}
      <div className="w-56 bg-[var(--color-bg-secondary)] border-r border-[var(--color-border)] p-3 overflow-auto flex-shrink-0">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-xs">策略列表</h3>
          <button
            onClick={handleCreate}
            className="p-1.5 text-[var(--color-text-secondary)] hover:text-[var(--color-accent)] transition-colors"
          >
            <Plus size={18} />
          </button>
        </div>

        <div className="space-y-1.5">
          {strategies.map((s) => (
            <div
              key={s.id}
              onClick={() => loadStrategy(s)}
              className={`p-2.5 rounded-lg cursor-pointer transition-colors ${
                selectedStrategy?.id === s.id
                  ? 'bg-[var(--color-accent)]/15 border border-[var(--color-accent)]/40'
                  : 'bg-[var(--color-bg-tertiary)] hover:bg-[var(--color-border)] border border-transparent'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">{s.name}</span>
                {!s.isPreset && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      deleteStrategy(projectId, s.id)
                    }}
                    className="p-0.5 text-[var(--color-text-secondary)] hover:text-red-400"
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
              {s.description && (
                <p className="text-xs text-[var(--color-text-secondary)] mt-1 line-clamp-1">
                  {s.description}
                </p>
              )}
              {s.isPreset && (
                <span className="inline-block mt-1.5 px-1.5 py-0.5 text-[10px] bg-[var(--color-accent)]/10 text-[var(--color-accent)] rounded-md">
                  预设
                </span>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Editor area */}
      <div className="flex-1 flex flex-col">
        {selectedStrategy ? (
          <>
            <div className="px-4 py-1.5 bg-[var(--color-bg-secondary)] border-b border-[var(--color-border)] flex items-center gap-2">
              <input
                type="text"
                value={selectedStrategy.name}
                onChange={(e) =>
                  setSelectedStrategy((s) => (s ? { ...s, name: e.target.value } : null))
                }
                className="px-2 py-1 bg-transparent border-b border-transparent focus:border-[var(--color-accent)] outline-none text-sm font-medium"
              />
              <div className="flex-1" />
              <button
                onClick={() => addNode('role')}
                className="px-2.5 py-1 text-xs bg-[var(--color-bg-tertiary)] hover:bg-[var(--color-border)] rounded-lg transition-colors"
              >
                + 角色节点
              </button>
              <button
                onClick={() => addNode('decision')}
                className="px-2.5 py-1 text-xs bg-[var(--color-bg-tertiary)] hover:bg-[var(--color-border)] rounded-lg transition-colors"
              >
                + 判断节点
              </button>
              <button
                onClick={handleSave}
                className="flex items-center gap-1 px-3 py-1.5 text-xs bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-[var(--color-bg-primary)] font-medium rounded-lg transition-colors"
              >
                <Save size={14} />
                保存
              </button>
            </div>

            <div className="flex-1">
              <ReactFlow
                nodes={nodes}
                edges={edges}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                nodeTypes={nodeTypes}
                fitView
                className="bg-[var(--color-bg-primary)]"
              >
                <Background color="var(--color-border)" gap={20} />
                <Controls />
                <MiniMap
                  nodeColor="var(--color-bg-tertiary)"
                  maskColor="rgba(0,0,0,0.5)"
                />
              </ReactFlow>
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-[var(--color-text-secondary)]">
            <div className="text-center">
              <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-[var(--color-bg-secondary)] border border-[var(--color-border)] flex items-center justify-center">
                <FileText size={24} className="text-[var(--color-text-secondary)]" />
              </div>
              <p className="font-medium text-[var(--color-text-primary)]">选择或创建一个策略</p>
              <p className="text-sm mt-1">从左侧列表选择，或创建新策略开始编辑</p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
