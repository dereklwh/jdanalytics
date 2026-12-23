import Rink from '../../components/viz/Rink'

// A bare rink holds the place; `inert` keeps its "0 attempts" from being read as a figure.
export default function RinkLoading() {
  return (
    <div inert className="min-w-0 opacity-40">
      <Rink />
    </div>
  )
}
