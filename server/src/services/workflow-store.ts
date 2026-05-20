import { readFile, writeFile, mkdir } from 'fs/promises'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { existsSync } from 'fs'
import type { Workflow } from './workflow-engine.js'

const DATA_DIR = join(dirname(fileURLToPath(import.meta.url)), '../../data')

function workflowDir(projectId: string): string {
  return join(DATA_DIR, 'projects', projectId, 'workflows')
}

async function ensureDir(dir: string): Promise<void> {
  if (!existsSync(dir)) {
    await mkdir(dir, { recursive: true })
  }
}

async function readJSON<T>(path: string): Promise<T | null> {
  try {
    const data = await readFile(path, 'utf-8')
    return JSON.parse(data) as T
  } catch {
    return null
  }
}

async function writeJSON<T>(path: string, data: T): Promise<void> {
  await ensureDir(join(path, '..'))
  await writeFile(path, JSON.stringify(data, null, 2), 'utf-8')
}

// ── Workflow CRUD ──

export async function listWorkflows(projectId: string): Promise<Workflow[]> {
  const dir = workflowDir(projectId)
  if (!existsSync(dir)) return []

  const { readdir } = await import('fs/promises')
  const entries = await readdir(dir)
  const workflows: Workflow[] = []

  for (const id of entries) {
    if (!id.endsWith('.json')) continue
    const wf = await readJSON<Workflow>(join(dir, id))
    if (wf) workflows.push(wf)
  }

  return workflows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export async function getWorkflow(projectId: string, workflowId: string): Promise<Workflow | null> {
  return readJSON<Workflow>(join(workflowDir(projectId), `${workflowId}.json`))
}

export async function saveWorkflow(projectId: string, workflow: Workflow): Promise<void> {
  await writeJSON(join(workflowDir(projectId), `${workflow.id}.json`), workflow)
}

export async function deleteWorkflow(projectId: string, workflowId: string): Promise<boolean> {
  const path = join(workflowDir(projectId), `${workflowId}.json`)
  if (!existsSync(path)) return false
  const { unlink } = await import('fs/promises')
  await unlink(path)
  return true
}

// ── Convert Strategy → Workflow and save ──

export async function createWorkflowFromStrategy(
  projectId: string,
  strategyId: string,
  strategy: { id: string; name: string; description: string; nodes: unknown[]; edges: unknown[] },
): Promise<Workflow> {
  const now = new Date().toISOString()
  const workflow: Workflow = {
    id: `wf-${strategyId}`,
    projectId,
    name: strategy.name,
    description: strategy.description,
    nodes: strategy.nodes as Workflow['nodes'],
    edges: strategy.edges as Workflow['edges'],
    createdAt: now,
    updatedAt: now,
  }

  await saveWorkflow(projectId, workflow)
  return workflow
}
