import { readFile, writeFile, mkdir, readdir, stat, unlink } from 'fs/promises'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { existsSync } from 'fs'
import type { Project, Role, Strategy, ExecutionRun, ChatMessage } from '../types.js'

const DATA_DIR = join(dirname(fileURLToPath(import.meta.url)), '../../data')

function projectDir(projectId: string): string {
  return join(DATA_DIR, 'projects', projectId)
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

// ============ Projects ============

export async function listProjects(): Promise<Project[]> {
  const projectsDir = join(DATA_DIR, 'projects')
  if (!existsSync(projectsDir)) return []

  const entries = await readdir(projectsDir)
  const projects: Project[] = []

  for (const id of entries) {
    const project = await readJSON<Project>(join(projectsDir, id, 'project.json'))
    if (project) projects.push(project)
  }

  return projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export async function getProject(id: string): Promise<Project | null> {
  return readJSON<Project>(join(projectDir(id), 'project.json'))
}

export async function saveProject(project: Project): Promise<void> {
  await ensureDir(projectDir(project.id))
  await writeJSON(join(projectDir(project.id), 'project.json'), project)
}

export async function deleteProject(id: string): Promise<void> {
  const dir = projectDir(id)
  if (existsSync(dir)) {
    const entries = await readdir(dir)
    for (const entry of entries) {
      await unlink(join(dir, entry))
    }
    const { rmdir } = await import('fs/promises')
    await rmdir(dir)
  }
}

// ============ Roles ============

export async function listRoles(projectId: string): Promise<Role[]> {
  const roles = await readJSON<Role[]>(join(projectDir(projectId), 'roles.json'))
  return roles ?? []
}

export async function saveRoles(projectId: string, roles: Role[]): Promise<void> {
  await writeJSON(join(projectDir(projectId), 'roles.json'), roles)
}

// ============ Strategies ============

export async function listStrategies(projectId: string): Promise<Strategy[]> {
  const strategies = await readJSON<Strategy[]>(join(projectDir(projectId), 'strategies.json'))
  return strategies ?? []
}

export async function saveStrategies(projectId: string, strategies: Strategy[]): Promise<void> {
  await writeJSON(join(projectDir(projectId), 'strategies.json'), strategies)
}

// ============ Executions ============

export async function listExecutions(projectId: string): Promise<ExecutionRun[]> {
  const execDir = join(projectDir(projectId), 'executions')
  if (!existsSync(execDir)) return []

  const entries = await readdir(execDir)
  const runs: ExecutionRun[] = []

  for (const id of entries) {
    const run = await readJSON<ExecutionRun>(join(execDir, id, 'run.json'))
    if (run) runs.push(run)
  }

  return runs
}

export async function getExecution(projectId: string, runId: string): Promise<ExecutionRun | null> {
  return readJSON<ExecutionRun>(join(projectDir(projectId), 'executions', runId, 'run.json'))
}

export async function saveExecution(projectId: string, run: ExecutionRun): Promise<void> {
  const dir = join(projectDir(projectId), 'executions', run.id)
  await ensureDir(dir)
  await writeJSON(join(dir, 'run.json'), run)
}

// ============ Chat ============

export async function listChatMessages(projectId: string): Promise<ChatMessage[]> {
  const messages = await readJSON<ChatMessage[]>(join(projectDir(projectId), 'chat.json'))
  return messages ?? []
}

export async function saveChatMessages(projectId: string, messages: ChatMessage[]): Promise<void> {
  await writeJSON(join(projectDir(projectId), 'chat.json'), messages)
}

// ============ Shared Files ============

export async function listSharedFiles(projectId: string): Promise<string[]> {
  const agentsDir = join(projectDir(projectId), '.agents')
  if (!existsSync(agentsDir)) return []

  const entries = await readdir(agentsDir)
  return entries
}

export async function readSharedFile(projectId: string, filename: string): Promise<string> {
  const filePath = join(projectDir(projectId), '.agents', filename)
  return readFile(filePath, 'utf-8')
}

export async function writeSharedFile(projectId: string, filename: string, content: string): Promise<void> {
  const agentsDir = join(projectDir(projectId), '.agents')
  await ensureDir(agentsDir)
  await writeFile(join(agentsDir, filename), content, 'utf-8')
}
