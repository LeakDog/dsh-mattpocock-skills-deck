import { Command, MenuItem, Panel, SettingsPage, Slot, Style, type Context, type MountedSession, type PanelTab } from '@opencode/plugin/gui'
import * as React from 'react'
import * as ReactDOM from 'react-dom'
import { createRoot } from 'react-dom/client'
import { createEffect, createMemo, createSignal, onCleanup, Show, type JSX } from 'solid-js'
import createDeckClient from 'virtual:deck-client'
import { isConfirmedDeckWrite } from './deck-events'
import { DeckIpc } from './deck-ipc'
import { createDeckSessionServices, deckDraftWriter, localDeckSession, type DeckSessionsSnapshot } from './deck-window-sessions'

interface DeckProps {
  readonly sessionId?: string
  readonly session?: { id: string; cwd: string }
  readonly inputActions?: { setDraft(text: string): void }
  readonly hasStatusBar?: boolean
  readonly language?: string
  readonly settingsHeader?: HTMLElement
  useSessions?<T>(selector: (snapshot: DeckSessionsSnapshot) => T): T
}

interface DeckSlot {
  readonly name: string
  readonly id?: string
  readonly order?: number
  readonly label?: () => string
}

interface DeckRpcCall {
  readonly method: string
  readonly payload: unknown
}

type DeckRpcReply = { ok: true; value: unknown } | { ok: false; error: { message: string } }
type DeckComponent = React.ComponentType<DeckProps>

// 原版浮层挂到 body。把它用到的主题变量也放在 body，面板和浮层就能同时跟随 OpenCode 的主题。
const deckTheme = `body {
  --dsw-font-family: inherit;
  --ds-font-family-code: var(--font-family-mono, monospace);
  --dsw-alias-bg-base: var(--background-base);
  --dsw-alias-bg-layer-1: var(--surface-base);
  --dsw-alias-bg-layer-2: var(--surface-raised-base);
  --dsw-alias-bg-layer-3: var(--surface-inset-base);
  --dsw-alias-border-l1: var(--border-base);
  --dsw-alias-border-l2: var(--border-strong-base);
  --dsw-alias-fill-tsp-secondary: var(--surface-weak);
  --dsw-alias-interactive-bg-active: var(--surface-base-active);
  --dsw-alias-interactive-bg-hover: var(--surface-base-hover);
  --dsw-alias-interactive-bg-primary: var(--surface-interactive-base);
  --dsw-alias-label-caption: var(--text-weak);
  --dsw-alias-label-primary: var(--text-strong);
  --dsw-alias-label-primary-foreground: var(--text-on-interactive-base);
  --dsw-alias-label-secondary: var(--text-base);
  --dsw-alias-label-tertiary: var(--text-weak);
  --dsw-alias-link: var(--text-interactive-base);
  --dsw-alias-markdown-code-block: var(--surface-inset-base);
  --dsw-alias-markdown-heading: var(--text-strong);
  --dsw-alias-state-business-primary: var(--icon-interactive-base);
  --dsw-alias-state-business-tertiary: var(--surface-interactive-weak);
  --dsw-alias-state-error-primary: var(--icon-critical-base);
  --dsw-alias-state-success-primary: var(--icon-success-base);
  --dsw-alias-state-warn-label: var(--icon-warning-base);
  --dsw-alias-state-warn-secondary: var(--surface-warning-strong);
  --dsw-alias-state-warn-tertiary: var(--surface-warning-weak);
  --dsw-alias-state-warning-primary: var(--icon-warning-base);
}`

function deckWindowLocale(ctx: Context) {
  const active = () => ctx.locale.locale().split('-')[0] === 'zh' ? 'zh' : 'en'
  const locales = [{ id: 'zh' }, { id: 'en', fallback: 'zh' }]
  const tables = new Map<string, Readonly<Record<string, string>>>()
  return {
    getSnapshot: () => ({ active: active(), locales }),
    register(namespace: string, lang: string, table: Readonly<Record<string, string>>) {
      const id = `${namespace}:${lang}`
      tables.set(id, table)
      return () => { tables.delete(id) }
    },
    bind(namespace: string) {
      return (key: string, params?: Record<string, unknown>) => {
        const text = tables.get(`${namespace}:${active()}`)?.[key] ?? tables.get(`${namespace}:zh`)?.[key] ?? key
        return params ? text.replace(/\{(\w+)\}/g, (match, name: string) => Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match) : text
      }
    },
  }
}

