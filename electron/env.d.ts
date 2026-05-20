/// <reference types="electron" />

declare global {
  interface Window {
    electronAPI?: {
      platform: string
      versions: {
        node: string
        electron: string
        chrome: string
      }
    }
  }
}

export {}
