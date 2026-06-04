import { exec } from 'child_process'
import { promisify } from 'util'
import { readFile, writeFile, mkdir, stat } from 'fs/promises'
import { join } from 'path'
import type { ToolConfig } from '../types.js'

const execAsync = promisify(exec)

export interface ToolResult {
  success: boolean
  output: string
  error?: string
}

export interface ToolProvider {
  execute(tool: ToolConfig, input: Record<string, unknown>): Promise<ToolResult>
}

// ============ MCP Tool Provider ============
class McpToolProvider implements ToolProvider {
  async execute(tool: ToolConfig, input: Record<string, unknown>): Promise<ToolResult> {
    const { serverUrl, toolName } = tool.config as { serverUrl?: string; toolName?: string }

    if (!serverUrl || !toolName) {
      return { success: false, output: '', error: 'MCP serverUrl and toolName are required' }
    }

    try {
      const response = await fetch(`${serverUrl}/tools/${toolName}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input }),
      })

      if (!response.ok) {
        return { success: false, output: '', error: `MCP server returned ${response.status}` }
      }

      const result = await response.json()
      return { success: true, output: JSON.stringify(result) }
    } catch (err) {
      return {
        success: false,
        output: '',
        error: `MCP connection failed: ${err instanceof Error ? err.message : String(err)}`,
      }
    }
  }
}

// ============ CLI Tool Provider ============
class CliToolProvider implements ToolProvider {
  async execute(tool: ToolConfig, input: Record<string, unknown>): Promise<ToolResult> {
    const { command, args } = tool.config as { command?: string; args?: string[] }

    if (!command) {
      return { success: false, output: '', error: 'CLI command is required' }
    }

    const fullCommand = [command, ...(args ?? []), JSON.stringify(input)].join(' ')

    try {
      const { stdout, stderr } = await execAsync(fullCommand, { timeout: 30000 })
      return { success: true, output: stdout || stderr }
    } catch (err: any) {
      return {
        success: false,
        output: err.stdout ?? '',
        error: err.stderr ?? err.message,
      }
    }
  }
}

// ============ API Tool Provider ============
class ApiToolProvider implements ToolProvider {
  async execute(tool: ToolConfig, input: Record<string, unknown>): Promise<ToolResult> {
    const { endpoint, method, headers } = tool.config as {
      endpoint?: string
      method?: string
      headers?: Record<string, string>
    }

    if (!endpoint) {
      return { success: false, output: '', error: 'API endpoint is required' }
    }

    try {
      const response = await fetch(endpoint, {
        method: method || 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: method === 'GET' ? undefined : JSON.stringify(input),
      })

      const text = await response.text()

      if (!response.ok) {
        return { success: false, output: text, error: `API returned ${response.status}` }
      }

      return { success: true, output: text }
    } catch (err) {
      return {
        success: false,
        output: '',
        error: `API call failed: ${err instanceof Error ? err.message : String(err)}`,
      }
    }
  }
}

// ============ Builtin Tool Provider ============
class BuiltinToolProvider implements ToolProvider {
  async execute(tool: ToolConfig, input: Record<string, unknown>): Promise<ToolResult> {
    const toolName = tool.config.name as string

    switch (toolName) {
      case 'file_read': {
        const path = input.path as string
        if (!path) {
          return { success: false, output: '', error: 'path is required' }
        }
        try {
          const content = await readFile(path, 'utf-8')
          return { success: true, output: content }
        } catch (err) {
          return {
            success: false,
            output: '',
            error: `读取文件失败: ${err instanceof Error ? err.message : String(err)}`,
          }
        }
      }

      case 'file_write': {
        const path = input.path as string
        const content = input.content as string
        if (!path) {
          return { success: false, output: '', error: 'path is required' }
        }
        try {
          const dir = join(path, '..')
          try {
            await stat(dir)
          } catch {
            await mkdir(dir, { recursive: true })
          }
          await writeFile(path, content || '', 'utf-8')
          return { success: true, output: `文件已写入: ${path}` }
        } catch (err) {
          return {
            success: false,
            output: '',
            error: `写入文件失败: ${err instanceof Error ? err.message : String(err)}`,
          }
        }
      }

      case 'code_exec': {
        const code = input.code as string
        const language = (input.language as string) || 'javascript'
        if (!code) {
          return { success: false, output: '', error: 'code is required' }
        }
        try {
          if (language === 'javascript' || language === 'js') {
            const result = new Function(code)()
            return { success: true, output: JSON.stringify(result, null, 2) }
          } else if (language === 'python') {
            const { stdout, stderr } = await execAsync(`python -c "${code.replace(/"/g, '\\"')}"`, { timeout: 10000 })
            return { success: true, output: stdout || stderr }
          } else if (language === 'shell' || language === 'cmd') {
            const shell = process.platform === 'win32' ? 'cmd.exe' : 'bash'
            const args = process.platform === 'win32' ? ['/c', code] : ['-c', code]
            const { stdout, stderr } = await execAsync([shell, ...args].join(' '), { timeout: 15000 })
            return { success: true, output: stdout || stderr }
          } else {
            return { success: false, output: '', error: `不支持的语言: ${language}` }
          }
        } catch (err: any) {
          return {
            success: false,
            output: err.stdout ?? '',
            error: err.stderr ?? err.message,
          }
        }
      }

      case 'web_search': {
        const query = input.query as string
        if (!query) {
          return { success: false, output: '', error: 'query is required' }
        }
        return { success: true, output: `[搜索模拟] 搜索关键词: "${query}"\n\n模拟搜索结果摘要:\n1. 相关文章: ${query} 的最新研究进展\n2. 技术文档: ${query} 入门指南\n3. 社区讨论: ${query} 最佳实践` }
      }

      case 'context_manage': {
        const tokens = Number(input.tokens) || 4096
        const action = input.action as string || 'get'
        
        if (action === 'get') {
          return { success: true, output: `当前上下文配置:\n- 最大 Token: ${tokens}\n- 自动压缩: 开启\n- 记忆级别: project` }
        } else if (action === 'clear') {
          return { success: true, output: '上下文已清空' }
        } else {
          return { success: false, output: '', error: `未知操作: ${action}` }
        }
      }

      case 'list_files': {
        const dir = (input.directory as string) || process.cwd()
        try {
          const fs = await import('fs/promises')
          const files = await fs.readdir(dir)
          return { success: true, output: JSON.stringify(files, null, 2) }
        } catch (err) {
          return {
            success: false,
            output: '',
            error: `列出目录失败: ${err instanceof Error ? err.message : String(err)}`,
          }
        }
      }

      case 'create_directory': {
        const path = input.path as string
        if (!path) {
          return { success: false, output: '', error: 'path is required' }
        }
        try {
          await mkdir(path, { recursive: true })
          return { success: true, output: `目录已创建: ${path}` }
        } catch (err) {
          return {
            success: false,
            output: '',
            error: `创建目录失败: ${err instanceof Error ? err.message : String(err)}`,
          }
        }
      }

      default:
        return { success: false, output: '', error: `Unknown builtin tool: ${toolName}` }
    }
  }
}

// ============ Tool Provider Factory ============
const providers: Record<string, ToolProvider> = {
  mcp: new McpToolProvider(),
  cli: new CliToolProvider(),
  api: new ApiToolProvider(),
  builtin: new BuiltinToolProvider(),
}

export function getToolProvider(type: string): ToolProvider {
  const provider = providers[type]
  if (!provider) {
    throw new Error(`Unknown tool type: ${type}`)
  }
  return provider
}

export async function executeTool(tool: ToolConfig, input: Record<string, unknown>): Promise<ToolResult> {
  const provider = getToolProvider(tool.type)
  return provider.execute(tool, input)
}
