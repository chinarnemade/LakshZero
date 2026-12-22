import { useId, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import clsx from 'clsx'

/** Labelled input. type="password" gets a show/hide toggle. Extra props go to the <input>. */
export default function Input({ label, hint, error, type = 'text', className = '', ...rest }) {
  const id = useId()
  const [show, setShow] = useState(false)
  const isPw = type === 'password'
  return (
    <div className={clsx('flex flex-col gap-1.5', className)}>
      {label && <label htmlFor={id} className="text-sm text-bodyzero-muted">{label}</label>}
      <div className="relative">
        <input
          id={id}
          type={isPw && show ? 'text' : type}
          aria-invalid={!!error}
          aria-describedby={error || hint ? `${id}-msg` : undefined}
          className={clsx(
            'w-full bg-bodyzero-bg border rounded-lg px-3 py-2.5 text-bodyzero-text placeholder:text-bodyzero-muted/60',
            'focus:outline-none focus:ring-2 focus:ring-bodyzero-accent',
            error ? 'border-bodyzero-danger' : 'border-bodyzero-border',
            isPw && 'pr-11'
          )}
          {...rest}
        />
        {isPw && (
          <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-bodyzero-muted hover:text-bodyzero-text rounded">
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </div>
      {(error || hint) && (
        <p id={`${id}-msg`} className={clsx('text-xs', error ? 'text-bodyzero-danger' : 'text-bodyzero-muted')}>
          {error || hint}
        </p>
      )}
    </div>
  )
}

/** Labelled <select>. options: [[value, label], ...] */
export function Select({ label, options, className = '', ...rest }) {
  const id = useId()
  return (
    <div className={clsx('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm text-bodyzero-muted">{label}</label>
      <select id={id} className="bg-bodyzero-bg border border-bodyzero-border rounded-lg px-3 py-2.5 text-bodyzero-text focus:outline-none focus:ring-2 focus:ring-bodyzero-accent" {...rest}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </div>
  )
}

export function Alert({ children, kind = 'error' }) {
  if (!children) return null
  return (
    <p role={kind === 'error' ? 'alert' : 'status'}
      className={clsx('text-sm rounded-lg px-3 py-2 border',
        kind === 'error' ? 'text-red-300 bg-red-950/40 border-red-900' : 'text-green-300 bg-green-950/40 border-green-900')}>
      {children}
    </p>
  )
}
