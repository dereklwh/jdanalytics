import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import { Loading, PageShell, SectionHeader } from '../components/ui'
import ApiError from '../features/discover/ApiError'
import CalibrationChart from '../features/discover/CalibrationChart'
import { missTest } from '../features/discover/calibration'
import { useApi } from '../hooks/useApi'
import { formatMetric, seasonLabel } from '../utils/format'

// Below this, one group's result swings too much to read like the others.
const FEW_SHOTS = 500
// "a", "a and b", "a, b and c"
const listed = (items) =>
  items.map((item, i) => (
    <Fragment key={i}>
      {i > 0 && (i === items.length - 1 ? ' and ' : ', ')}
      {item}
    </Fragment>
  ))
const whole = (text) => <span className="whitespace-nowrap">{text}</span>
const seasons = (value) => listed([value].flat().filter(Boolean).map((id) => whole(seasonLabel(id))))
const int = (v) => formatMetric(v, 'int')
const dec2 = (v) => formatMetric(v, 'dec2')

export default function Model() {
  const { data, error, status, loading, retry } = useApi('/model')
  return (
    <PageShell>
      <article className="mx-auto max-w-3xl">
        <h1 className="text-heading-1 text-ink">Expected goals, in plain English</h1>
        <p className="mt-3 text-body-lg text-ink">
          Not every shot is equal. Expected goals, or xG, gives each shot a score between 0 and 1: how often a shot like
          that one ends up in the net. A shot from the edge of the crease scores high. A long wrist shot from the
          blue line scores low.
        </p>
        <p className="mt-3 text-body text-ink-muted">
          Add up the scores and you know how many goals a set of chances was worth. Compare that with the goals that
          actually went in, and you can see who is finishing, who is stopping pucks, and who has been unlucky.
        </p>
        {error ? <ApiError status={status} onRetry={retry} /> : loading && !data ? <Loading /> : <Card card={data} />}
      </article>
    </PageShell>
  )
}

