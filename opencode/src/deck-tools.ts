import { lstat, readFile, realpath, stat } from 'node:fs/promises'
import { dirname, isAbsolute, join, relative, sep } from 'node:path'
import type { Plugin } from '@opencode/plugin'
import type { createDeckHost } from './deck-host.ts'

type Host = ReturnType<typeof createDeckHost>
type OpenCodeTool = Awaited<ReturnType<Plugin.Context['tool']['list']>>[number]
type ToolCall = Parameters<OpenCodeTool['execute']>[1]
type DeckResult = { status: string; text: string; reason?: string; data?: unknown }
type DeckDefinition = { name: string; description: string; parameters: OpenCodeTool['input'] }
type ConfigParseResult = { ok: true; readonly: boolean } | { ok: false; reason: string }
type DeckSwitches = { known: boolean; offKeys: string[] }

// 原版 DSH 的构建产物不带类型声明；这里只声明 OpenCode 要用的那部分契约。
function importDeck<T>(path: string): Promise<T> {
  return import(new URL(`../../package/${path}`, import.meta.url).href)
}

async function loadDeckContracts() {
  const [assembly, table, options, writeEvents, root, config, layout, suggestions, toolGate] = await Promise.all([
    importDeck<{ DECK_TOOL_FACTORIES: readonly unknown[] }>('deck/registration/host-assemble.js'),
    importDeck<{
      createDeckTools(factories: readonly unknown[]): { definitions: DeckDefinition[]; missing: string[] }
    }>('deck/rules/tool-table.js'),
    importDeck<{
      deckAgentOutputSchemaRaw(): {
        schema: OpenCodeTool['output']
        render(args: unknown, value: DeckResult): { type: 'text'; text: string }[]
      }
      probeDefinition: DeckDefinition
    }>('deck/registration/register-options.js'),
    importDeck<{ isDeckWriteTool(name: string): boolean }>('refresh/kernel/write-event-detection.js'),
    importDeck<{
      resolveWorkspaceRoot(cwd: string, deps: { getFs(): { lstat: typeof lstat; realpath: typeof realpath } }): Promise<{ root: string }>
    }>('lib/workspaceKey.js'),
    importDeck<{
      WORKSPACE_YAML_REL: string
      WORKSPACE_JSON_REL: string
      WORKSPACE_TRACKER_DOC_REL: string
      MAX_WORKSPACE_FILE_CHARS: number
      parseWorkspaceText(text: string, layouts: readonly string[]): ConfigParseResult
    }>('shared/config-store/workspace.js'),
    importDeck<{ DOC_LAYOUT_VALUES: readonly string[] }>('shared/doc-layout/layouts.js'),
    importDeck<{
      createSuggestNextSteps(): { definition: DeckDefinition; run(exec: unknown, args: unknown): Promise<DeckResult> }
    }>('deck/tools/suggest-next-steps.js'),
    importDeck<{
      deckSwitchesOf(value: unknown): DeckSwitches
      shouldGateAgent(cwd: string, switches: DeckSwitches, deps: { canonicalKey(cwd: string): string | Promise<string> }): Promise<boolean>
    }>('lib/deckToolGate.js'),
  ])
  // 只取原版工具定义；模型调用一律通过真正的原版宿主执行。
  const { definitions, missing } = table.createDeckTools(assembly.DECK_TOOL_FACTORIES)
  if (missing.length) throw new Error(`原版 Deck 工具定义不完整：${missing.join('、')}`)
  return { definitions, options, writeEvents, root, config, layout, suggestions, toolGate }
}

type DeckContracts = Awaited<ReturnType<typeof loadDeckContracts>>

function unsupported(reason: string, text: string): DeckResult {
  return { status: 'unsupported', reason, text }
}

function isDeckResult(value: unknown): value is DeckResult {
  const result = value as Partial<DeckResult> | null | undefined
  return typeof result?.status === 'string' && typeof result.text === 'string'
}

async function fileStat(path: string) {
  try {
    return await stat(path)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
    throw error
  }
}

