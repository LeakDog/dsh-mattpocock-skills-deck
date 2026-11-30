import type { Context, MountedSession, ServerRef } from '@opencode/plugin/gui'
import { untrack } from 'solid-js'
import { MATT_SKILL_PROBE_NAMES } from '../../src/shared/matt-skills.ts'
import { deckSuggestionBinding } from './deck-window-suggestions'

type SessionInfo = ReturnType<ServerRef['data']['session']['get']>

interface DeckSessionRow {
  id: string
  cwd?: string
  title?: string
  blank: boolean
  projectionValues?: { agentPreset?: string }
}

export interface DeckSessionsSnapshot {
  current?: string
  byId: Record<string, DeckSessionRow>
  items: DeckSessionRow[]
}

interface DeckWorkspace {
  id: string
  server: ServerRef
  path: string
  name?: string
  sessionIds: string[]
}

function pathKey(path: string) {
  const normalized = path.replace(/\\/g, '/').replace(/\/+$/, '')
  return /^[a-z]:|^\/\//i.test(normalized) ? normalized.toLowerCase() : normalized
}

// Deck 的宿主读取桌面本机文件；远端会话的同名路径不是本机工作区。
export function localDeckSession(session: MountedSession | undefined) {
  return session?.server.local && !session.pending ? session : undefined
}

