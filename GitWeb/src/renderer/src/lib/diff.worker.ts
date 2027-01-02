import { buildDiff, packDiff } from './diffModel'

const scope = self as unknown as {
  addEventListener(type: 'message', listener: (event: MessageEvent<Parameters<typeof buildDiff>>) => void): void
  postMessage(message: ReturnType<typeof packDiff>, transfer: Transferable[]): void
}

scope.addEventListener('message', ({ data }) => {
  scope.postMessage(packDiff(buildDiff(...data)), [])
})
