import { lazy, Suspense, type ComponentProps } from 'react'
import { FileDiff } from 'lucide-react'
import { useT } from '../lib/i18n'
import EmptyState from './EmptyState'
import PreviewLoading from './preview/PreviewLoading'

const DiffContent = lazy(() => import('./DiffContent'))
const FileContent = lazy(() => import('./preview/FilePreviewer'))

export function FilePreviewer(props: ComponentProps<typeof FileContent>): JSX.Element {
  const { topBar } = useT()
  return (
    <Suspense fallback={<PreviewLoading label={topBar.loadingFile} />}>
      <FileContent {...props} />
    </Suspense>
  )
}

export default function DiffViewer(props: ComponentProps<typeof DiffContent>): JSX.Element {
  const { ui, topBar } = useT()
  if (!props.raw && !props.binary && !props.diffText && props.oldContent == null && props.newContent == null) {
    return <EmptyState icon={FileDiff} title={ui.selectFileForDiff} hint={ui.selectFileForDiffHint} className="h-full justify-center p-6" />
  }
  return (
    <Suspense fallback={<PreviewLoading label={topBar.loadingFile} />}>
      <DiffContent {...props} />
    </Suspense>
  )
}
