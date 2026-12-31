import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, X } from 'lucide-react'
import { useFocusTrap } from '../lib/useFocusTrap'
import { useT } from '../lib/i18n'

interface ConfirmDialogProps {
  open: boolean
  title: string
  message?: string
  confirmLabel: string
  cancelLabel?: string
  danger?: boolean
  /** Header glyph for non-destructive prompts; danger prompts default to a warning triangle. */
  icon?: ReactNode
  confirmClassName?: string
  /** Extra detail between the message and the buttons (a file list, a note). */
  children?: ReactNode
  onConfirm: () => void
  onCancel: () => void
}

function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  danger = false,
  icon,
  confirmClassName,
  children,
  onConfirm,
  onCancel
}: ConfirmDialogProps): JSX.Element | null {
  const titleId = useId()
  const descId = useId()
  const common = useT().common
  const panelRef = useRef<HTMLDivElement>(null)
  const confirmRef = useRef<HTMLButtonElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)

  useFocusTrap(panelRef, open, { onEscape: onCancel, initialFocusRef: danger ? cancelRef : confirmRef })

  if (!open) return null

  const tile = danger
    ? 'border-danger-red/25 bg-danger-red-soft text-danger-red'
    : 'border-command-blue/25 bg-command-blue-soft text-command-blue'
  const glyph = icon ?? (danger ? <AlertTriangle size={15} aria-hidden /> : null)

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-modal-scrim p-4 backdrop-blur-[2px]"
      role="presentation"
      onClick={(e) => {
        e.stopPropagation()
        if (e.target === e.currentTarget) onCancel()
      }}
    >
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={message ? descId : undefined}
        className="rise-in w-full min-w-0 max-w-[432px] overflow-hidden rounded-[14px] border border-default-border bg-obsidian-panel shadow-floating ring-1 ring-inset ring-primary-text/[0.04] [animation-duration:200ms]"
      >
        <div className="px-5 pt-5 pb-4">
          <div className="flex items-start gap-3.5">
            {glyph && (
              <span className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-[8px] border ${tile}`}>
                {glyph}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <h2
                  id={titleId}
                  className="min-w-0 pt-0.5 text-[15px] font-semibold leading-[1.35] tracking-[-0.015em] text-primary-text [overflow-wrap:anywhere]"
                >
                  {title}
                </h2>
                <button
                  type="button"
                  aria-label={common.close}
                  onClick={onCancel}
                  className="-mt-1 -mr-1.5 grid size-7 shrink-0 place-items-center rounded-md text-tertiary-text transition-colors hover:bg-hover-overlay hover:text-primary-text"
                >
                  <X size={14} aria-hidden />
                </button>
              </div>
              {message && (
                <p id={descId} className="mt-1.5 break-words text-[13px] leading-[1.55] text-secondary-text [overflow-wrap:anywhere]">
                  {message}
                </p>
              )}
              {children}
            </div>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 px-5 pt-0.5 pb-4">
          <button ref={cancelRef} type="button" onClick={onCancel} className="btn-secondary min-w-[72px] px-3.5 text-[13px]">
            {cancelLabel ?? common.cancel}
          </button>
          <button
            ref={confirmRef}
            type="button"
            onClick={onConfirm}
            className={`${danger ? 'btn-danger' : 'btn-primary'} min-w-[72px] px-3.5 text-[13px]${confirmClassName ? ` ${confirmClassName}` : ''}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

interface PromptDialogProps {
  open: boolean
  title: string
  message?: string
  label: string
  placeholder?: string
  confirmLabel: string
  cancelLabel?: string
  onConfirm: (value: string) => void
  onCancel: () => void
  /** Rewrites the value as it is typed (e.g. spaces → "-" in a branch name). */
  transform?: (value: string) => string
  /** Message explaining why the trimmed value cannot be confirmed, or null. */
  validate?: (value: string) => string | null
  /** Pre-filled text (selected on open), e.g. the current name when renaming. */
  initialValue?: string
}

export function PromptDialog({
  open,
  title,
  message,
  label,
  placeholder,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  transform,
  validate,
  initialValue = ''
}: PromptDialogProps): JSX.Element | null {
  const titleId = useId()
  const descId = useId()
  const common = useT().common
  const inputId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [value, setValue] = useState('')
  const errorId = useId()

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- resets the typed confirmation each time the dialog opens
    setValue(open ? initialValue : '')
    if (open && initialValue) requestAnimationFrame(() => inputRef.current?.select())
  }, [open, initialValue])

  useFocusTrap(panelRef, open, { onEscape: onCancel, initialFocusRef: inputRef })

  if (!open) return null

  const invalid = value.trim() && validate ? validate(value.trim()) : null

  function submit(): void {
    const next = value.trim()
    if (!next || invalid) return
    setValue('')
    onConfirm(next)
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-modal-scrim p-4 backdrop-blur-[2px]"
      role="presentation"
      onClick={(e) => {
        e.stopPropagation()
        if (e.target === e.currentTarget) onCancel()
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={message ? descId : undefined}
        className="rise-in w-full min-w-0 max-w-[432px] overflow-hidden rounded-[14px] border border-default-border bg-obsidian-panel shadow-floating ring-1 ring-inset ring-primary-text/[0.04] [animation-duration:200ms]"
      >
        <div className="px-5 pt-5 pb-4">
          <div className="flex items-start justify-between gap-2">
            <h2 id={titleId} className="min-w-0 text-[15px] font-semibold leading-[1.35] tracking-[-0.015em] text-primary-text [overflow-wrap:anywhere]">
              {title}
            </h2>
            <button
              type="button"
              aria-label={common.close}
              onClick={() => {
                setValue('')
                onCancel()
              }}
              className="-mt-1 -mr-1.5 grid size-7 shrink-0 place-items-center rounded-md text-tertiary-text transition-colors hover:bg-hover-overlay hover:text-primary-text"
            >
              <X size={14} aria-hidden />
            </button>
          </div>
          {message && (
            <p id={descId} className="mt-1.5 break-words text-[13px] leading-[1.55] text-secondary-text [overflow-wrap:anywhere]">
              {message}
            </p>
          )}
          <label htmlFor={inputId} className="mt-4 block text-caption font-medium text-secondary-text">
            {label}
          </label>
          <input
            ref={inputRef}
            id={inputId}
            type="text"
            value={value}
            placeholder={placeholder}
            onChange={(e) => setValue(transform ? transform(e.target.value) : e.target.value)}
            aria-invalid={invalid ? true : undefined}
            aria-describedby={invalid ? errorId : undefined}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                submit()
              }
            }}
            className="field mt-1.5 w-full"
          />
          {invalid && (
            <p id={errorId} role="alert" className="mt-1.5 text-caption text-danger-red">
              {invalid}
            </p>
          )}
        </div>
        <div className="flex items-center justify-end gap-2 px-5 pt-0.5 pb-4">
          <button
            type="button"
            onClick={() => {
              setValue('')
              onCancel()
            }}
            className="btn-secondary min-w-[72px] px-3.5 text-[13px]"
          >
            {cancelLabel ?? common.cancel}
          </button>
          <button type="button" onClick={submit} disabled={!value.trim() || Boolean(invalid)} className="btn-primary min-w-[72px] px-3.5 text-[13px]">
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

export default ConfirmDialog