// 当前 YAML 优先；旧 JSON 只在已解析出的工作区根目录读，不参与判定根目录。
async function checkWorkspace(root: string, { config, layout }: DeckContracts): Promise<DeckResult | undefined> {
  try {
    let configName = config.WORKSPACE_YAML_REL
    let entry = await fileStat(join(root, configName))
    if (!entry) {
      configName = config.WORKSPACE_JSON_REL
      entry = await fileStat(join(root, configName))
    }
    if (entry) {
      if (!entry.isFile() || entry.size > config.MAX_WORKSPACE_FILE_CHARS * 4) {
        return unsupported('workspace-config-invalid', `工作区的 ${configName} 不是可读取的普通配置文件。`)
      }
      const parsed = config.parseWorkspaceText(await readFile(join(root, configName), 'utf8'), layout.DOC_LAYOUT_VALUES)
      if (!parsed.ok) return unsupported('workspace-config-invalid', `工作区的 ${configName} 有误（${parsed.reason}）。`)
      if (parsed.readonly) return unsupported('workspace-config-newer', `工作区的 ${configName} 版本较新，请先升级 Deck。`)
    }

    const trackerDoc = await fileStat(join(root, config.WORKSPACE_TRACKER_DOC_REL))
    if (!trackerDoc?.isFile()) {
      return unsupported('workspace-not-initialized', `工作区还未初始化：缺少 ${config.WORKSPACE_TRACKER_DOC_REL}。请先按 Deck 的工作区初始化流程配置工单后端。`)
    }
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    return unsupported('workspace-config-unreadable', `无法读取工作区的 Deck 配置${code ? `（${code}）` : ''}。`)
  }
}

function contains(directory: string, target: string) {
  const part = relative(directory, target)
  return part !== '..' && !part.startsWith(`..${sep}`) && !isAbsolute(part)
}

async function assertPermission(ctx: Plugin.Context, call: ToolCall, name: string, resource: string) {
  await ctx.permission.assert({
    sessionID: call.sessionID,
    agent: call.agent,
    source: { type: 'tool', messageID: call.messageID, id: call.id },
    action: name,
    resources: [resource],
    save: [resource],
  })
}

