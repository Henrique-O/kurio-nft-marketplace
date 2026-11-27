import { useId, type ReactElement, cloneElement, isValidElement } from 'react'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

/** Campo com label e mensagem de erro associadas (aria-describedby / aria-invalid). */
export function FormField({
  label,
  required,
  error,
  hint,
  className,
  children,
  id: idProp,
}: {
  label: string
  required?: boolean
  error?: string
  hint?: string
  className?: string
  children: ReactElement<Record<string, unknown>>
  id?: string
}) {
  const auto = useId()
  const id = idProp ?? auto
  const errorId = `${id}-error`
  const hintId = `${id}-hint`
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ') || undefined
  const control = isValidElement(children)
    ? cloneElement(children, { id, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy, 'aria-required': required || undefined })
    : children
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <Label htmlFor={id}>
        {label}
        {required && (
          <span className="ml-0.5 text-accent" aria-hidden>
            *
          </span>
        )}
      </Label>
      {control}
      {hint && !error && (
        <p id={hintId} className="text-[11px] text-subtle">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-[11px] font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