/** 将 DSH 用到的工作区列表和会话操作接到 OpenCode 的数据和 SDK。 */
export function createDeckSessionServices(ctx: Context) {
  const servers = () => ctx.servers.list().flatMap((id) => {
    const server = ctx.servers.get(id)
    return server?.local ? [server] : []
  })
  const current = () => localDeckSession(ctx.sessions.current())
  const serverFor = (id: string) => {
    const active = current()
    if (active?.id === id) return active.server
    const opened = ctx.sessions.list().find((session) => session.id === id && session.server.local)
    return opened?.server ?? servers().find((server) => server.data.session.get(id)?.id === id)
  }

  const rowOf = (server: ServerRef, info: SessionInfo): DeckSessionRow => {
    const session = current()
    const isCurrent = session?.server.id === server.id && session.id === info.id
    const hasDraft = isCurrent && !!ctx.screen.current()?.composer.text().trim()
    // 尚未加载的历史列表可能也是空的。已有标题或运行历史的会话不能当成空白会话复用。
    const blank = isCurrent && !info.parentID && !info.title && !info.time.archived && !info.time.busy
      && !info.time.idle && !hasDraft && server.data.session.message.list(info.id).length === 0
    return { id: info.id, cwd: info.location.directory, title: info.title, blank, projectionValues: { agentPreset: info.agent } }
  }

  function sessionSnapshot(): DeckSessionsSnapshot {
    const active = current()
    const rows = new Map<string, DeckSessionRow>()
    for (const server of servers()) {
      for (const info of server.data.session.list()) rows.set(info.id, rowOf(server, info))
    }
    for (const session of ctx.sessions.list()) {
      if (!session.server.local) continue
      const info = session.server.data.session.get(session.id)
      if (info?.id) rows.set(info.id, rowOf(session.server, info))
      else if (!rows.has(session.id)) rows.set(session.id, { id: session.id, cwd: session.location?.directory, blank: false })
    }
    if (active) rows.set(active.id, { ...rows.get(active.id), id: active.id, cwd: active.directory, blank: rows.get(active.id)?.blank ?? false })
    return { current: active?.id, byId: Object.fromEntries(rows), items: [...rows.values()] }
  }

  function workspaceSnapshot() {
    const items = new Map<string, DeckWorkspace>()
    const archivedSessionIds: string[] = []
    const active = current()
    const add = (server: ServerRef, path: string, name?: string) => {
      const id = `${server.id}\n${pathKey(path)}`
      const row = items.get(id) ?? { id, server, path, name, sessionIds: [] }
      items.set(id, row)
      return row
    }
    for (const server of servers()) {
      for (const project of server.data.project.list()) {
        // OpenCode 的全局项目没有自己的工作目录，应使用各会话的位置。
        if (project.id === 'global' || !project.canonical) continue
        add(server, project.canonical, project.name)
        for (const path of project.sandboxes) add(server, path)
      }
      for (const info of server.data.session.list()) {
        if (info.time.archived) archivedSessionIds.push(info.id)
        add(server, info.location.directory).sessionIds.push(info.id)
      }
    }
    if (active) {
      const row = add(active.server, active.directory, active.listedProject?.name ?? active.project?.name)
      if (!row.sessionIds.includes(active.id)) row.sessionIds.push(active.id)
    }
    return { items: [...items.values()], archivedSessionIds }
  }

  function openSession(id: string) {
    const server = serverFor(id)
    if (!server) throw new Error('OpenCode 找不到该 Deck 会话')
    ctx.tabs.open({ server: server.id, id }, { focus: true })
  }

  const sessions = {
    list: { getSnapshot: sessionSnapshot },
    get: (id: string) => sessionSnapshot().byId[id],
    binding(id: string) {
      const server = serverFor(id)
      return server ? deckSuggestionBinding(server, id) : undefined
    },
    scope(id: string) {
      const server = serverFor(id)
      return server ? { id, server } : undefined
    },
    sessionOf(scope: { id: string; server: ServerRef }) {
      const { id, server } = scope
      return {
        id,
        async rename(title: string) {
          await server.client.session.update({ sessionID: id, title }, { signal: ctx.signal })
          const data = await server.client.session.get({ sessionID: id }, { signal: ctx.signal })
          server.data.session.remember(data)
          return { ok: true, value: { title: data.title } }
        },
      }
    },
    async create(options: { cwd?: string; workspaceId?: string; agentPreset?: string }) {
      const workspace = options.workspaceId && workspaceSnapshot().items.find((entry) => entry.id === options.workspaceId)
      if (options.workspaceId && !workspace) throw new Error('bad-request: unknown workspaceId')
      const active = current()
      const server = (workspace || undefined)?.server ?? active?.server ?? servers().find((candidate) => candidate.builtin)
      const directory = (workspace || undefined)?.path ?? options.cwd ?? active?.directory
      if (!server || !directory) throw new Error('OpenCode 找不到该 Deck 工作区')
      const location = { directory }
      // DSH 的 PTC 是预设。只在当前工作区确实有同名主代理时显式选择它。
      const agents = server.data.location.agent.list(location)
      const agent = agents?.find((item) => item.id === options.agentPreset && item.mode !== 'subagent')?.id
      const data = await server.client.session.create({ location, agent }, { signal: ctx.signal })
      server.data.session.remember(data)
      return data.id
    },
    open: openSession,
  }

  const workspaces = {
    list: { getSnapshot: workspaceSnapshot },
    open(directory: string) {
      const workspace = workspaceSnapshot().items.find((entry) => pathKey(entry.path) === pathKey(directory))
      const server = workspace?.server ?? current()?.server ?? servers().find((candidate) => candidate.builtin)
      if (!server) throw new Error('OpenCode 找不到该 Deck 工作区')
      ctx.layout.draft({ server: server.id, directory, prompt: '' })
    },
  }

  return { sessions, workspaces, uiWorkspace: { openSession }, current }
}

/** DSH 用 setDraft 替换文本。必须确认目标仍是路由中的会话，因为 OpenCode 的 composer 会跟随路由。 */
export function deckDraftWriter(ctx: Context, target: MountedSession) {
  return (text: string) => untrack(() => {
    const current = ctx.sessions.current()
    const screen = ctx.screen.current()
    if (!screen || current?.key !== target.key || current.directory !== target.directory) return
    // 原版按钮用 /技能名 开头；OpenCode 使用 @技能名 附加技能，手动调用的技能也要走这条路。
    const draft = text.replace(/^(\s*)\/([a-z0-9-]+)(?=\s|$)/, (line, space: string, name: string) =>
      MATT_SKILL_PROBE_NAMES.includes(name) ? `${space}@${name}` : line)
    // 子代理和终端模式没有可接收 Deck 提示词的输入框。
    if (!screen.composer.quotable()) {
      void ctx.system.copy(draft).catch(() => {})
      return
    }
    screen.composer.setText(draft)
    screen.composer.focus()
  })
}