function deckWindowTimer(signal: AbortSignal) {
  const timers = new Map<number, () => void>()
  onCleanup(() => { for (const cancel of timers.values()) cancel() })

  function schedule(callback: () => void, delay: number, repeat: boolean) {
    const run = () => {
      if (!repeat) timers.delete(id)
      if (!signal.aborted) callback()
    }
    const id = repeat ? window.setInterval(run, delay) : window.setTimeout(run, delay)
    const cancel = () => {
      if (repeat) window.clearInterval(id)
      else window.clearTimeout(id)
      timers.delete(id)
    }
    if (signal.aborted) cancel()
    else timers.set(id, cancel)
    return { id, cancel }
  }

  return {
    service: {
      timeout: (callback: () => void, delay: number) => schedule(callback, delay, false).cancel,
      interval: (callback: () => void, delay: number) => schedule(callback, delay, true).cancel,
    },
    globals: {
      setTimeout: (callback: TimerHandler, delay = 0) => schedule(callback as () => void, delay, false).id,
      setInterval: (callback: TimerHandler, delay = 0) => schedule(callback as () => void, delay, true).id,
      clearTimeout: (id?: number) => { if (id !== undefined) timers.get(id)?.() },
      clearInterval: (id?: number) => { if (id !== undefined) timers.get(id)?.() },
    },
  }
}

/** Solid 拥有容器和挂载周期；原版插槽仍由自己的 React DOM 负责渲染、状态和浮层。 */
function ReactDeckSlot(props: {
  readonly ctx: Context
  readonly component: DeckComponent
  readonly session?: MountedSession
  readonly style?: JSX.CSSProperties
  readonly composer?: boolean
  readonly settingsHeader?: HTMLElement
}) {
  let element!: HTMLDivElement
  let root: ReturnType<typeof createRoot> | undefined
  const sessionProps = createMemo((): DeckProps => {
    const session = props.session
    if (!session) return { useSessions: (selector) => selector({ byId: {}, items: [] }) }
    const { id, directory: cwd } = session
    const row = { id, cwd, blank: false }
    const snapshot = { current: id, byId: { [id]: row }, items: [row] }
    return {
      sessionId: id,
      session: { id, cwd },
      useSessions: (selector) => selector(snapshot),
      ...(props.composer ? { inputActions: { setDraft: deckDraftWriter(props.ctx, session) }, hasStatusBar: false } : {}),
    }
  })

  createEffect(() => {
    const language = props.ctx.locale.locale()
    const key = props.session?.key
    root ??= createRoot(element)
    // 向 React 传入语言，让它在保留当前视图状态的同时重新翻译内容。
    root.render(React.createElement(props.component, { ...sessionProps(), key, language, settingsHeader: props.settingsHeader }))
  })
  onCleanup(() => root?.unmount())
  return <div ref={element} data-deck-opencode="" style={props.style} />
}

