import type { ServerRef } from '@opencode/plugin/gui'
import { createEffect, createRoot } from 'solid-js'

type DeckEvent = {
  type: 'turn/start' | 'turn/end'
  data: { turn: number }
} | {
  type: 'tool/call'
  data: { turn: number; name: string; callId: string; arguments: unknown }
}

interface Entry {
  id: string
  event: DeckEvent
}

function deckEvents(server: ServerRef, sessionId: string) {
  const entries: Entry[] = []
  // 历史是从旧到新排列的。若最初一页截断了用户消息，保留该轮的建议直到下一条 idle。
  let turn = 0
  for (const message of server.data.session.message.list(sessionId)) {
    if (message.type === 'user') {
      turn = message.time.created
      entries.push({ id: message.id, event: { type: 'turn/start', data: { turn } } })
    } else if (message.type === 'idle') {
      entries.push({ id: message.id, event: { type: 'turn/end', data: { turn } } })
    } else if (message.type === 'assistant') {
      for (const part of message.content) {
        if (part.type !== 'tool' || part.name !== 'suggest_next_steps' || part.state.status !== 'completed'
          || !part.state.content.some((item) => item.type === 'text' && item.text === 'Deck status: ok')) continue
        const callId = `${message.id}:${part.id}`
        entries.push({ id: callId, event: {
          type: 'tool/call', data: { turn, name: part.name, callId, arguments: part.state.input },
        } })
      }
    }
  }
  return entries
}

/** 原版建议气泡等到会话空闲才显示；把 OpenCode 的历史和新增消息都转给原版监听器。 */
export function deckSuggestionBinding(server: ServerRef, sessionId: string) {
  let entries = deckEvents(server, sessionId)
  let change: { kind: 'append'; entries: Entry[] } | { kind: 'replace' } | undefined
  return {
    eventSource: {
      getSnapshot: () => ({ entries, change }),
      subscribe(listener: () => void) {
        return createRoot((dispose) => {
          createEffect(() => {
            const next = deckEvents(server, sessionId)
            const last = entries[entries.length - 1]
            const lastIndex = last ? next.findIndex((entry) => entry.id === last.id) : -1
            entries = next
            if (lastIndex === -1) {
              if (!next.length) return
              change = { kind: 'replace' }
            } else {
              const appended = next.slice(lastIndex + 1)
              if (!appended.length) return
              change = { kind: 'append', entries: appended }
            }
            listener()
          })
          return dispose
        })
      },
    },
  }
}
