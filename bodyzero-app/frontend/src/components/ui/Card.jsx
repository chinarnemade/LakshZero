export default function Card({ title, children, className = '' }) {
  return (
    <section className={`bg-bodyzero-card border border-bodyzero-border rounded-xl p-5 ${className}`}>
      {title && <h2 className="text-sm font-medium text-bodyzero-muted mb-3">{title}</h2>}
      {children}
    </section>
  )
}
