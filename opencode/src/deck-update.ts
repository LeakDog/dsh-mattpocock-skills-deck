export const forkRepository = 'LeakDog/dsh-mattpocock-skills-deck'
export const forkCommitsUrl = `https://github.com/${forkRepository}/commits/main`

export async function checkForkUpdate(revision: string, signal: AbortSignal) {
  if (!/^[a-f0-9]{40}$/.test(revision)) return 'unknown-build'

  const response = await fetch(`https://api.github.com/repos/${forkRepository}/compare/${revision}...main?per_page=1`, {
    headers: { Accept: 'application/vnd.github+json' },
    signal: AbortSignal.any([signal, AbortSignal.timeout(12_000)]),
  })
  if (!response.ok) throw new Error(`GitHub HTTP ${response.status}`)

  const result: { status?: unknown } = await response.json()
  switch (result.status) {
    case 'identical': return 'current'
    case 'ahead': return 'available'
    case 'behind': return 'local-ahead'
    case 'diverged': return 'diverged'
    default: throw new Error('Unexpected GitHub comparison result.')
  }
}
