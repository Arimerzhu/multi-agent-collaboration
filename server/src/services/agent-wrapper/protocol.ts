// JSON-RPC 2.0 Protocol for Agent Wrapper

export interface JsonRpcRequest {
  jsonrpc: '2.0'
  id: string
  method: string
  params: Record<string, unknown>
}

export interface JsonRpcResponse {
  jsonrpc: '2.0'
  id: string
  result?: unknown
  error?: JsonRpcError
}

export interface JsonRpcError {
  code: number
  message: string
  data?: unknown
}

// Standard JSON-RPC error codes
export const RPC_ERRORS = {
  PARSE_ERROR: { code: -32700, message: 'Parse error' },
  INVALID_REQUEST: { code: -32600, message: 'Invalid Request' },
  METHOD_NOT_FOUND: { code: -32601, message: 'Method not found' },
  INVALID_PARAMS: { code: -32602, message: 'Invalid params' },
  INTERNAL_ERROR: { code: -32603, message: 'Internal error' },
  AGENT_NOT_RUNNING: { code: -32000, message: 'Agent not running' },
  AGENT_TIMEOUT: { code: -32001, message: 'Agent execution timeout' },
  AGENT_CRASHED: { code: -32002, message: 'Agent process crashed' },
} as const

// Agent capability method names
export const AGENT_METHODS = {
  EXECUTE: 'execute',
  STATUS: 'status',
  CAPABILITIES: 'capabilities',
  STOP: 'stop',
  PING: 'ping',
} as const

export interface ExecuteParams {
  task: string
  input?: Record<string, unknown>
  metadata?: {
    from_agent?: string
    timestamp?: number
    priority?: 'low' | 'normal' | 'high'
  }
}

export interface ExecuteResult {
  status: 'success' | 'error' | 'partial'
  output: string
  execution_time_ms: number
  memory_updated?: boolean
}

export interface AgentCapabilities {
  name: string
  description: string
  native_capabilities: CapabilityDef[]
  platform_capabilities: string[]
}

export interface CapabilityDef {
  name: string
  description: string
  input_schema: Record<string, string>
  output_schema: Record<string, string>
}

// ── Helpers ──

export function createRequest(
  id: string,
  method: string,
  params: Record<string, unknown>,
): JsonRpcRequest {
  return { jsonrpc: '2.0', id, method, params }
}

export function createSuccessResponse(id: string, result: unknown): JsonRpcResponse {
  return { jsonrpc: '2.0', id, result }
}

export function createErrorResponse(id: string, error: JsonRpcError): JsonRpcResponse {
  return { jsonrpc: '2.0', id, error }
}

export function parseRpcMessage(data: string): JsonRpcRequest | null {
  try {
    const parsed = JSON.parse(data)
    if (parsed.jsonrpc === '2.0' && typeof parsed.method === 'string') {
      return parsed as JsonRpcRequest
    }
    return null
  } catch {
    return null
  }
}
