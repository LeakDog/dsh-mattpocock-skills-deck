import type { Context } from '@opencode/plugin/gui'
import { createSignal, onCleanup } from 'solid-js'
import { DeckIpc } from './deck-ipc'
import { forkCommitsUrl, type checkForkUpdate } from './deck-update'

type CheckState = Awaited<ReturnType<typeof checkForkUpdate>> | 'loading' | 'failed'

const messages = {
  en: {
    title: 'Check for updates',
    commits: 'View Fork main',
    loading: 'Comparing this build with the Fork’s main branch…',
    current: 'This build is up to date.',
    available: 'The Fork has newer commits. Update your checkout and rebuild the local plugin.',
    'local-ahead': 'This build is ahead of the Fork’s main branch.',
    diverged: 'This build and the Fork’s main branch have diverged. Review the commits before updating.',
    'unknown-build': 'This build has no Git revision to compare. Rebuild from a Git checkout of the Fork.',
    failed: 'Could not compare this build with the Fork on GitHub.',
  },
  zh: {
    title: '检查更新',
    commits: '查看 Fork 主分支',
    loading: '正在比较当前构建与 Fork 的主分支…',
    current: '当前构建已是最新。',
    available: 'Fork 有新提交。请更新本地源码后重新构建插件。',
    'local-ahead': '当前构建比 Fork 的主分支更新。',
    diverged: '当前构建与 Fork 的主分支已分叉。请先核对提交记录。',
    'unknown-build': '当前构建没有可供比较的 Git 提交。请从 Fork 的 Git 工作树重新构建。',
    failed: '无法在 GitHub 上比较当前构建与 Fork。',
  },
}

function updateText(ctx: Context) {
  return ctx.locale.locale().split('-')[0] === 'zh' ? messages.zh : messages.en
}

function ForkUpdateDialog({ ctx }: { ctx: Context }) {
  const [state, setState] = createSignal<CheckState>('loading')
  const abort = new AbortController()
  const signal = AbortSignal.any([abort.signal, ctx.signal])
  onCleanup(() => abort.abort())
  void ctx.main(DeckIpc).checkForkUpdate({ signal }).then(setState, () => {
    if (!signal.aborted) setState('failed')
  })

  return (
    <ctx.ui.Dialog title={updateText(ctx).title} footer={
      <ctx.ui.Button onClick={() => ctx.system.openExternal(forkCommitsUrl)}>{updateText(ctx).commits}</ctx.ui.Button>
    }>
      <p role="status">{updateText(ctx)[state()]}</p>
    </ctx.ui.Dialog>
  )
}

export function ForkUpdateButton({ ctx }: { ctx: Context }) {
  return (
    <ctx.ui.Button size="small" variant="ghost-muted" onClick={() => ctx.dialogs.open(() => <ForkUpdateDialog ctx={ctx} />)}>
      {updateText(ctx).title}
    </ctx.ui.Button>
  )
}
