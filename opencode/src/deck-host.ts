import { Buffer } from 'node:buffer'
import { spawn, type ChildProcess } from 'node:child_process'
import { constants, type MakeDirectoryOptions, type RmOptions } from 'node:fs'
import * as fs from 'node:fs/promises'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import type { Readable } from 'node:stream'

export type DeckReply = { ok: true; value?: unknown } | { ok: false; error: { message: string } }

type NativePath = (target: string) => Promise<{ ok: boolean; error?: string }>
type HostListener = (...values: unknown[]) => void

export interface DeckSessionInfo {
  cwd: string
  title?: string
  parentID?: string
}

interface HostOptions {
  upstreamEntry?: string
  stateDirectory?: string
  getSkill?: (name: string, cwd?: string) => Promise<unknown>
  getSession?: (id: string) => Promise<DeckSessionInfo | undefined>
  getRunningSessions?: () => Promise<readonly ({ id: string } & DeckSessionInfo)[]>
  readSession?: (id: string) => Promise<{ events: unknown[] }>
  summarize?: (input: { sessionId: string; provider: string; model: string; system: string; messages: { content: { text: string }[] }[]; signal?: AbortSignal }) => Promise<string>
  onNamingChanged?: () => void
  openFolder?: NativePath
  openFile?: NativePath
}

interface DeckRoute {
  fetch(request: Request): Promise<Response>
}

interface SpawnOptions {
  argv: string[]
  cwd?: string
  env?: NodeJS.ProcessEnv
  stdio?: { stdin?: string; stdout?: { maxBytes?: number }; stderr?: { maxBytes?: number } }
}

function collect(stream: Readable | null, maxBytes = 8 * 1024 * 1024) {
  let output = ''
  let total = 0
  let lossy = false
  stream?.setEncoding('utf8').on('data', (chunk: string) => {
    total += Buffer.byteLength(chunk)
    if (total <= maxBytes) output += chunk
    else lossy = true
  })
  return {
    get total() { return total },
    readFrom(offset: number) {
      return { text: output.slice(offset), nextOffset: output.length, lossy, truncated: lossy }
    },
  }
}

/** 原版只传程序和参数数组；这里始终直接起进程，由原版负责超时和取消。 */
function createSubprocess(children: Set<ChildProcess>) {
  return {
    async resolveExecutable(name: string) {
      const windows = process.platform === 'win32'
      const names = windows && !path.extname(name) ? [`${name}.exe`, `${name}.com`] : [name]
      const directories = (process.env.PATH ?? '').split(path.delimiter).filter(path.isAbsolute)
      const candidates = path.isAbsolute(name) ? [name] : directories.flatMap((dir) => names.map((file) => path.join(dir, file)))
      for (const file of candidates) {
        try {
          await fs.access(file, windows ? constants.F_OK : constants.X_OK)
          if ((await fs.stat(file)).isFile()) return file
        } catch { /* 继续查 PATH 中的下一项。 */ }
      }
      return null
    },
    spawn({ argv, cwd, env, stdio }: SpawnOptions) {
      const child = spawn(argv[0], argv.slice(1), {
        cwd: cwd || undefined,
        windowsHide: true,
        shell: false,
        env: { ...process.env, ...env },
        stdio: [stdio?.stdin === 'pipe' ? 'pipe' : 'ignore', 'pipe', 'pipe'],
      })
      children.add(child)
      child.stdin?.on('error', () => {})
      const collected = {
        stdout: collect(child.stdout, stdio?.stdout?.maxBytes),
        stderr: collect(child.stderr, stdio?.stderr?.maxBytes),
      }
      const done = new Promise<{ exitCode: number | null; signal: NodeJS.Signals | null }>((resolve, reject) => {
        child.once('error', reject)
        child.once('close', (exitCode, signal) => { children.delete(child); resolve({ exitCode, signal }) })
      })
      // 有些原版入口起完就返回，不会读 done；其他调用方仍能收到原始失败。
      void done.catch(() => {})
      return {
        stdout: child.stdout, stderr: child.stderr, stdin: child.stdin,
        on: child.on.bind(child), terminate: () => { child.kill() }, done, collected,
      }
    },
  }
}

