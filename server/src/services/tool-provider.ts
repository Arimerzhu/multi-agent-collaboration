import { exec } from 'child_process'
import { promisify } from 'util'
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
      case 'file_read':
        return { success: true, output: `[Mock] 读取文件: ${input.path ?? 'unknown'}` }

      case 'file_write':
        return { success: true, output: `[Mock] 写入文件: ${input.path ?? 'unknown'}` }

      case 'code_exec':
        return { success: true, output: `[Mock] 执行代码: ${String(input.code ?? '').slice(0, 100)}` }

      case 'web_search':
        return { success: true, output: `[Mock] 搜索结果: "${input.query}" - 找到 3 条相关结果` }

      case 'context_manage':
        return { success: true, output: `[Mock] 上下文管理: 当前 token 数 ${input.tokens ?? 0}` }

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
