import type { Plugin } from '@opencode/plugin/gui'
import { dialog, shell } from 'electron'
import { stat } from 'node:fs/promises'
import path from 'node:path'
import { createDeckHost } from './deck-host.ts'
import { DeckIpc } from './deck-ipc.ts'
import { DeckNaming } from './deck-naming-rpc.ts'
import { activeDeckSessions, connectDeckEvents } from './deck-events.ts'
import { checkForkUpdate } from './deck-update.ts'

declare const __DECK_HOST_ENTRY__: string
declare const __DECK_SOURCE_REVISION__: string

function nativePath(target: string, directory: boolean) {
  if (!path.isAbsolute(target) || target.startsWith('\\\\') || target.startsWith('//')) {
    throw new Error('请选择本机的绝对路径。')
  }
  return stat(target).then((entry) => {
    if (directory ? !entry.isDirectory() : !entry.isFile()) throw new Error('目标类型与操作不符。')
  })
}

/** 本机界面调用不注册为 HTTP RPC；远程服务的会话目录不在这里执行。 */
export const setupDeckMain: Plugin.MainSetup = (ctx) => {
  const skillQueries = new Map<string, Promise<readonly { id: string; path: string }[]>>()
  const host = createDeckHost({
    upstreamEntry: __DECK_HOST_ENTRY__,
    async getSession(sessionID) {
      const session = await ctx.client.session.get({ sessionID }, { signal: ctx.signal })
      return { cwd: session.location.directory, title: session.title, parentID: session.parentID }
    },
    getRunningSessions: () => activeDeckSessions(ctx.client.session, ctx.signal),
    async readSession(sessionID) {
      const query = { sessionID, order: 'asc' } as const
      const [users, assistants] = await Promise.all([
        ctx.client.message.list({ ...query, type: 'user', limit: 1 }, { signal: ctx.signal }),
        ctx.client.message.list({ ...query, type: 'assistant', limit: 16 }, { signal: ctx.signal }),
      ])
      const first = users.data[0]
      const events: unknown[] = []
      if (first?.type === 'user') events.push({ type: 'user/message', data: { text: first.text } })
      for (const message of assistants.data) {
        if (message.type !== 'assistant' || !message.time.completed) continue
        const content = message.content.filter((part) => part.type === 'text')
        if (!content.length) continue
        events.push({ type: 'assistant/message', data: { message: { content } } })
        events.push({ type: 'request/header', data: { provider: message.model.providerID, model: message.model.id } })
        break
      }
      return { events }
    },
    async summarize({ sessionId, provider, model, system, messages, signal }) {
      const prompt = `${system}\n\n${messages.flatMap((message) => message.content.map((part) => part.text)).join('\n')}`
      const request = { signal: signal ? AbortSignal.any([signal, ctx.signal]) : ctx.signal }
      const session = await ctx.client.session.get({ sessionID: sessionId }, request)
      const result = await ctx.client.rpc(DeckNaming).summarize({ sessionID: sessionId, prompt, model: { id: model, providerID: provider } },
        { ...request, location: { directory: session.location.directory } })
      return result.text
    },
    onNamingChanged: () => ipc.emit('namingChanged', null),
    async getSkill(name, cwd) {
      const key = cwd ?? ''
      let lookup = skillQueries.get(key)
      if (!lookup) {
        lookup = ctx.client.skill.list(cwd ? { location: { directory: cwd } } : {})
          .then(({ data }) => data)
          .finally(() => skillQueries.delete(key))
        skillQueries.set(key, lookup)
      }
      return (await lookup).find((skill) => skill.id === name)
    },
    async openFolder(target) {
      await nativePath(target, true)
      const error = await shell.openPath(target)
      return error ? { ok: false, error } : { ok: true }
    },
    async openFile(target) {
      await nativePath(target, false)
      shell.showItemInFolder(target)
      return { ok: true }
    },
  })
  ctx.onCleanup(() => host.dispose())
  const ipc = ctx.provide(DeckIpc, {
    checkForkUpdate: (_input, caller) => checkForkUpdate(__DECK_SOURCE_REVISION__, caller.signal),
    async call({ endpoint, payload }, caller) {
      const window = ctx.windows.get(caller.window)
      if (!window || caller.signal.aborted) throw new Error('调用面板的窗口已关闭。')
      if (endpoint === 'pickDirectory' || endpoint === 'pickFile') {
        const args = payload as { initial?: unknown; cwd?: unknown } | undefined
        const requested = args?.initial ?? args?.cwd
        const result = await dialog.showOpenDialog(window, {
          properties: [endpoint === 'pickFile' ? 'openFile' : 'openDirectory'],
          defaultPath: typeof requested === 'string' && path.isAbsolute(requested) ? requested : undefined,
        })
        return { ok: true, value: result.canceled || !result.filePaths[0]
          ? { ok: false, error: 'cancelled', errorKind: 'cancelled' }
          : { ok: true, path: result.filePaths[0] } }
      }
      // DSH 安装器更新的是 DSH 的 profile；本地 OpenCode 插件通过源码目录更新。
      if (endpoint === 'updateInstall') {
        return { ok: false, error: { message: '这是 OpenCode 本地插件，请更新源码后重新构建。' } }
      }
      if (endpoint === 'deckExec') {
        return { ok: false, error: { message: '请通过当前会话中的 OpenCode 工具调用 Deck。' } }
      }
      return host.call(endpoint, payload)
    },
  })
  connectDeckEvents(ctx, host)
}