function createFileService(stateDirectory: string) {
  const oldCache = path.join(process.cwd(), '.dsh-mattskillsdeck-cache')
  function targetOf(target: string) {
    const relative = path.relative(oldCache, target)
    if (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)) {
      return path.join(stateDirectory, 'cache', relative)
    }
    return target
  }
  return {
    resolve: async (target: string, options?: { cwd?: string }) => path.resolve(options?.cwd || process.cwd(), target),
    readText: (target: string) => fs.readFile(targetOf(target), 'utf8'),
    async writeText(target: string, text: string) {
      const file = targetOf(target)
      await fs.mkdir(path.dirname(file), { recursive: true })
      await fs.writeFile(file, text, 'utf8')
    },
    listDir: (target: string) => fs.readdir(targetOf(target), { withFileTypes: true }),
    mkdir: (target: string, options?: MakeDirectoryOptions) => fs.mkdir(targetOf(target), { recursive: true, ...options }),
    stat: (target: string) => fs.stat(targetOf(target)),
    lstat: (target: string) => fs.lstat(targetOf(target)),
    realpath: (target: string) => fs.realpath(targetOf(target)),
    access: (target: string) => fs.access(targetOf(target)),
    rename: (from: string, to: string) => fs.rename(targetOf(from), targetOf(to)),
    unlink: (target: string) => fs.unlink(targetOf(target)),
    rm: (target: string, options?: RmOptions) => fs.rm(targetOf(target), options),
    async exists(target: string) {
      try { await fs.access(targetOf(target)); return true } catch { return false }
    },
  }
}

