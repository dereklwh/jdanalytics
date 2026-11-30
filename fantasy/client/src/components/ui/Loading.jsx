import Scout from './Scout'

export default function Loading({ label = 'Scanning the ice…', fullscreen = false, className = '' }) {
  return (
    <div
      role="status"
      className={`flex ${fullscreen ? 'min-h-screen' : 'min-h-[40vh]'} w-full flex-col items-center justify-center gap-3 p-8 ${className}`}
    >
      <div className="motion-safe:animate-mark-pulse">
        <Scout state="tracking" height={64} title="" />
      </div>
      <p className="text-body text-ink-muted">{label}</p>
    </div>
  )
}
