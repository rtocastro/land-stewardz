
import { useRef, useState } from 'react'
import {
  Users,
  UserCheck,
  ShieldCheck,
  UserX,
  UserRound,
  Clock,
  Pencil
} from 'lucide-react'

import { auth } from '../firebase'
import EditCrewModal from '../components/EditCrewModal'
import './CrewPage.css'

const statusOf = member =>
  member.pendingApproval === true
    ? 'pending'
    : member.active === true
      ? 'active'
      : 'inactive'

export default function CrewPage({
  crew = [],
  profile
}) {
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [editing, setEditing] = useState(null)

  const directoryHeading = useRef(null)
  function closeEditor(saved = false) {
    setEditing(null)
    requestAnimationFrame(() => {
      if (saved || document.activeElement === document.body) {
        directoryHeading.current?.focus()
      }
    })
  }

  const uid = auth.currentUser?.uid

  const canManage =
    profile?.role === 'executive' &&
    profile?.active === true &&
    crew.some(member =>
      member.id === uid &&
      member.role === 'executive' &&
      statusOf(member) === 'active'
    )

  const count = status =>
    crew.filter(member =>
      statusOf(member) === status
    ).length

  const pending = count('pending')

  const stats = [
    ['TOTAL CREW', crew.length, Users, 'yellow'],
    ['ACTIVE CREW', count('active'), UserCheck, 'teal'],
    [
      'COORDINATORS',
      crew.filter(member =>
        statusOf(member) === 'active' &&
        ['executive', 'board'].includes(member.role)
      ).length,
      ShieldCheck,
      'orange'
    ],
    ['INACTIVE', count('inactive'), UserX, 'purple'],
    ['PENDING APPROVAL', pending, Clock, 'yellow']
  ]

  function reset() {
    setSearch('')
    setRoleFilter('all')
    setStatusFilter('all')
  }

  const sorted = crew
    .filter(member =>
      (member.displayName || 'Unnamed crew member')
        .toLowerCase()
        .includes(search.trim().toLowerCase()) &&
      (
        roleFilter === 'all' ||
        member.role === roleFilter
      ) &&
      (
        statusFilter === 'all' ||
        statusOf(member) === statusFilter
      )
    )
    .sort((a, b) =>
      Number(statusOf(b) === 'pending') -
      Number(statusOf(a) === 'pending') ||
      (a.displayName || '').localeCompare(
        b.displayName || ''
      )
    )

  return (
    <section className="crew-page">

      <header className="crew-page-heading">
        <span>THE PEOPLE BEHIND THE PLANTS</span>

        <h2>
          {canManage
            ? 'CREW CONTROL'
            : 'CREW DIRECTORY'}
        </h2>

        <p>
          {canManage
            ? 'Manage the people who make the homestead grow.'
            : 'Meet the people who make the homestead grow. Account management is restricted to executives.'}
        </p>
      </header>

      <div className="crew-stats">
        {stats.map(([label, value, Icon, color]) => (
          <article
            key={label}
            className={`crew-stat ${color}`}
          >
            <Icon size={25} />
            <strong>{value}</strong>
            <span>{label}</span>
          </article>
        ))}
      </div>

      {canManage && pending > 0 && (
        <section className="crew-review-banner">
          <div>
            <strong>
              NEW CREW MEMBERS ARE WAITING!
            </strong>

            <p>
              {pending} pending{' '}
              {pending === 1
                ? 'application'
                : 'applications'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              reset()
              setStatusFilter('pending')
            }}
          >
            REVIEW APPLICATIONS
          </button>
        </section>
      )}

      <section className="crew-directory">

        <div className="crew-directory-heading">
          <h3 ref={directoryHeading} tabIndex={-1}>CREW DIRECTORY</h3>

          <span>
            {sorted.length} OF {crew.length} MEMBERS
          </span>
        </div>

        <div className="crew-filters">

          <div className="crew-filter-field crew-search-field">
            <label htmlFor="crew-search">
              SEARCH CREW
            </label>

            <input
              id="crew-search"
              type="search"
              placeholder="Search crew members..."
              value={search}
              onChange={event =>
                setSearch(event.target.value)
              }
            />
          </div>

          <div className="crew-filter-field">
            <label htmlFor="crew-role-filter">
              ROLE
            </label>

            <select
              id="crew-role-filter"
              value={roleFilter}
              onChange={event =>
                setRoleFilter(event.target.value)
              }
            >
              <option value="all">All roles</option>
              <option value="executive">Executive</option>
              <option value="board">Board</option>
              <option value="volunteer">Volunteer</option>
            </select>
          </div>

          <div className="crew-filter-field">
            <label htmlFor="crew-status-filter">
              STATUS
            </label>

            <select
              id="crew-status-filter"
              value={statusFilter}
              onChange={event =>
                setStatusFilter(event.target.value)
              }
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="pending">Pending approval</option>
            </select>
          </div>

          <button
            className="crew-reset-filters"
            type="button"
            onClick={reset}
          >
            RESET
          </button>

        </div>

        {sorted.length === 0 ? (
          <div className="crew-empty">
            <Users size={32} />

            <p>
              {statusFilter === 'pending' &&
                pending === 0
                ? 'No pending applications.'
                : crew.length === 0
                  ? 'No crew members to display.'
                  : 'No crew members match your filters.'}
            </p>
          </div>
        ) : (
          <div className="crew-list">

            {sorted.map(member => (
              <article
                key={member.id}
                className="crew-member"
              >
                <div className={`crew-avatar ${member.role}`}>
                  <UserRound size={25} />
                </div>

                <div className="crew-member-info">
                  <h4>
                    {member.displayName ||
                      'Unnamed crew member'}

                    {member.id === uid && (
                      <span className="crew-self-tag">
                        YOU
                      </span>
                    )}
                  </h4>

                  <span className={`crew-role ${member.role}`}>
                    {member.role || 'Unknown role'}
                  </span>
                </div>

                <span className={`crew-status ${statusOf(member)}`}>
                  {statusOf(member).toUpperCase()}
                </span>

                {canManage && (
                  <button
                    type="button"
                    className="crew-edit-button"
                    onClick={() => setEditing(member)}
                    aria-label={`${statusOf(member) === 'pending'
                      ? 'Review'
                      : 'Edit'} ${member.displayName}`}
                  >
                    <Pencil size={16} />

                    {statusOf(member) === 'pending'
                      ? 'REVIEW'
                      : 'EDIT'}
                  </button>
                )}
              </article>
            ))}

          </div>
        )}

      </section>

      {canManage && editing && (
        <EditCrewModal
          key={editing.id}
          member={editing}
          onClose={closeEditor}
        />
      )}

    </section>
  )
}