/** 在当前进程装配原版发布入口，原版 HTTP 信封只在内存里分发，不监听端口。 */
export function createDeckHost(options: HostOptions = {}) {
  const stateDirectory = options.stateDirectory ?? path.join(
    process.env.XDG_DATA_HOME || path.join(homedir(), '.local', 'share'), 'opencode', 'mattpocock-skills-deck',
  )
  const children = new Set<ChildProcess>()
  const cleanup = new Set<() => void>()
  const services = new Map<string, unknown>()
  const listeners = new Map<string, Set<HostListener>>()
  let runningSessions = new Map<string, { id: string; header: DeckSessionInfo & { origin?: 'subagent' } }>()
  let runningQuery: Promise<void> | undefined
  let disposed = false
  let route: DeckRoute | undefined
  let start: Promise<void> | undefined
  const ctx = {
    get: (name: string) => services.get(name),
    set: (name: string, value: unknown) => services.set(name, value),
    on(name: string, fn: HostListener) {
      const group = listeners.get(name) ?? new Set<HostListener>()
      group.add(fn)
      listeners.set(name, group)
      return () => { group.delete(fn) }
    },
    effect(activate: () => void | (() => void)) {
      if (disposed) return
      const dispose = activate()
      if (dispose) cleanup.add(dispose)
    },
  }

  async function boot() {
    const upstream = options.upstreamEntry ?? fileURLToPath(new URL('../../package/lib/index.js', import.meta.url))
    const load = createRequire(upstream)
    const host = load(upstream).default as { apply(context: typeof ctx): void }
    const platformModule = load('./platform/index.js') as { createPlatform(context: typeof ctx): Promise<object> }

    let register!: () => void
    const ready = new Promise<void>((resolve) => { register = resolve })
    services.set('connection', { fetch: { register(next: DeckRoute) {
      route = next
      register()
      return () => { if (route === next) route = undefined }
    } } })
    services.set('fs', createFileService(stateDirectory))
    services.set('subprocess', createSubprocess(children))
    services.set('deckHostEvents', {
      onTicketCreated: (listener: HostListener) => ctx.on('deck/ticket-created', listener),
      namingChanged: options.onNamingChanged,
    })
    services.set('timer', {
      timeout(fn: number | (() => void), delay?: number) {
        if (typeof fn === 'number') return new Promise<void>((resolve) => { setTimeout(resolve, fn).unref() })
        const id = setTimeout(() => { if (!disposed) fn() }, delay).unref()
        return () => clearTimeout(id)
      },
      interval(fn: () => void, delay: number) {
        const cancel = () => { clearInterval(id); cleanup.delete(cancel) }
        const id = setInterval(fn, delay).unref()
        cleanup.add(cancel)
        return cancel
      },
    })
    if (options.getSkill) services.set('skills', { get: (name: string, scope?: { cwd?: string }) => options.getSkill!(name, scope?.cwd) })
    services.set('sessions', { get: (id: string) => runningSessions.get(id), list: () => [...runningSessions.values()] })
    services.set('sessionTitle', { get: (session: { header: DeckSessionInfo }) => ({ title: session.header.title }) })
    services.set('agents', { list: () => [...runningSessions.keys()].map((id) => ({ id, status: 'running' })) })
    services.set('sessionQuery', {
      async filterSessions(filters: { values: string[] }[]) {
        const id = filters[0]?.values[0]
        const session = id && await options.getSession?.(id)
        return session ? [{ id, header: session }] : []
      },
      readSession: options.readSession,
    })
    if (options.summarize) services.set('llm', {
      async *stream(input: Parameters<NonNullable<HostOptions['summarize']>>[0]) {
        yield { type: 'text-delta', text: await options.summarize!(input) }
        yield { type: 'finish', reason: 'stop' }
      },
    })
    const platform = await platformModule.createPlatform(ctx)
    services.set('platform', {
      ...platform,
      getHome: async () => stateDirectory,
      ...(options.openFolder ? { openFolder: options.openFolder } : {}),
      ...(options.openFile ? { openFile: options.openFile } : {}),
    })
    if (disposed) throw new Error('Matt Skills Deck 已卸载。')
    host.apply(ctx)
    const signal = AbortSignal.timeout(10_000)
    await Promise.race([ready, new Promise<never>((_, reject) => {
      signal.addEventListener('abort', () => reject(new Error('原版 Deck 未注册调用入口。')), { once: true })
    })])
  }

  return {
    async call(endpoint: string, payload: unknown = {}): Promise<DeckReply> {
      if (disposed) throw new Error('Matt Skills Deck 已卸载。')
      await (start ??= boot())
      if (!route || disposed) throw new Error('Matt Skills Deck 的本地服务不可用。')
      if (options.getRunningSessions && (endpoint === 'snapshot' || endpoint === 'refresh' || endpoint === 'deckExec')) {
        runningQuery ??= options.getRunningSessions().then((sessions) => {
          runningSessions = new Map(sessions.map(({ id, ...header }) => [id, { id, header: { ...header, origin: header.parentID ? 'subagent' : undefined } }]))
        }).catch(() => { runningSessions.clear() }).finally(() => { runningQuery = undefined })
        await runningQuery
        if (!route || disposed) throw new Error('Matt Skills Deck 的本地服务不可用。')
      }
      const response = await route.fetch(new Request('http://localhost/api/dsws', {
        method: 'POST',
        body: JSON.stringify({
          type: 'client-request', rpcId: crypto.randomUUID(), method: 'dsws', payload: { method: endpoint, payload },
        }),
      }))
      const { result } = await response.json() as { result: DeckReply }
      return result
    },
    emit(name: 'session/event' | 'tools/result' | 'deck/ticket-created', ...values: unknown[]) {
      if (disposed) return
      for (const listener of listeners.get(name) ?? []) listener(...values)
    },
    dispose() {
      disposed = true
      route = undefined
      for (const dispose of [...cleanup].reverse()) dispose()
      cleanup.clear()
      listeners.clear()
      runningSessions.clear()
      for (const child of children) child.kill()
    },
  }
}
