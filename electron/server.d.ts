// Type declarations for server module
declare module '../server/dist/index.js' {
  export function createServer(port?: number): import('http').Server
}
