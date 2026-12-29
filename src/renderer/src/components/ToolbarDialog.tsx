import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import Button from './Button'
import './ToolbarDialog.css'

export interface ToolbarDialogField {
  name: string
  label: string
  initialValue: string
  placeholder?: string
  inputMode?: 'text' | 'url' | 'numeric'
  required?: boolean
}

interface ToolbarDialogProps {
  title: string
  fields: ToolbarDialogField[]
  onSubmit: (values: Record<string, string>) => string | null
  onClose: () => void
}

function ToolbarDialog({
  title,
  fields,
  onSubmit,
  onClose
}: ToolbarDialogProps): React.JSX.Element {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((field) => [field.name, field.initialValue]))
  )
  const [error, setError] = useState<string | null>(null)
  const titleId = useId()
  const errorId = useId()
  const firstInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    firstInputRef.current?.focus()
  }, [])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented) return

      event.preventDefault()
      onClose()
    }

    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [onClose])

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()

    const nextError = onSubmit(values)

    if (nextError !== null) {
      setError(nextError)
      return
    }

    onClose()
  }

  return (
    <div
      className="toolbar-dialog-overlay"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return

        event.preventDefault()
        event.stopPropagation()
        onClose()
      }}
    >
      <section className="toolbar-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="toolbar-dialog__header">
          <h2 id={titleId} className="toolbar-dialog__title">
            {title}
          </h2>
          <Button
            variant="ghost"
            size="sm"
            className="toolbar-dialog__close"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <svg
              className="toolbar-dialog__close-icon"
              viewBox="0 0 16 16"
              aria-hidden="true"
              focusable="false"
            >
              <path
                d="M3.5 3.5 12.5 12.5M12.5 3.5 3.5 12.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
          </Button>
        </div>

        <form className="toolbar-dialog__form" noValidate onSubmit={handleSubmit}>
          <div className="toolbar-dialog__fields">
            {fields.map((field, index) => {
              const inputId = `${titleId}-${field.name}`

              return (
                <div key={field.name} className="toolbar-dialog__field">
                  <label htmlFor={inputId} className="toolbar-dialog__label">
                    {field.label}
                  </label>
                  <input
                    ref={index === 0 ? firstInputRef : undefined}
                    id={inputId}
                    className="toolbar-dialog__input"
                    type="text"
                    inputMode={field.inputMode}
                    value={values[field.name] ?? ''}
                    onChange={(event) => {
                      const value = event.target.value

                      setValues((current) => ({ ...current, [field.name]: value }))
                      if (error !== null) setError(null)
                    }}
                    placeholder={field.placeholder}
                    required={field.required}
                    autoComplete="off"
                    spellCheck={false}
                    aria-invalid={error !== null}
                    aria-describedby={error !== null ? errorId : undefined}
                  />
                </div>
              )
            })}
          </div>

          {error !== null && (
            <p id={errorId} className="toolbar-dialog__error" role="alert">
              {error}
            </p>
          )}

          <div className="toolbar-dialog__actions">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              OK
            </Button>
          </div>
        </form>
      </section>
    </div>
  )
}

export default ToolbarDialog
