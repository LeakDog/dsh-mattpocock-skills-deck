import type { SessionToolSuccess } from '@opencode/client'
import type { Plugin } from '@opencode/plugin/gui'
import { isDeckWriteTool } from '../../src/refresh/kernel/write-event-detection.ts'
import type { createDeckHost } from './deck-host.ts'

type Context = Parameters<Plugin.MainSetup>[0]
type SessionApi = Context['client']['session']

export async function deckSessionsById(api: Pick<SessionApi, 'get'>, ids: readonly string[], signal?: AbortSignal) {
  const results = await Promise.allSettled(ids.map((sessionID) => api.get({ sessionID }, { signal })))
  return results.flatMap((result) => {
    if (result.status !== 'fulfilled') return []
    const session = result.value
    return [{ id: session.id, cwd: session.location.directory, title: session.title, parentID: session.parentID }]
  })
}

/** 原版用同步会话表读取在办状态；调用面板前先向 OpenCode 取一次当前在跑的会话。 */
export async function activeDeckSessions(api: Pick<SessionApi, 'active' | 'get'>, signal?: AbortSignal) {
  const active = await api.active({ signal })
  return deckSessionsById(api, Object.keys(active), signal)
}

/** OpenCode 2.4.3 can report executed=false even after a local write; check the Deck receipt instead. */
export function isConfirmedDeckWrite(result: SessionToolSuccess['data']) {
  return result.metadata?.deckWrite === true
    && result.content.some((part) => part.type === 'text' && /^Deck status: (ok|partial)$/.test(part.text))
}

/** 把本机 OpenCode 的实时事件交给原版取数逻辑；不重放工具，也不发出新的命令。 */
export function connectDeckEvents(ctx: Context, host: ReturnType<typeof createDeckHost>) {
  const pending = new Map<string, { name: string; input?: Record<string, unknown> }>()
  async function listen() {
    for await (const event of ctx.client.event.subscribe({ signal: ctx.signal, types: [
      'session.inbox.delivered', 'session.step.ended', 'session.execution.succeeded',
      'session.tool.input.started', 'session.tool.called', 'session.tool.success', 'session.tool.failed',
    ] })) {
      if (event.type === 'server.connected') { pending.clear(); continue }
      const { sessionID } = event.data
      const cwd = event.location?.directory
      if (!cwd) continue
      const session = { id: sessionID, header: { cwd } }
      if (event.type === 'session.inbox.delivered' || event.type === 'session.step.ended' || event.type === 'session.execution.succeeded') {
        host.emit('session/event', session, { type: event.type === 'session.inbox.delivered' ? 'user/message' : 'assistant/message' })
        continue
      }

      const key = `${sessionID}:${event.data.id}`
      if (event.type === 'session.tool.input.started') {
        const { name } = event.data
        if (isDeckWriteTool(name) || /^(bash|shell|pwsh|powershell|sh|zsh|cmd)$/.test(name)) {
          if (pending.size >= 256) pending.delete(pending.keys().next().value!)
          pending.set(key, { name })
        }
        continue
      }
      const call = pending.get(key)
      if (!call) continue
      if (event.type === 'session.tool.called') { call.input = event.data.input; continue }
      pending.delete(key)
      if (event.type !== 'session.tool.success' || !call.input) continue
      const isDeck = isDeckWriteTool(call.name)
      const exit = event.data.metadata?.exit ?? event.data.metadata?.exitCode
      const succeeded = isDeck ? isConfirmedDeckWrite(event.data) : exit === 0
      if (!succeeded) continue
      host.emit('tools/result', { agent: { session }, name: call.name, arguments: call.input }, { isError: false })
      const created = event.data.metadata?.deckCreated
      if ((call.name === 'deck_issue_create' || call.name === 'deck_map_plan_create') && created && typeof created === 'object'
        && 'key' in created && 'title' in created && typeof created.key === 'string' && typeof created.title === 'string') {
        host.emit('deck/ticket-created', { sessionId: sessionID, key: created.key, title: created.title })
      }
    }
  }
  void listen().catch(() => {
    if (!ctx.signal.aborted) ctx.log.write('warn', 'Deck 的本机会话事件连接中断。')
  })
}
