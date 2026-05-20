import { useState } from 'react'
import { Send } from 'lucide-react'

interface CommandInputProps {
  onSend: (text: string) => void
}

export function CommandInput({ onSend }: CommandInputProps) {
  const [input, setInput] = useState('')

  const handleSend = () => {
    if (!input.trim()) return
    onSend(input.trim())
    setInput('')
  }

  return (
    <div className="p-3 bg-[var(--color-bg-secondary)] border-t border-[var(--color-border)]">
      <div className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSend()}
          placeholder="输入目标，如: 帮我做一个俄罗斯方块网页游戏"
          className="flex-1 px-3 py-2 bg-white border border-[var(--color-border)] rounded-lg text-sm focus:border-[var(--color-accent)] transition-colors"
        />
        <button
          onClick={handleSend}
          disabled={!input.trim()}
          className="px-3 py-2 bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] disabled:opacity-40 text-white rounded-lg transition-colors"
        >
          <Send size={16} />
        </button>
      </div>
      <div className="flex items-center justify-between mt-1.5 px-1">
        <span className="text-[10px] text-[var(--color-text-tertiary)]">
          Mode: chat
        </span>
        <span className="text-[10px] text-[var(--color-text-tertiary)]">
          {new Date().toLocaleTimeString()}
        </span>
      </div>
    </div>
  )
}
