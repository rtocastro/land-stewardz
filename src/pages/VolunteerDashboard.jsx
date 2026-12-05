import { useState, useEffect, useLayoutEffect, useRef } from 'react'
import useAccessibleDialog from '../hooks/useAccessibleDialog'
import {
    Droplets,
    Egg,
    Sprout,
    ClipboardList,
    Clock3,
    Leaf,
    ArrowLeft,
    Hand,
    CheckCircle2,
    AlertCircle
} from 'lucide-react'
import {
    claimTask,
    completeTask,
    releaseTask
} from '../services/taskClaims'
import { auth } from '../firebase'

import {
    scheduleCompletedTask,
    resetRecurringTask,
    needsScheduleUpdate,
    isRecurringTaskDue
} from '../services/taskScheduling'
import QuickThemeSwitcher from '../components/QuickThemeSwitcher'

import RecurrenceIndicator from '../components/RecurrenceIndicator'
import './VolunteerDashboard.css'

const categories = [
    'All',
    'Watering',
    'Animal Care',
    'Gardening',
    'Composting',
    'Maintenance',
    'Creative / Administrative',
    'Other'
]

function getAppearance(category) {
    switch (category) {
        case 'Watering':
            return { Icon: Droplets, color: 'teal' }
        case 'Animal Care':
            return { Icon: Egg, color: 'orange' }
        case 'Gardening':
            return { Icon: Sprout, color: 'green' }
        case 'Composting':
            return { Icon: Leaf, color: 'purple' }
        default:
            return { Icon: ClipboardList, color: 'yellow' }
    }
}

