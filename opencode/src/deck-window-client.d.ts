declare module 'virtual:deck-client' {
  export default function createDeckClient(
    require: (name: string) => unknown,
    timers: Pick<Window, 'setTimeout' | 'clearTimeout' | 'setInterval' | 'clearInterval'>,
  ): {
    apply(context: unknown): void
  }
}