function Card({ card }) {
  const { features = [], calibration = [], danger = {} } = card
  // A stand-in model can be scored on the season it learned from, which is not a real test.
  const unseen = ![card.trained_on].flat().includes(card.tested_on)
  const high = card.goals_actual ? (card.goals_expected - card.goals_actual) / card.goals_actual : null
  const tolerance = card.calibration_tolerance
  const missed = missTest(tolerance)
  const misses = missed ? calibration.filter(missed) : []
  const margin = missed && `${formatMetric(tolerance.points * 100, 'dec1')} points or ${int(tolerance.share * 100)}% of the chance it gave, whichever is larger`
  const few = calibration.filter((b) => b.n < FEW_SHOTS)
  const better = card.baseline_log_loss ? (card.baseline_log_loss - card.log_loss) / card.baseline_log_loss : null
  const levels = [
    ['High danger', `${dec2(danger.high)} or more`],
    ['Medium danger', `${dec2(danger.medium)} up to ${dec2(danger.high)}`],
    ['Low danger', `under ${dec2(danger.medium)}`],
  ]

  return (
    <div className="mt-8 flex flex-col gap-10">
      <section>
        <SectionHeader title="What sets a shot's score" />
        <dl>
          {features.map((f) => (
            <div key={f.name} className="grid gap-x-4 border-b border-border py-2 sm:grid-cols-[11rem_minmax(0,1fr)]">
              <dt className="text-body-strong text-ink first-letter:uppercase">{f.name.replaceAll('_', ' ')}</dt>
              <dd className="text-body text-ink-muted">{f.plain}</dd>
            </div>
          ))}
        </dl>
        <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2">
          {levels.map(([label, range]) => (
            <div key={label}>
              <dt className="text-caption text-ink-muted">{label}</dt>
              <dd className="text-body-strong tabular-nums text-ink">{range}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section>
        <SectionHeader title="How it was tested" />
        <p className="text-body text-ink">
          The model learned from {int(card.n_train)} shots in {seasons(card.trained_on)}. Its test was{' '}
          {int(card.n_test)} shots from {seasons(card.tested_on)}{unseen ? ', a season it had never seen.' : '.'}
        </p>
        {!unseen && (
          <p className="mt-2 text-body text-warning">
            This is an interim model, checked on the same season it learned from. That flatters every number on this
            page. A test on a season it has never seen is still to come.
          </p>
        )}
        {/* On the training shots the two totals match by construction, so they prove nothing. */}
        {unseen && (
          <dl className="mt-4 flex flex-wrap gap-x-12 gap-y-3">
            {[['Expected with a goalie in net', card.goals_expected], ['Scored with a goalie in net', card.goals_actual]].map(([label, v]) => (
              <div key={label}>
                <dt className="text-caption text-ink-muted">{label}</dt>
                <dd className="text-display-lg tabular-nums text-ink">{int(v)}</dd>
              </div>
            ))}
          </dl>
        )}
        {unseen && high != null && (
          <p className="mt-2 text-body text-ink">
            {Math.abs(high) < 0.005
              ? 'Over that season the two totals matched almost exactly.'
              : `Over that season it expected ${formatMetric(Math.abs(high), 'pct1')} ${high > 0 ? 'more' : 'fewer'} goals than were scored with a goalie in net, so its xG totals ran ${high > 0 ? 'high' : 'low'}.`}
          </p>
        )}
      </section>

      <section>
        <SectionHeader title="Do the odds hold up?" note={unseen ? 'On the test shots' : 'On the shots it learned from'} />
        {missed && calibration.length > 0 && (
          <div className="mb-4 text-body text-ink">
            {misses.length ? (
              <>
                <p>
                  Not everywhere. {misses.length === 1 ? 'One group' : `${misses.length} groups`} of shots missed by more
                  than {margin}:
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  {misses.map((b) => (
                    <li key={b.bucket}>
                      Shots rated {b.bucket} were given {formatMetric(b.predicted, 'pct1')} on average and went in{' '}
                      {formatMetric(b.actual, 'pct1')} of the time ({int(b.n)} shots), so the model was too{' '}
                      {b.predicted > b.actual ? 'generous' : 'cautious'} there.
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p>Yes. Every group of shots landed within {margin}.</p>
            )}
          </div>
        )}
        {few.length > 0 && (
          <p className="mb-4 text-body text-ink-muted">
            Small sample: only{' '}
            {listed(few.map((b) => <>{int(b.n)} shots were rated {whole(b.bucket)}</>))}. With so few, luck moves the
            result more than it does elsewhere.
          </p>
        )}
        {calibration.length ? (
          <CalibrationChart buckets={calibration} missed={missed} />
        ) : (
          <p className="text-body text-ink-muted">No calibration figures were published.</p>
        )}
      </section>

      <section>
        <SectionHeader title="Against a simpler model" />
        <p className="text-body text-ink">
          The bar to clear is a model that only knows how far out the shot was. The score below is called log loss: it
          punishes confident wrong guesses, and lower is better.
        </p>
        <Bars rows={[['Our model', card.log_loss, 'var(--data-1)'], ['Distance only', card.baseline_log_loss, 'var(--data-4)']]} />
        {better != null && (
          <p className="mt-3 text-body text-ink-muted">
            Ours is {formatMetric(Math.abs(better), 'pct1')} {better >= 0 ? 'lower' : 'higher'}. Shown one shot that
            scored and one that did not, it rates the goal higher {formatMetric(card.auc, 'pct1')} of the time.
          </p>
        )}
      </section>

      <section>
        <SectionHeader title="What it cannot see" />
        <ul className="list-disc space-y-2 pl-5 text-body text-ink">
          <li>This is our own model. Other sites build theirs differently, so their numbers will not match ours.</li>
          <li>It does not know about the pass before the shot, screens, or where the defenders were.</li>
          <li>It treats every shooter and goalie alike. Skill shows up as the gap between goals and xG.</li>
          <li>Blocked shots get no score, and shootouts are left out.</li>
          <li>
            Wrist and snap shots count as one type, because scorers label them differently from year to year. Players who
            mostly take snap shots may look like slightly better finishers than they are.
          </li>
          <li>There is no shift data, so no on-ice numbers, and per-60 rates cover all situations together.</li>
        </ul>
        <p className="mt-4 text-caption text-ink-muted">
          Model version {card.version}. <Link to="/players?view=plot" className="text-link hover:underline">See it on the players plot</Link>
        </p>
      </section>
    </div>
  )
}

// Both bars start at zero, so the gap is shown at its true size.
function Bars({ rows }) {
  const most = Math.max(...rows.map(([, v]) => v ?? 0), 0) || 1
  return (
    <dl className="mt-3">
      {rows.map(([label, value, color]) => (
        <div key={label} className="grid grid-cols-[7rem_minmax(0,1fr)_4rem] items-center gap-3 py-1">
          <dt className="text-label text-ink">{label}</dt>
          <dd aria-hidden="true" className="h-3">
            <span className="block h-3 rounded-r-sm" style={{ width: `${((value ?? 0) / most) * 100}%`, backgroundColor: color }} />
          </dd>
          <dd className="text-right text-table font-semibold tabular-nums text-ink">{value == null ? '-' : value.toFixed(3)}</dd>
        </div>
      ))}
    </dl>
  )
}
