/** El Wrapped conserva su letra (Bebas): sus tarjetas y el video se dibujan con ella. */
export default function WrappedLayout({ children }: { children: React.ReactNode }) {
  return <div className="bebas">{children}</div>
}