export default function VolunteerDashboard({
    profile,
    tasks,
    onBack,
    onSignOut
}) {
    const [category, setCategory] = useState('All')
    const [selectedTask, setSelectedTask] = useState(null)
    const [claiming, setClaiming] = useState(false)
    const [claimError, setClaimError] = useState('')
    const [missionAction, setMissionAction] = useState(null)
    const actionPending = useRef(false)
    const returnFocus = useRef(null)
    const myMissionsHeading = useRef(null)
    const availableHeading = useRef(null)
    const busy = claiming || Boolean(missionAction)

    function openBriefing(task, event) {
        returnFocus.current = { opener: event.currentTarget, destination: null,
            fallback: task.status === 'in-progress' ? myMissionsHeading : availableHeading }
        setClaimError('')
        setSelectedTask(task)
    }

    function closeBriefing() {
        if (!actionPending.current) setSelectedTask(null)
    }

    useLayoutEffect(() => {
        if (selectedTask || !returnFocus.current) return
        const { opener, destination, fallback } = returnFocus.current
        returnFocus.current = null
        // Wait until dialog cleanup and the browser's inert-state update finish.
        let retryFrame
        const restoreFocus = () => {
            const target = destination?.current ||
                (opener?.isConnected ? opener : fallback.current)
            target?.focus()
            return document.activeElement === target
        }
        const frame = requestAnimationFrame(() => {
            if (!restoreFocus()) {
                retryFrame = requestAnimationFrame(restoreFocus)
            }
        })
        return () => {
            cancelAnimationFrame(frame)
            if (retryFrame !== undefined) cancelAnimationFrame(retryFrame)
        }
    }, [selectedTask])

    const availableTasks = tasks
        .filter(task => task.active === true && task.status === 'available')
        .filter(task => category === 'All' || task.category === category)
        .sort((a, b) => a.title.localeCompare(b.title))

    const myMissions = tasks
        .filter(task =>
            task.active === true &&
            task.status === 'in-progress' &&
            task.assignedTo === auth.currentUser?.uid
        )
        .sort((a, b) => a.title.localeCompare(b.title))


    const upcomingMissions = tasks
        .filter(task =>
            task.active === true &&
            task.status === 'completed' &&
            ['daily', 'rolling'].includes(
                task.recurrence?.type
            )
        )
        .sort((a, b) => {
            const aTime =
                a.nextAvailableAt?.toMillis?.() ?? Infinity

            const bTime =
                b.nextAvailableAt?.toMillis?.() ?? Infinity

            if (aTime === bTime) {
                return a.title.localeCompare(b.title)
            }

            return aTime - bTime
        })




    useEffect(() => {
        // Executive preview already has its own scheduler.
        if (onBack) return

        let running = false
        let cancelled = false

        async function checkRecurringMissions() {
            if (running || cancelled) return
            if (!auth.currentUser) return

            running = true

            try {
                const now = Date.now()

                const completedTasks = tasks.filter(task =>
                    task.active === true &&
                    task.status === 'completed' &&
                    task.completedAt &&
                    ['daily', 'rolling'].includes(
                        task.recurrence?.type
                    )
                )

                for (const task of completedTasks) {
                    if (cancelled) break

                    try {
                        // Calculate missing or outdated schedules.
                        if (needsScheduleUpdate(task)) {
                            await scheduleCompletedTask(task.id)
                            continue
                        }

                        if (cancelled) break

                        // Reopen missions when their reset is due.
                        if (isRecurringTaskDue(task, now)) {
                            await resetRecurringTask(task.id)
                        }

                    } catch (error) {
                        console.error(
                            'Recurring mission check failed:',
                            task.title,
                            error
                        )
                    }
                }
            } finally {
                running = false
            }
        }

        checkRecurringMissions()

        const interval = setInterval(
            checkRecurringMissions,
            60000
        )

        return () => {
            cancelled = true
            clearInterval(interval)
        }
    }, [tasks, onBack])




    async function handleClaimTask() {
        if (!selectedTask || actionPending.current) return

        actionPending.current = true

        setClaiming(true)
        setClaimError('')

        try {
            await claimTask(selectedTask.id)
            returnFocus.current.destination = myMissionsHeading
            setSelectedTask(null)
        } catch (error) {
            console.error('Claim failed:', error)
            setClaimError(
                error.message || 'Unable to claim this mission.'
            )
        } finally {
            actionPending.current = false
            setClaiming(false)
        }
    }


    async function handleMissionAction(action) {
        if (!selectedTask || actionPending.current) return

        const completing = action === 'complete'

        const confirmed = window.confirm(
            completing
                ? `Have you finished "${selectedTask.title}"?`
                : `Release "${selectedTask.title}" so another volunteer can claim it?`
        )

        if (!confirmed) return

        actionPending.current = true
        setMissionAction(action)
        setClaimError('')

        try {
            if (completing) {
                await completeTask(selectedTask.id)
            } else {
                await releaseTask(selectedTask.id)
            }

            returnFocus.current.destination = completing ? myMissionsHeading : availableHeading
            setSelectedTask(null)
        } catch (error) {
            console.error('Mission action failed:', error)
            setClaimError(
                error.message || 'Unable to update this mission.'
            )
        } finally {
            actionPending.current = false
            setMissionAction(null)
        }
    }


    return (
        <main className="volunteer-app">
            <header className="volunteer-header">
                <div>
                    <span>SUNBREWED HOMESTEAD</span>
                    <h1>LAND STEWARDZ!</h1>
                    <p>GET DIRTY. DO GOOD.</p>
                </div>

                <div className="volunteer-header-actions">
                    <QuickThemeSwitcher />
                    {onBack && (
                        <button type="button" onClick={onBack}>
                            <ArrowLeft size={17} />
                            ADMIN
                        </button>
                    )}

                    <button type="button" onClick={onSignOut}>
                        SIGN OUT
                    </button>
                </div>
            </header>

            <div className="volunteer-content">
                <section className="volunteer-intro">
                    <span>WELCOME TO THE CREW</span>
                    <h2>READY TO LEND A HAND?</h2>
                    <p>
                        Hey, {profile.displayName || 'Steward'}! Pick a mission
                        that works for you. Every little bit helps the homestead grow.
                    </p>
                </section>


                <section
                    className="volunteer-my-missions"
                    aria-labelledby="my-missions-title"
                >
                    <div className="volunteer-board-heading">
                        <div>
                            <span>YOUR PERSONAL TASK BOARD</span>
                            <h3 id="my-missions-title" ref={myMissionsHeading} tabIndex={-1}>MY MISSIONS</h3>
                        </div>

                        <strong>
                            {myMissions.length} IN PROGRESS
                        </strong>
                    </div>

                    {myMissions.length === 0 ? (
                        <div className="volunteer-my-empty">
                            <p>
                                No missions claimed yet. Pick something from
                                Available Missions below to get started!
                            </p>
                        </div>
                    ) : (
                        <div className="volunteer-task-grid">
                            {myMissions.map(task => {
                                const { Icon, color } = getAppearance(task.category)

                                return (
                                    <article
                                        className="volunteer-task-card my-mission-card"
                                        key={task.id}
                                    >
                                        <div className={`volunteer-task-icon ${color}`}>
                                            <Icon size={27} />
                                        </div>

                                        <span className="volunteer-task-category">
                                            {task.category || 'Other'}
                                        </span>

                                        <h4>{task.title}</h4>

                                        <span className="my-mission-status">
                                            IN PROGRESS
                                        </span>

                                        <div className="volunteer-task-details">
                                            <span>
                                                <Clock3 size={16} />
                                                {task.estimatedMinutes ?? 10} min
                                            </span>

                                            <span>
                                                <Hand size={16} />
                                                {task.difficulty || 'light'} effort
                                            </span>
                                        </div>

                                        <button
                                            type="button"
                                            className="volunteer-view-button"
                                            onClick={event => openBriefing(task, event)}
                                        >
                                            VIEW MY MISSION
                                        </button>
                                    </article>
                                )
                            })}
                        </div>
                    )}
                </section>


                <section className="volunteer-board" aria-labelledby="volunteer-board-title">
                    <div className="volunteer-board-heading">
                        <div>
                            <span>THE DAILY GRIND</span>
                            <h3 id="volunteer-board-title" ref={availableHeading} tabIndex={-1}>AVAILABLE MISSIONS</h3>
                        </div>
                        <strong>{availableTasks.length} AVAILABLE</strong>
                    </div>

                    <div className="volunteer-categories" aria-label="Filter by category">
                        {categories.map(item => (
                            <button
                                key={item}
                                type="button"
                                className={category === item ? 'selected' : ''}
                                aria-pressed={category === item}
                                onClick={() => setCategory(item)}
                            >
                                {item}
                            </button>
                        ))}
                    </div>

                    <div className="volunteer-task-grid">
                        {availableTasks.length === 0 ? (
                            <div className="volunteer-empty">
                                <CheckCircle2 size={32} />
                                <h4>ALL CAUGHT UP!</h4>
                                <p>No available missions in this category right now.</p>
                            </div>
                        ) : (
                            availableTasks.map(task => {
                                const { Icon, color } = getAppearance(task.category)

                                return (
                                    <article className="volunteer-task-card" key={task.id}>
                                        <div className={`volunteer-task-icon ${color}`}>
                                            <Icon size={27} />
                                        </div>

                                        <span className="volunteer-task-category">
                                            {task.category || 'Other'}
                                        </span>

                                        <h4>{task.title}</h4>

                                        <div className="volunteer-task-details">
                                            <span>
                                                <Clock3 size={16} />
                                                {task.estimatedMinutes ?? 10} min
                                            </span>
                                            <span>
                                                <Hand size={16} />
                                                {task.difficulty || 'light'} effort
                                            </span>
                                        </div>

                                        <button
                                            type="button"
                                            className="volunteer-view-button"
                                            onClick={event => openBriefing(task, event)}
                                        >
                                            VIEW MISSION
                                        </button>
                                    </article>
                                )
                            })
                        )}
                    </div>

                </section>

                <section
                    className="volunteer-upcoming"
                    aria-labelledby="upcoming-missions-title"
                >
                    <div className="volunteer-board-heading">
                        <div>
                            <span>PLAN YOUR NEXT MISSION</span>
                            <h3 id="upcoming-missions-title">
                                COMING UP
                            </h3>
                        </div>

                        <strong>
                            {upcomingMissions.length} UPCOMING
                        </strong>
                    </div>

                    <p className="volunteer-upcoming-description">
                        These recurring missions will become
                        available again after their scheduled reset.
                    </p>

                    {upcomingMissions.length === 0 ? (
                        <div className="volunteer-upcoming-empty">
                            <Clock3 size={24} />
                            <p>No upcoming missions right now.</p>
                        </div>
                    ) : (
                        <div className="volunteer-task-grid">
                            {upcomingMissions.map(task => {
                                const { Icon, color } =
                                    getAppearance(task.category)

                                return (
                                    <article
                                        className="volunteer-task-card upcoming-mission-card"
                                        key={task.id}
                                    >
                                        <div
                                            className={`volunteer-task-icon ${color}`}
                                        >
                                            <Icon size={27} />
                                        </div>

                                        <span className="volunteer-task-category">
                                            {task.category || 'Other'}
                                        </span>

                                        <h4>{task.title}</h4>

                                        <div className="volunteer-task-details">
                                            <span>
                                                <Clock3 size={16} />
                                                {task.estimatedMinutes ?? 10} min
                                            </span>

                                            <span>
                                                <Hand size={16} />
                                                {task.difficulty || 'light'} effort
                                            </span>
                                        </div>

                                        <RecurrenceIndicator task={task} />
                                    </article>
                                )
                            })}
                        </div>
                    )}
                </section>

            </div>

            {selectedTask && (

                <MissionBriefing onClose={closeBriefing} busy={busy}>
                        <div className="volunteer-detail-heading">
                            <span>MISSION BRIEFING</span>
                            <button
                                type="button"
                                onClick={closeBriefing}
                                disabled={busy}
                                data-dialog-initial-focus
                                aria-label="Close mission details"
                            >
                                ×
                            </button>
                        </div>

                        <h3 id="volunteer-detail-title">{selectedTask.title}</h3>

                        <div className="volunteer-detail-meta">
                            <span><Clock3 size={16} /> {selectedTask.estimatedMinutes} minutes</span>
                            <span><Hand size={16} /> {selectedTask.difficulty} effort</span>
                        </div>

                        <h4>WHAT TO DO</h4>
                        <p className="volunteer-instructions">
                            {selectedTask.instructions || 'Ask a coordinator for instructions before starting.'}
                        </p>

                        <div className="volunteer-safety-note">
                            <AlertCircle size={19} />
                            <p>
                                Check with a coordinator if you have questions or need
                                assistance with this task.
                            </p>
                        </div>



                        {selectedTask.status === 'in-progress' &&
                            selectedTask.assignedTo === auth.currentUser?.uid ? (

                            <>
                                <div className="my-mission-confirmation">
                                    <CheckCircle2 size={22} />
                                    <div>
                                        <strong>MISSION CLAIMED!</strong>
                                        <p>This mission is assigned to you.</p>
                                    </div>
                                </div>

                                {claimError && (
                                    <p role="alert" className="volunteer-claim-error">
                                        {claimError}
                                    </p>
                                )}

                                <div className="my-mission-actions">
                                    <button
                                        type="button"
                                        className="volunteer-claim-button"
                                        disabled={Boolean(missionAction)}
                                        onClick={() => handleMissionAction('complete')}
                                    >
                                        {missionAction === 'complete'
                                            ? 'COMPLETING...'
                                            : 'COMPLETE MISSION'}
                                    </button>

                                    <button
                                        type="button"
                                        className="volunteer-release-button"
                                        disabled={Boolean(missionAction)}
                                        onClick={() => handleMissionAction('release')}
                                    >
                                        {missionAction === 'release'
                                            ? 'RELEASING...'
                                            : 'RELEASE MISSION'}
                                    </button>
                                </div>
                            </>

                        ) : selectedTask.status === 'available' &&
                            selectedTask.active === true ? (
                            <>
                                {claimError && (
                                    <p role="alert" className="volunteer-claim-error">
                                        {claimError}
                                    </p>
                                )}

                                <button
                                    type="button"
                                    className="volunteer-claim-button"
                                    disabled={claiming}
                                    onClick={handleClaimTask}
                                >
                                    {claiming ? 'CLAIMING MISSION...' : 'CLAIM MISSION'}
                                </button>
                            </>
                        ) : (
                            <p>This mission is no longer available.</p>
                        )}


                </MissionBriefing>
            )}
        </main>
    )
}


function MissionBriefing({ onClose, busy, children }) {
    const dialogRef = useAccessibleDialog({ onClose, canClose: !busy })

    useLayoutEffect(() => {
        if (busy) dialogRef.current?.focus({ preventScroll: true })
    }, [busy, dialogRef])

    return (
        <div className="volunteer-modal-backdrop" onMouseDown={onClose}>
            <section
                ref={dialogRef}
                tabIndex={-1}
                className="volunteer-detail-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="volunteer-detail-title"
                onMouseDown={event => event.stopPropagation()}
            >
                {children}
            </section>
        </div>
    )
}
