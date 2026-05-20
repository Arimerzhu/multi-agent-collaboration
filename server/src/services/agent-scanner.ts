import { readdir, readFile, stat } from 'fs/promises'
import { join, extname, basename } from 'path'
import { existsSync } from 'fs'

export type DiscoveredAgentType = 'cli' | 'exe' | 'desktop' | 'unknown'

export interface DiscoveredAgent {
  id: string
  name: string
  type: DiscoveredAgentType
  path: string
  configPath?: string
  description?: string
  capabilities?: string[]
  protocol?: 'stdio' | 'http' | 'file'
  command?: string
  httpEndpoint?: string
  sharedDir?: string
}

// ── Agent Manifest ──
interface AgentManifest {
  name: string
  description?: string
  type: 'cli' | 'exe' | 'desktop'
  command?: string
  executable?: string
  protocol?: 'stdio' | 'http' | 'file'
  httpEndpoint?: string
  sharedDir?: string
  capabilities?: string[]
  args?: string[]
}

// ── Scanner ──

const AGENT_MANIFEST_NAMES = ['agent.json', '.agent.json', 'agent.yaml', '.agent.yaml']
const EXE_EXTENSIONS = ['.exe', '.cmd', '.bat', '.ps1']
const CLI_INDICATORS = ['package.json', 'pyproject.toml', 'Cargo.toml', 'go.mod']

export async function scanDirectory(dirPath: string): Promise<DiscoveredAgent[]> {
  if (!existsSync(dirPath)) return []

  const agents: DiscoveredAgent[] = []
  const entries = await readdir(dirPath, { withFileTypes: true })

  for (const entry of entries) {
    if (!entry.isDirectory()) {
      // Check standalone executables
      const agent = await checkStandaloneFile(join(dirPath, entry.name))
      if (agent) agents.push(agent)
      continue
    }

    const subDir = join(dirPath, entry.name)

    // Check for agent manifest
    const manifestAgent = await checkManifest(subDir, entry.name)
    if (manifestAgent) {
      agents.push(manifestAgent)
      continue
    }

    // Heuristic detection
    const heuristicAgent = await heuristicDetect(subDir, entry.name)
    if (heuristicAgent) agents.push(heuristicAgent)
  }

  return agents
}

export async function scanCommonLocations(): Promise<DiscoveredAgent[]> {
  const agents: DiscoveredAgent[] = []

  // Common agent directories
  const commonDirs = [
    join(process.cwd(), 'agents'),
    join(process.cwd(), '.agents'),
    join(process.env.HOME ?? process.env.USERPROFILE ?? '', '.agents'),
    join(process.env.HOME ?? process.env.USERPROFILE ?? '', 'agents'),
    'C:\\Program Files\\Agents',
    'C:\\Agents',
  ]

  for (const dir of commonDirs) {
    const found = await scanDirectory(dir)
    agents.push(...found)
  }

  // Check PATH for known agent commands
  const pathAgents = await scanPathEnv()
  agents.push(...pathAgents)

  return agents
}

export async function loadAgentConfig(configPath: string): Promise<DiscoveredAgent | null> {
  try {
    const content = await readFile(configPath, 'utf-8')
    const manifest = JSON.parse(content) as AgentManifest
    const dir = join(configPath, '..')

    return {
      id: `agent-${basename(dir)}`,
      name: manifest.name,
      type: manifest.type,
      path: manifest.executable ? join(dir, manifest.executable) : dir,
      configPath,
      description: manifest.description,
      capabilities: manifest.capabilities,
      protocol: manifest.protocol,
      command: manifest.command,
      httpEndpoint: manifest.httpEndpoint,
      sharedDir: manifest.sharedDir,
    }
  } catch {
    return null
  }
}

// ── Private helpers ──

async function checkManifest(dir: string, dirName: string): Promise<DiscoveredAgent | null> {
  for (const manifestName of AGENT_MANIFEST_NAMES) {
    const manifestPath = join(dir, manifestName)
    if (!existsSync(manifestPath)) continue

    try {
      const content = await readFile(manifestPath, 'utf-8')
      const manifest = JSON.parse(content) as AgentManifest

      return {
        id: `agent-${dirName}`,
        name: manifest.name,
        type: manifest.type,
        path: manifest.executable ? join(dir, manifest.executable) : dir,
        configPath: manifestPath,
        description: manifest.description,
        capabilities: manifest.capabilities,
        protocol: manifest.protocol,
        command: manifest.command,
        httpEndpoint: manifest.httpEndpoint,
        sharedDir: manifest.sharedDir,
      }
    } catch {
      continue
    }
  }
  return null
}

async function heuristicDetect(dir: string, dirName: string): Promise<DiscoveredAgent | null> {
  const entries = await readdir(dir)

  // Check for executable files
  for (const entry of entries) {
    const ext = extname(entry).toLowerCase()
    if (EXE_EXTENSIONS.includes(ext)) {
      return {
        id: `agent-${dirName}`,
        name: basename(entry, ext),
        type: ext === '.exe' ? 'exe' : 'cli',
        path: join(dir, entry),
        protocol: 'stdio',
      }
    }
  }

  // Check for CLI project indicators
  for (const indicator of CLI_INDICATORS) {
    if (entries.includes(indicator)) {
      const command = inferCommand(indicator, entries)
      if (command) {
        return {
          id: `agent-${dirName}`,
          name: dirName,
          type: 'cli',
          path: dir,
          command,
          protocol: 'stdio',
        }
      }
    }
  }

  return null
}

async function checkStandaloneFile(filePath: string): Promise<DiscoveredAgent | null> {
  const ext = extname(filePath).toLowerCase()
  if (!EXE_EXTENSIONS.includes(ext)) return null

  return {
    id: `agent-${basename(filePath, ext)}`,
    name: basename(filePath, ext),
    type: ext === '.exe' ? 'exe' : 'cli',
    path: filePath,
    protocol: 'stdio',
  }
}

function inferCommand(indicator: string, entries: string[]): string | undefined {
  switch (indicator) {
    case 'package.json':
      if (entries.includes('index.js') || entries.includes('index.ts')) return 'node index.js'
      if (entries.includes('dist')) return 'node dist/index.js'
      return 'node .'
    case 'pyproject.toml':
      return 'python -m agent'
    case 'Cargo.toml':
      return 'cargo run --'
    case 'go.mod':
      return 'go run .'
    default:
      return undefined
  }
}

async function scanPathEnv(): Promise<DiscoveredAgent[]> {
  const agents: DiscoveredAgent[] = []
  const pathVar = process.env.PATH
  if (!pathVar) return agents

  const knownAgentCommands = [
    'claude', 'codex', 'cursor', 'copilot',
    'autogpt', 'babyagi', 'langchain',
  ]

  const pathDirs = pathVar.split(';') // Windows

  for (const dir of pathDirs) {
    for (const cmd of knownAgentCommands) {
      for (const ext of ['', '.exe', '.cmd', '.bat']) {
        const fullPath = join(dir, cmd + ext)
        if (existsSync(fullPath)) {
          agents.push({
            id: `path-${cmd}`,
            name: cmd,
            type: 'cli',
            path: fullPath,
            command: cmd,
            protocol: 'stdio',
          })
        }
      }
    }
  }

  return agents
}
