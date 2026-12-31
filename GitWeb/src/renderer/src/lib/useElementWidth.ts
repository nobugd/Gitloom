import { useElementSize } from './useElementSize'

export function useElementWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const [ref, size] = useElementSize<T>()
  return [ref, size.width]
}