/** 注册 OpenCode 入口，再把原版插槽及其操作接到窗口服务。 */
export function setupDeckWindow(ctx: Context) {
  if (ctx.app.platform !== 'desktop') return

  const panelId = 'skills'
  const panelKey = `${ctx.id}:${panelId}`
  const ipc = ctx.main(DeckIpc)
  const timer = deckWindowTimer(ctx.signal)
  const locale = deckWindowLocale(ctx)
  const { sessions, workspaces, uiWorkspace, current } = createDeckSessionServices(ctx)
  const entries = new Map<string, { slot: DeckSlot; component: DeckComponent }>()

  const openPanel = (session = current()) => {
    if (!session) throw new Error('Deck 需要一个本机 OpenCode 会话')
    ctx.layout.open(panelKey, session)
  }
  const openTabIn = (id: string) => {
    // 原版界面可能还在处理上一个会话的回调，不能顺手打开当前会话的面板。
    const session = current()
    if (session?.id !== id) throw new Error('Deck 操作的会话已离开当前路由')
    openPanel(session)
  }
  const connection = {
    rpc: {
      async call(_channel: string, _endpoint: string, { method, payload }: DeckRpcCall): Promise<DeckRpcReply> {
        if (method === 'cwd' && payload && typeof payload === 'object' && 'sessionId' in payload && typeof payload.sessionId === 'string') {
          const cwd = sessions.get(payload.sessionId)?.cwd
          if (cwd) return { ok: true, value: { ok: true, cwd } }
        }
        return await ipc.call({ endpoint: method, payload }, { signal: ctx.signal }) as DeckRpcReply
      },
    },
  }
  const services: Record<string, unknown> = {
    connection,
    deckWindowEvents: {
      subscribe(listener: (reason: string, cwd?: string) => void) {
        const abort = new AbortController()
        const signal = AbortSignal.any([ctx.signal, abort.signal])
        const stopNaming = ipc.on('namingChanged', () => listener('naming-plan-ready'))
        const listen = async () => {
          for await (const event of ctx.client.event.subscribe({ signal, types: ['session.tool.success', 'session.execution.succeeded'] })) {
            const session = current()
            if (!session || event.type === 'server.connected'
              || (event.data.sessionID !== session.id && event.location?.directory !== session.directory)) continue
            if (event.type === 'session.execution.succeeded') listener('session-finished')
            else if (isConfirmedDeckWrite(event.data)) listener('tool-result', session.directory)
          }
        }
        void listen().catch(() => { if (!signal.aborted) console.warn('Deck 窗口事件连接中断。') })
        return () => { stopNaming(); abort.abort() }
      },
    },
    locale,
    sessions,
    workspaces,
    uiWorkspace,
    timer: timer.service,
    sidebarRight: { openTab: () => openPanel(), openTabIn },
    // 原版先向宿主登记标签类型，成功后才提供标题和正文插槽。
    sidebarRightTabs: { register: () => () => {} },
    slots: {
      inject(_name: string, install: () => () => void) { onCleanup(install()) },
      register(slot: DeckSlot, component: DeckComponent) {
        const entry = { slot, component }
        entries.set(slot.name, entry)
        return () => { if (entries.get(slot.name) === entry) entries.delete(slot.name) }
      },
    },
  }

  const client = createDeckClient((name) => {
    if (name === 'react') return React
    if (name === 'react-dom') return ReactDOM
    throw new Error(`Deck 客户端依赖不受支持：${name}`)
  }, timer.globals)
  client.apply({
    get: (name: string) => services[name],
    effect(start: () => (() => void) | undefined) {
      const stop = start()
      if (stop) onCleanup(stop)
    },
    inject(names: readonly string[], install: () => void) {
      if (names.every((name) => services[name] !== undefined)) install()
    },
  })

  const status = entries.get('conversation.input.dock')
  const title = entries.get('sidebar.right.pane.tab.title')
  const details = entries.get('sidebar.right.pane.tab')
  const runPanel = entries.get('tool.view.cordis')
  const settings = entries.get('settings.section') ?? entries.get('settings.plugins.tab')
  const label = () => settings?.slot.label?.() ?? ctx.t('title')
  if (!status || !details || !settings) throw new Error('Deck 客户端未登记原版状态栏、面板或设置页')

  ctx.add(Style, deckTheme)
  // 原版控制台和建议浮层也用这个属性区分深浅配色。
  const body = document.body
  const themeAttribute = 'data-ds-dark-theme'
  const previousTheme = body.getAttribute(themeAttribute)
  createEffect(() => { body.toggleAttribute(themeAttribute, ctx.appearance.mode() === 'dark') })
  onCleanup(() => {
    if (previousTheme === null) body.removeAttribute(themeAttribute)
    else body.setAttribute(themeAttribute, previousTheme)
  })
  const settingsPageId = settings.slot.id ?? 'dsws-settings'
  const tab: PanelTab = {
    id: panelId,
    get title() { return label() },
    label: title ? (state) => <ReactDeckSlot ctx={ctx} component={title.component} session={state.session} style={{ display: 'inline-flex' }} /> : undefined,
    closable: 'compact',
    fallback: true,
  }

  ctx.add(Panel, {
    id: panelId,
    region: 'side',
    mobile: { get title() { return label() }, icon: 'dot-grid', order: 40, kind: 'menu' },
    list: ({ open, session }) => localDeckSession(session) && open.includes(panelId) ? [tab] : [],
    render: (props) => (
      <Show when={localDeckSession(props.session)}>
        {(session) => <ReactDeckSlot ctx={ctx} component={details.component} session={session()} style={{ height: '100%', 'min-height': 0 }} />}
      </Show>
    ),
  })
  ctx.add(Command, (): Command => ({
    id: 'open', title: label(), enabled: !!current(), section: 'session', slash: { name: 'matt-skills' },
    run: () => { if (current()) openPanel() },
  }))
  // V2 没有自定义工具回执插槽。命令面板仍可打开原版工具视图。
  if (runPanel) ctx.add(Command, (): Command => ({
    id: 'controls',
    title: ctx.locale.locale().split('-')[0] === 'zh' ? `${label()}：快捷入口` : `${label()}: Quick actions`,
    enabled: !!current(),
    section: 'session',
    run: () => {
      if (!current()) return
      ctx.dialogs.open(() => (
        <ctx.ui.Dialog title={label()}>
          <Show when={current()}>
            {(session) => <ReactDeckSlot ctx={ctx} component={runPanel.component} session={session()} />}
          </Show>
        </ctx.ui.Dialog>
      ))
    },
  }))
  ctx.add(MenuItem, (): MenuItem | undefined => {
    const session = current()
    if (!session) return undefined
    return {
      id: 'open', menu: 'session.panel', title: label(), icon: 'dot-grid',
      opened: ctx.layout.state(panelKey, session) !== 'closed',
      run: () => openPanel(session),
    }
  })
  // 暂时不展示聊天栏按钮。原版状态组件继续处理当前会话的建议和草稿。
  ctx.add(Slot, {
    at: 'session.header',
    render: (input) => (
      <Show when={input.active && localDeckSession(input.session)}>
        {(session) => <div hidden><ReactDeckSlot ctx={ctx} component={status.component} session={session()} composer /></div>}
      </Show>
    ),
  })
  ctx.add(SettingsPage, (): SettingsPage => ({
    id: settingsPageId,
    title: label(),
    icon: 'dot-grid',
    render: () => {
      const [header, setHeader] = createSignal<HTMLDivElement>()
      const settingsText = locale.bind('dsws')
      return (
        <ctx.ui.SettingsLayout title={label()} description={settingsText('cfg.sub')} actions={<div ref={setHeader} />}>
          <ReactDeckSlot ctx={ctx} component={settings.component} session={current()} settingsHeader={header()} />
        </ctx.ui.SettingsLayout>
      )
    },
  }))
}
