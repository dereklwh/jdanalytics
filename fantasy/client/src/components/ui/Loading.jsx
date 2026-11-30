import Logo from './Logo'

export default function Loading({ label = 'Loading', fullscreen = false, className = '' }) {
  return (
    <div role="status" className={`flex ${fullscreen ? 'min-h-screen' : 'min-h-[40vh]'} w-full items-center justify-center p-8 ${className}`}>
      <div className="motion-safe:animate-mark-pulse">
        <Logo variant="bird" height={48} title="" />
      </div>
      <span className="sr-only">{label}</span>
    </div>
  )
}
