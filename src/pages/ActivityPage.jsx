
import { useEffect, useState } from 'react'
import {
  Hand,
  CheckCircle2,
  Undo2,
  History,
  Search,
  Clock3
} from 'lucide-react'
import {
  collection,
  onSnapshot,
  query,
  orderBy,
  limit
} from 'firebase/firestore'
import { db } from '../firebase'
import './ActivityPage.css'

const actionTypes = {
  claimed: {
    label: 'Claimed',
    Icon: Hand,
    color: 'teal'
  },
  completed: {
    label: 'Completed',
    Icon: CheckCircle2,
    color: 'green'
  },
  released: {
    label: 'Released',
    Icon: Undo2,
    color: 'orange'
  }
}

function formatDate(timestamp) {
  const date = timestamp?.toDate?.()

  if (!date) return 'Pending timestamp'

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/Los_Angeles'
  }).format(date)
}

function formatDuration(start, end) {
  if (!start?.toMillis || !end?.toMillis) {
    return null
  }

  const seconds = Math.floor(
    (end.toMillis() - start.toMillis()) / 1000
  )

  if (seconds < 0) return null
  if (seconds < 60) return `${seconds} sec`

  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  const remainingMinutes = minutes % 60

  return hours > 0
    ? `${hours} hr ${remainingMinutes} min`
    : `${minutes} min`
}

export default function ActivityPage({
  crewNames = {}
}) {
  const [activities, setActivities] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')

  useEffect(() => {
    const activityQuery = query(
      collection(db, 'activity'),
      orderBy('createdAt', 'desc'),
      limit(100)
    )

    const unsubscribe = onSnapshot(
      activityQuery,
      snapshot => {
        setActivities(
          snapshot.docs.map(document => ({
            id: document.id,
            ...document.data()
          }))
        )

        setLoading(false)
        setError('')
      },
      error => {
        console.error('Activity listener failed:', error)
        setError('Unable to load crew activity.')
        setLoading(false)
      }
    )

    return () => unsubscribe()
  }, [])

  const counts = {
    claimed: activities.filter(
      item => item.action === 'claimed'
    ).length,

    completed: activities.filter(
      item => item.action === 'completed'
    ).length,

    released: activities.filter(
      item => item.action === 'released'
    ).length
  }

  const filteredActivities = activities
    .filter(item =>
      filter === 'all' || item.action === filter
    )
    .filter(item => {
      const term = search.trim().toLowerCase()

      const name =
        crewNames[item.userId] || 'Unknown crew member'

      return [
        item.taskTitle,
        item.category,
        item.action,
        name
      ].some(value =>
        String(value || '').toLowerCase().includes(term)
      )
    })

  return (
    <section className="activity-page">
      <div className="activity-welcome">
        <span>EVERY LITTLE BIT COUNTS.</span>
        <h3>GOOD WORK DOESN'T GO UNNOTICED.</h3>
        <p>
          Track the work that keeps our homestead growing.
        </p>
      </div>

      <p className="activity-scope">
        Showing the latest {activities.length} activity records
        (up to 100).
      </p>

      <div className="activity-stats">
        {Object.entries(actionTypes).map(
          ([action, config]) => {
            const { Icon, label, color } = config

            return (
              <button
                key={action}
                type="button"
                className={`activity-stat ${color}
                  ${filter === action ? 'selected' : ''}`}
                aria-pressed={filter === action}
                onClick={() =>
                  setFilter(current =>
                    current === action ? 'all' : action
                  )
                }
              >
                <Icon size={25} />
                <strong>
                  {String(counts[action]).padStart(2, '0')}
                </strong>
                <span>{label.toUpperCase()}</span>
              </button>
            )
          }
        )}
      </div>

      <section className="activity-panel">
        <div className="activity-panel-heading">
          <div>
            <span>THE WORK BEHIND THE GROWTH</span>
            <h3>CREW ACTIVITY</h3>
          </div>

          <History size={25} />
        </div>

        <div className="activity-toolbar">
          <label className="activity-search">
            <Search size={18} />
            <input
              type="search"
              aria-label="Search activity"
              placeholder="Search crew or missions..."
              value={search}
              onChange={event =>
                setSearch(event.target.value)
              }
            />
          </label>

          <div className="activity-filters">
            {['all', 'claimed', 'completed', 'released']
              .map(action => (
                <button
                  key={action}
                  type="button"
                  className={
                    filter === action ? 'selected' : ''
                  }
                  aria-pressed={filter === action}
                  onClick={() => setFilter(action)}
                >
                  {action.toUpperCase()}
                </button>
              ))}
          </div>
        </div>

        {loading && <p>Loading crew activity...</p>}

        {error && (
          <p role="alert" className="activity-error">
            {error}
          </p>
        )}

        {!loading && !error && (
          <>
            <p className="activity-count">
              {filteredActivities.length} matching records
            </p>

            {filteredActivities.length === 0 ? (
              <div className="activity-empty">
                <History size={32} />
                <h4>NO ACTIVITY FOUND</h4>
                <p>
                  Try changing your filters or search.
                </p>
              </div>
            ) : (
              <div className="activity-list">
                {filteredActivities.map(item => {
                  const config = actionTypes[item.action] || {
                    Icon: History,
                    label: 'Updated',
                    color: 'teal'
                  }

                  const { Icon, label, color } = config

                  const name =
                    crewNames[item.userId] ||
                    'Unknown crew member'

                  const duration =
                    item.action === 'completed'
                      ? formatDuration(
                          item.claimedAt,
                          item.createdAt
                        )
                      : null

                  return (
                    <article
                      key={item.id}
                      className="activity-row"
                    >
                      <div className={`activity-icon ${color}`}>
                        <Icon size={23} />
                      </div>

                      <div className="activity-info">
                        <h4>
                          {item.taskTitle || 'Untitled mission'}
                        </h4>

                        <p>
                          <strong>{name}</strong>
                          {' · '}
                          {label} mission
                        </p>

                        <span className="activity-category">
                          {item.category || 'Other'}
                        </span>

                        {duration && (
                          <span className="activity-duration">
                            <Clock3 size={14} />
                            {duration} elapsed
                          </span>
                        )}
                      </div>

                      <div className="activity-meta">
                        <span
                          className={`activity-status ${color}`}
                        >
                          {label.toUpperCase()}
                        </span>

                        <time>
                          {formatDate(item.createdAt)}
                        </time>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </>
        )}
      </section>
    </section>
  )
}
