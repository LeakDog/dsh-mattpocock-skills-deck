import { Command, ComposerPill, MenuItem, Panel, SettingsPage, Slot, Style, type Context, type MountedSession, type PanelTab } from '@opencode/plugin/gui'
import * as React from 'react'
import * as ReactDOM from 'react-dom'
import { createRoot } from 'react-dom/client'
import { createEffect, createMemo, createSignal, onCleanup, Show, type JSX } from 'solid-js'
import createDeckClient from 'virtual:deck-client'
import { deckCapsuleStyle } from './deck-capsule-style'
import { isConfirmedDeckWrite } from './deck-events'
import { DeckIpc } from './deck-ipc'
import { ForkUpdateButton } from './deck-update-entry'
import { createDeckSessionServices, deckDraftWriter, localDeckSession, type DeckSessionsSnapshot } from './deck-window-sessions'

interface DeckProps {
  readonly sessionId?: string
  readonly session?: { id: string; cwd: string }
  readonly inputActions?: { setDraft(text: string): void }
  readonly hasStatusBar?: boolean
  readonly composerExpanded?: boolean
  readonly onCapsuleCollapse?: () => void
  readonly language?: string
  readonly settingsHeader?: HTMLElement
  readonly onDeckClosedChange?: (closed: boolean | undefined) => void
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
  readonly capsuleExpanded?: boolean
  readonly onCapsuleCollapse?: () => void
  readonly onDeckClosedChange?: (closed: boolean | undefined) => void
}) {
  let home!: HTMLDivElement
  const movable = props.composer ? document.createElement('div') : undefined
  movable?.setAttribute('data-deck-opencode', '')
  movable?.setAttribute('data-deck-capsule-modules', '')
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
    const composerExpanded = props.composer ? !!props.capsuleExpanded : undefined
    root ??= createRoot(movable ?? home)
    // 向 React 传入语言，让它在保留当前视图状态的同时重新翻译内容。
    root.render(React.createElement(props.component, {
      ...sessionProps(), key, language, settingsHeader: props.settingsHeader, onDeckClosedChange: props.onDeckClosedChange,
      composerExpanded, onCapsuleCollapse: props.onCapsuleCollapse,
    }))
  })
  // SDK 只给胶囊按钮和弹出菜单，没有行内自定义插槽。在原生胶囊确认挂载后，将同一个 React 根接到其所在行。
  if (movable) createEffect(() => {
    home.append(movable)
    if (!props.capsuleExpanded) return
    let lane: Element | undefined
    const fitCapsules = () => {
      if (!lane || movable.parentElement !== lane) return
      const bar = movable.querySelector('[data-log="status.capsule"]')
      if (!bar) return
      const setTextWidth = (width?: number) => {
        movable.toggleAttribute('data-deck-capsule-icons-only', width === 0)
        movable.toggleAttribute('data-deck-capsule-short-text', width !== undefined && width > 0)
        if (width) movable.style.setProperty('--deck-capsule-text-width', `${width}px`)
        else movable.style.removeProperty('--deck-capsule-text-width')
      }
      // 临时按展开状态读尺寸。自动收起不修改用户的展开状态，空间回来时可以直接恢复。
      movable.removeAttribute('data-deck-capsule-auto-folded')
      movable.style.removeProperty('--deck-capsule-center-offset')
      const space = movable.getBoundingClientRect()
      const available = space.width
      const tiles = Array.from(bar.children).filter(child => child.getClientRects().length)
      if (!tiles.length) return
      const tileBounds = () => {
        const boxes = tiles.map(tile => tile.getBoundingClientRect())
        const left = Math.min(...boxes.map(box => box.left))
        const right = Math.max(...boxes.map(box => box.right))
        return { left, width: right - left }
      }
      setTextWidth()
      const full = tileBounds()
      let group = full
      if (full.width > available) {
        setTextWidth(0)
        if (tileBounds().width > available) {
          movable.setAttribute('data-deck-capsule-auto-folded', '')
          movable.inert = true
          return
        }
        // 少于一个字号的空间连省略号都放不下，直接保留图标。
        let fitted = 0
        let low = Math.ceil(parseFloat(getComputedStyle(bar).fontSize))
        let high = Math.ceil(full.width)
        while (low <= high) {
          const width = Math.floor((low + high) / 2)
          setTextWidth(width)
          if (tileBounds().width <= available) { fitted = width; low = width + 1 }
          else high = width - 1
        }
        setTextWidth(fitted)
        group = tileBounds()
      }
      movable.inert = false
      // 优先对齐输入框中心。只有胶囊会碰到两侧时，才移到同排空间容许的最近位置。
      const composer = lane.getBoundingClientRect()
      const desiredLeft = (composer.left + composer.right - group.width) / 2
      const fittedLeft = Math.max(space.left, Math.min(desiredLeft, space.right - group.width))
      const offset = fittedLeft - group.left
      movable.style.setProperty('--deck-capsule-center-offset', `${offset}px`)
    }
    let frame: number | undefined
    const scheduleFit = () => { frame ??= requestAnimationFrame(() => { frame = undefined; fitCapsules() }) }
    const sizes = new ResizeObserver(scheduleFit)
    const attach = () => {
      const target = document.querySelector('[data-slot="session-plugin-pill"][aria-label="MattSkillsDeck"]')?.closest('[data-component="session-composer-lane"]')
      if (!target || (target === lane && movable.parentElement === target)) return
      lane = target
      lane.append(movable)
      sizes.disconnect()
      sizes.observe(lane)
      for (const child of lane.children) if (child !== movable) sizes.observe(child)
      scheduleFit()
    }
    const observer = new MutationObserver((changes) => {
      attach()
      let layoutChanged = false
      for (const change of changes) {
        // 收起时两侧有宽度上限；内容变短但外框未变时，也要重算能否展开。
        if (lane?.contains(change.target)) layoutChanged = true
        if (change.target !== lane) continue
        for (const child of change.removedNodes) if (child instanceof Element) sizes.unobserve(child)
        for (const child of change.addedNodes) if (child instanceof Element && child !== movable && child.parentElement === lane) sizes.observe(child)
      }
      if (layoutChanged) scheduleFit()
    })
    observer.observe(document.body, { childList: true, characterData: true, subtree: true })
    attach()
    onCleanup(() => {
      observer.disconnect()
      sizes.disconnect()
      if (frame !== undefined) cancelAnimationFrame(frame)
      movable.removeAttribute('data-deck-capsule-auto-folded')
      movable.removeAttribute('data-deck-capsule-icons-only')
      movable.removeAttribute('data-deck-capsule-short-text')
      movable.style.removeProperty('--deck-capsule-text-width')
      movable.style.removeProperty('--deck-capsule-center-offset')
      movable.inert = false
    })
  })
  onCleanup(() => { root?.unmount(); movable?.remove() })
  return <div ref={home} hidden={props.composer} data-deck-opencode={movable ? undefined : ''} style={props.style} />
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
  const [expandedVisit, setExpandedVisit] = createSignal<object>()
  const [deckClosed, setDeckClosed] = createSignal<{ session: MountedSession; closed: boolean | undefined }>()
  const [pendingPanel, setPendingPanel] = createSignal<MountedSession>()
  const sameRoute = (a: MountedSession | undefined, b: MountedSession) => a?.key === b.key && a.directory === b.directory
  const closedFor = (session: MountedSession) => {
    const status = deckClosed()
    return status && sameRoute(status.session, session) ? status.closed : undefined
  }
  createEffect(() => {
    const pending = pendingPanel()
    if (!pending) return
    const active = current()
    if (!sameRoute(active, pending)) {
      setPendingPanel(undefined)
      return
    }
    if (closedFor(pending) !== false) return
    setPendingPanel(undefined)
    ctx.layout.open(panelKey, pending)
  })

  const openPanel = (session = current()) => {
    if (!session) throw new Error('Deck 需要一个本机 OpenCode 会话')
    if (closedFor(session)) {
      setPendingPanel(session)
      return
    }
    ctx.layout.open(panelKey, session)
  }
  const routeFor = (id: string, cwd: string) => {
    // 原版界面可能还在处理上一个会话的回调，不能顺手打开当前会话的面板。
    const session = current()
    if (session?.id !== id || session.directory !== cwd) throw new Error('Deck 操作的会话已离开当前路由')
    return session
  }
  const connection = {
    rpc: {
      async call(_channel: string, _endpoint: string, { method, payload }: DeckRpcCall): Promise<DeckRpcReply> {
        const reply = await ipc.call({ endpoint: method, payload }, { signal: ctx.signal }) as DeckRpcReply
        if (method === 'cwd' && payload && typeof payload === 'object' && 'sessionId' in payload && typeof payload.sessionId === 'string') {
          // 宿主能同时带回规范工作区根，胶囊开关不必等工单快照。对于未落盘的会话保留 SDK 目录回退。
          if (!reply.ok || !(reply.value as { ok?: boolean } | undefined)?.ok) {
            const cwd = sessions.get(payload.sessionId)?.cwd
            if (cwd) return { ok: true, value: { ok: true, cwd } }
          }
        }
        return reply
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
    sidebarRight: {
      openTab: () => openPanel(),
      openTabIn: (id: string, _kind: string, options: { cwd: string }) => openPanel(routeFor(id, options.cwd)),
    },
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
  ctx.add(Style, deckCapsuleStyle)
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
    list: ({ open, session }) => localDeckSession(session) && !closedFor(session) && open.includes(panelId) ? [tab] : [],
    render: (props) => (
      <Show when={localDeckSession(props.session)}>
        {(session) => <ReactDeckSlot ctx={ctx} component={details.component} session={session()} style={{ height: '100%', 'min-height': 0 }} />}
      </Show>
    ),
  })
  ctx.add(Command, (): Command => {
    const session = current()
    return {
      id: 'open', title: label(), enabled: !!session && !closedFor(session), section: 'session', slash: { name: 'matt-skills' },
      run: () => { const active = current(); if (active && !closedFor(active)) openPanel(active) },
    }
  })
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
    if (!session || closedFor(session)) return undefined
    return {
      id: 'open', menu: 'session.panel', title: label(), icon: 'dot-grid',
      opened: ctx.layout.state(panelKey, session) !== 'closed',
      run: () => openPanel(session),
    }
  })
  ctx.add(ComposerPill, {
    id: 'deck',
    order: -10,
    show(input) {
      const session = input.session
      // 工作区未识别前，不能写入原版胶囊的工作区级开关。
      if (!localDeckSession(session) || !sameRoute(current(), session) || closedFor(session) === undefined) return
      return {
        label: 'MattSkills', title: 'MattSkillsDeck', icon: 'dot-grid',
        run: () => setExpandedVisit(expandedVisit() === session.visit ? undefined : session.visit),
      }
    },
  })
  ctx.add(Slot, {
    at: 'session.header',
    render: (input) => (
      <Show when={input.active && localDeckSession(input.session)}>
        {(session) => <ReactDeckSlot ctx={ctx} component={status.component} session={session()} composer
          capsuleExpanded={expandedVisit() === session().visit}
          onCapsuleCollapse={() => setExpandedVisit(undefined)}
          onDeckClosedChange={(closed) => {
            const routed = session()
            if (!sameRoute(current(), routed)) return
            setDeckClosed({ session: routed, closed })
            if (closed) {
              setExpandedVisit(undefined)
              if (ctx.layout.state(panelKey, routed) !== 'closed') ctx.layout.close(panelKey, routed)
            }
          }}
        />}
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
        <ctx.ui.SettingsLayout title={label()} description={settingsText('cfg.sub')} actions={
          <div style={{ display: 'flex', 'align-items': 'center', gap: '4px', 'flex-wrap': 'wrap' }}>
            <ForkUpdateButton ctx={ctx} />
            <div ref={setHeader} />
          </div>
        }>
          <Show when={header()}>
            {(actions) => <ReactDeckSlot ctx={ctx} component={settings.component} session={current()} settingsHeader={actions()} />}
          </Show>
        </ctx.ui.SettingsLayout>
      )
    },
  }))
}
