
import clsx from 'clsx'

const variants = {
  primary:
    'bg-gradient-to-r from-sky-400 to-blue-500 text-[#041326] font-semibold shadow-lg shadow-sky-500/20 hover:brightness-110 hover:shadow-sky-500/30',

  secondary:
    'border border-bodyzero-border bg-transparent text-bodyzero-text hover:bg-bodyzero-card hover:border-sky-400/60',

  ghost:
    'text-bodyzero-muted hover:text-bodyzero-text hover:bg-bodyzero-card',

  danger:
    'bg-bodyzero-danger text-white hover:bg-red-600',
}

const sizes = {
  sm: 'px-3 py-1.5 text-sm',
  md: 'px-5 py-2.5 text-sm',
  lg: 'px-7 py-3.5 text-base',
}

export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  className = '',
  onClick,
  type = 'button',
  ...rest
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      onClick={onClick}
      className={clsx(
        'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-all duration-200',
        'focus:outline-none focus:ring-2 focus:ring-sky-400 focus:ring-offset-2 focus:ring-offset-bodyzero-bg',
        variants[variant],
        sizes[size],
        (disabled || loading) && 'cursor-not-allowed opacity-50',
        className
      )}
      {...rest}
    >
      {loading && (
        <svg
          className="h-4 w-4 animate-spin"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8v8z"
          />
        </svg>
      )}

      {children}
    </button>
  )
}
