// Agent Wrapper — Unified adapter entry point
// Routes agent operations to the correct adapter based on agent type

export { CliAdapter, getCliAdapter, registerCliAdapter, removeCliAdapter } from './cli-adapter.js'
export { ExeAdapter, getExeAdapter, registerExeAdapter, removeExeAdapter } from './exe-adapter.js'
export { DesktopAdapter, getDesktopAdapter, registerDesktopAdapter, removeDesktopAdapter } from './desktop-adapter.js'
export {
  type JsonRpcRequest,
  type JsonRpcResponse,
  type ExecuteResult,
  type AgentCapabilities,
  type ExecuteParams,
  type CapabilityDef,
  AGENT_METHODS,
  RPC_ERRORS,
  createRequest,
  createSuccessResponse,
  createErrorResponse,
  parseRpcMessage,
} from './protocol.js'