/** 注册原版工具名、参数和回执；会话身份和目录由 OpenCode 查得，参数不能替换它们。 */
export async function registerDeckTools(ctx: Plugin.Context, host: Host) {
  const contracts = await loadDeckContracts()
  const { schema, render } = contracts.options.deckAgentOutputSchemaRaw()
  const probe = contracts.options.probeDefinition
  const suggestions = contracts.suggestions.createSuggestNextSteps()
  const gate = contracts.toolGate
  const resolveRoot = (cwd: string) => contracts.root.resolveWorkspaceRoot(cwd, { getFs: () => ({ lstat, realpath }) })
  const deckDisabled = unsupported('deck-disabled', '此工作区已关闭 MattSkillsDeck。可通过聊天栏的 Deck 胶囊或设置重新开启。')

  // OpenCode 的工具清单对所有会话共用，按实际调用的会话检查工作区开关。
  async function isDisabled(cwd: string, canonicalKey: (cwd: string) => string | Promise<string>) {
    const settings = await host.call('getSettings')
    if (!settings.ok) return false
    const result = settings.value as { ok?: boolean; value?: unknown } | undefined
    return result?.ok === true && await gate.shouldGateAgent(cwd, gate.deckSwitchesOf(result.value), { canonicalKey })
  }

  // OpenCode 向模型发送内容时优先用 content，必须把三态和原版明细一起放进去。
  function reply(args: unknown, value: DeckResult) {
    return { output: value, content: [{ type: 'text' as const, text: `Deck status: ${value.status}` }, ...render(args, value)] }
  }

  return ctx.tool.transform((editor) => {
    if (!editor.get(suggestions.definition.name)) editor.add({
      name: suggestions.definition.name,
      description: suggestions.definition.description,
      input: suggestions.definition.parameters,
      output: schema,
      options: { codemode: false },
      async execute(args, call) {
        const session = await ctx.session.get({ sessionID: call.sessionID }, { signal: call.signal })
        const cwd = session.location.directory
        if (await isDisabled(cwd, async (path) => (await resolveRoot(path)).root)) return reply(args, deckDisabled)
        await assertPermission(ctx, call, suggestions.definition.name, cwd)
        return reply(args, await suggestions.run({ callId: call.id, signal: call.signal, session: { id: call.sessionID, header: { cwd } } }, args))
      },
    })
    for (const definition of [...contracts.definitions, probe]) {
      const name = definition.name
      const isProbe = name === probe.name
      const isWrite = contracts.writeEvents.isDeckWriteTool(name)
      editor.add({
        name,
        description: isProbe ? '检查当前 OpenCode 会话的 Deck 工具与工作区配置。此检查不访问工单后端。' : definition.description,
        input: definition.parameters,
        output: schema,
        options: { codemode: false },
        async execute(args, call) {
          const session = await ctx.session.get({ sessionID: call.sessionID }, { signal: call.signal })
          const cwd = session.location.directory
          if (!isAbsolute(cwd)) {
            return reply(args, unsupported('no-session-context', '当前会话没有可用的本机工作目录。'))
          }

          const { root } = await resolveRoot(cwd)
          // 关闭的工作区必须在权限询问和写入检查之前短路；全局注册的工具清单不能让它重新弹出授权。
          if (await isDisabled(cwd, () => root)) return reply(args, deckDisabled)
          // 上溯可能命中 OpenCode 当前检出目录以外的工作区，仍需按 OpenCode 的目录权限判断。
          const checkout = ctx.location.directory === cwd ? ctx.location.project.directory : cwd
          if (!contains(cwd, root) && (dirname(checkout) === checkout || !contains(checkout, root))) {
            await assertPermission(ctx, call, 'external_directory', join(root, '*'))
          }
          await assertPermission(ctx, call, name, root)
          // 本地 Markdown 后端也会改文件；同时服从 plan 等 agent 已有的 edit 限制。
          if (isWrite) await assertPermission(ctx, call, 'edit', root)
          call.signal.throwIfAborted()
          let value = await checkWorkspace(root, contracts)
          if (isProbe) {
            const diagnostic = {
              status: value?.status ?? 'ok',
              text: value?.text ?? 'Deck 工具已注册，当前工作区的配置检查通过。',
              ...(value?.reason ? { reason: value.reason } : {}),
              data: { tools: contracts.definitions.map((tool) => tool.name) },
            }
            return reply(args, diagnostic)
          }
          if (!value) {
            call.signal.throwIfAborted()
            try {
              const result = await host.call('deckExec', { tool: name, args, session: { cwd, sessionId: call.sessionID } })
              if (result.ok && isDeckResult(result.value)) {
                value = result.value
              } else {
                const problem = result.ok ? '原版 Deck 返回了无法识别的回执。' : result.error.message
                value = unsupported('backend-threw', problem)
              }
            } catch (error) {
              value = unsupported('backend-threw', error instanceof Error ? error.message : '无法调用原版 Deck。')
            }
            if (isWrite && value.reason === 'backend-threw') {
              value = { ...value, text: `${value.text}\n写入是否生效尚未确认，请先读回再决定是否重试。` }
            }
          }
          const result = reply(args, value)
          if (!isWrite || !/^(ok|partial)$/.test(value.status)) return result
          const data = value.data as { ticket?: { key?: unknown }; mapKey?: unknown } | undefined
          const createdKey = name === 'deck_issue_create' ? data?.ticket?.key : name === 'deck_map_plan_create' ? data?.mapKey : undefined
          const title = (args as { title?: unknown } | undefined)?.title
          if (typeof createdKey === 'string' && typeof title === 'string') {
            return { ...result, metadata: { deckWrite: true, deckCreated: { key: createdKey, title } } }
          }
          return { ...result, metadata: { deckWrite: true } }
        },
      })
    }
  })
}
