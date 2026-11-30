import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { Plugin, Skill } from '@opencode/plugin'
import { parse } from 'yaml'
import { MATT_SKILL_PROBE_NAMES } from '../../src/shared/matt-skills.ts'
import { createDeckHost } from './deck-host.ts'
import { deckSessionsById } from './deck-events.ts'
import { registerDeckTools } from './deck-tools.ts'
import { DeckNaming } from './deck-naming-rpc.ts'

type SkillFrontmatter = {
  name?: unknown
  description?: unknown
  'disable-model-invocation'?: unknown
  metadata?: { 'opencode/autoinvoke'?: unknown }
}

// 使用随包原文的绝对路径，让 OpenCode 能继续读取同目录下的参考资料。
async function readBundledSkill(id: string) {
  const path = fileURLToPath(new URL(`../../package/bundled-skills/${id}/SKILL.md`, import.meta.url))
  const raw = await readFile(path, 'utf8')
  const frontmatter = raw.match(/^\uFEFF?---[^\S\r\n]*\r?\n([\s\S]*?)\r?\n---[^\S\r\n]*(?:\r?\n|$)/)
  if (!frontmatter) throw new Error(`随包技能 ${id} 的 SKILL.md 缺少 YAML 元数据`)

  const fields: SkillFrontmatter | undefined = parse(frontmatter[1])
  if (typeof fields?.name !== 'string' || typeof fields.description !== 'string') {
    throw new Error(`随包技能 ${id} 的 SKILL.md 必须提供 name 和 description`)
  }

  const autoinvoke = fields.metadata?.['opencode/autoinvoke']
  return {
    id: Skill.ID.make(id),
    name: Skill.Name.make(fields.name),
    description: fields.description,
    path: Skill.Info.fields.path.make(path),
    content: raw.slice(frontmatter[0].length).trim(),
    autoinvoke: typeof autoinvoke === 'boolean' ? autoinvoke : fields['disable-model-invocation'] !== true,
  }
}

export default Plugin.define({
  id: 'mattpocock-skills-deck',
  async setup(ctx) {
    const skills = await Promise.all(MATT_SKILL_PROBE_NAMES.map(readBundledSkill))
    await ctx.skill.transform((editor) => {
      // 同名技能可能来自用户或项目，保留 OpenCode 已选出的定义。
      for (const skill of skills) {
        if (!editor.get(skill.id)) editor.add(skill)
      }
    })
    const events = new AbortController()
    const running = new Set<string>()
    const host = createDeckHost({
      getRunningSessions: () => deckSessionsById(ctx.session, [...running], events.signal),
      async getSkill(name, cwd) {
        const { data } = await ctx.skill.list(cwd ? { location: { directory: cwd } } : undefined)
        return data.find((skill) => skill.id === name)
      },
    })
    const naming = await ctx.rpc.register(DeckNaming, {
      async summarize({ sessionID, prompt, model }, { signal }) {
        const session = await ctx.session.get({ sessionID }, { signal })
        if (path.relative(ctx.location.directory, session.location.directory) !== '') {
          throw new Error('Deck 摘要需要在会话所属的工作区调用。')
        }
        const result = await ctx.experimental.generate.text({ prompt, model }, { signal })
        return { text: result.text }
      },
    })
    try {
      await registerDeckTools(ctx, host)
    } catch (error) {
      events.abort()
      host.dispose()
      throw error
    }
    async function watchRunningSessions() {
      for await (const { data } of ctx.event.subscribe({ types: ['session.status'], signal: events.signal })) {
        if (data.status.type === 'idle') running.delete(data.sessionID)
        else running.add(data.sessionID)
      }
    }
    void watchRunningSessions().catch(() => { running.clear() })
    return async () => { events.abort(); host.dispose(); await naming.dispose() }
  },
})
