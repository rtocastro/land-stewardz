import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import {
    LayoutDashboard,
    ClipboardList,
    Users,
    History,
    Settings,
    Plus,
    Droplets,
    Egg,
    Sprout,
    LogOut,
    Menu,
    X
} from 'lucide-react'
import { signOut } from 'firebase/auth'
import { auth, db } from '../firebase'
import { collection, onSnapshot } from 'firebase/firestore'
import AddTaskModal from '../components/AddTaskModal'





import RecurrenceIndicator from '../components/RecurrenceIndicator'
import {
    scheduleCompletedTask,
    resetRecurringTask,
    needsScheduleUpdate,
    isRecurringTaskDue
} from '../services/taskScheduling'

import QuickThemeSwitcher from '../components/QuickThemeSwitcher'

import useAccessibleDialog from '../hooks/useAccessibleDialog'
import './ExecutiveDashboard.css'



const TasksPage = lazy(() => import('./TasksPage'))

const VolunteerDashboard = lazy(() => import('./VolunteerDashboard'))

const ActivityPage = lazy(() => import('./ActivityPage'))

const CrewPage = lazy(() => import('./CrewPage'))

const ThemeSwitcher = lazy(() => import('../components/ThemeSwitcher'))

function PreviewFocus() {
    useEffect(() => {
        const frame = requestAnimationFrame(() => document.querySelector('.volunteer-header-actions > button:first-of-type')?.focus())
        return () => cancelAnimationFrame(frame)
    }, [])
    return null
}

const navigation = [
    { label: 'Dashboard', icon: LayoutDashboard },
    { label: 'Tasks', icon: ClipboardList },
    { label: 'Volunteers', icon: Users },
    { label: 'Activity', icon: History },
    { label: 'Settings', icon: Settings }
]

export default function ExecutiveDashboard({ profile }) {
    const [activePage, setActivePage] = useState('Dashboard')
    const [menuOpen, setMenuOpen] = useState(false)
    const [taskFilter, setTaskFilter] = useState('all')


    const [tasks, setTasks] = useState([])
    const [tasksLoading, setTasksLoading] = useState(true)
    const [tasksError, setTasksError] = useState('')
    const [showAddTask, setShowAddTask] = useState(false)
    const [editingTask, setEditingTask] = useState(null)
    const [volunteerPreview, setVolunteerPreview] = useState(false)
    const [crewNames, setCrewNames] = useState({})
    const [crew, setCrew] = useState([])
    const [crewLoading, setCrewLoading] = useState(true)
    const [crewError, setCrewError] = useState('')


    const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 700px)').matches)
    const pageHeading = useRef(null)
    const navigationOpen = mobile && menuOpen && !volunteerPreview
    const navigationRef = useAccessibleDialog({ enabled: navigationOpen, onClose: () => setMenuOpen(false) })

    useEffect(() => {
        const query = window.matchMedia('(max-width: 700px)')
        function sync() {
            setMobile(query.matches)
            setMenuOpen(false)
        }
        query.addEventListener('change', sync)
        return () => query.removeEventListener('change', sync)
    }, [])

    function navigate(label) {
        setActivePage(label)
        setMenuOpen(false)
        requestAnimationFrame(() => pageHeading.current?.focus())
    }

    function openAddTask() {
        setEditingTask(null)
        setShowAddTask(true)
    }

    function openEditTask(task) {
        setEditingTask(task)
        setShowAddTask(true)
    }

    function closeTaskModal() {
        setShowAddTask(false)
        setEditingTask(null)
    }


    useEffect(() => {
        const unsubscribe = onSnapshot(
            collection(db, 'tasks'),
            snapshot => {
                const nextTasks = snapshot.docs.map(document => ({
                    id: document.id,
                    ...document.data()
                }))

                setTasks(nextTasks)
                setTasksLoading(false)
                setTasksError('')
            },
            error => {
                console.error('Task listener failed:', error)
                setTasksError('Unable to load tasks from Firestore.')
                setTasksLoading(false)
            }
        )

        return () => unsubscribe()
    }, [])



    useEffect(() => {
        const unsubscribe = onSnapshot(
            collection(db, 'users'),
            snapshot => {
                const members = snapshot.docs.map(document => ({
                    ...document.data(),
                    id: document.id
                }))

                const names = {}

                members.forEach(member => {
                    names[member.id] =
                        member.displayName || 'Unnamed crew member'
                })

                setCrew(members)
                setCrewNames(names)
                setCrewLoading(false)
                setCrewError('')
            },
            error => {
                console.error('Unable to load crew:', error)
                setCrewError('Unable to load the crew directory.')
                setCrewLoading(false)
            }
        )

        return () => unsubscribe()
    }, [])





    useEffect(() => {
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
                    task.completedAt
                )

                for (const task of completedTasks) {
                    if (cancelled) break

                    try {
                        // Only access Firestore if the
                        // schedule is missing or outdated.
                        if (needsScheduleUpdate(task)) {
                            await scheduleCompletedTask(task.id)
                            continue
                        }

                        if (cancelled) break

                        // Only attempt a reset when due.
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

        // Check immediately.
        checkRecurringMissions()

        // Check local task data every 60 seconds.
        const interval = setInterval(
            checkRecurringMissions,
            60000
        )

        return () => {
            cancelled = true
            clearInterval(interval)
        }
    }, [tasks])





    const activeTasks = tasks.filter(task => task.active === true)


    const available = activeTasks.filter(
        task => task.status === 'available'
    ).length

    const inProgress = activeTasks.filter(
        task => task.status === 'in-progress'
    ).length

    const completed = activeTasks.filter(
        task => task.status === 'completed'
    ).length

    const filteredTasks = activeTasks.filter(
        task => taskFilter === 'all' || task.status === taskFilter
    )

    async function handleSignOut() {
        try {
            await signOut(auth)
        } catch (error) {
            console.error('Sign out failed:', error)
        }
    }


    if (volunteerPreview) {
        return (
            <Suspense fallback={<main style={{ padding: 24 }}><p role="status">Loading volunteer view...</p><button onClick={() => setVolunteerPreview(false)}>Back to dashboard</button></main>}>
            <VolunteerDashboard
                profile={profile}
                tasks={tasks}
                onBack={() => {
                    setVolunteerPreview(false)
                    requestAnimationFrame(() => pageHeading.current?.focus())
                }}
                onSignOut={handleSignOut}
            />
            <PreviewFocus />
            </Suspense>
        )
    }


    return (
        <div className="stewardz-app">
            <div className="sidebar-shell" ref={navigationRef} role={navigationOpen ? 'dialog' : undefined} aria-modal={navigationOpen ? true : undefined} aria-label={navigationOpen ? 'Main navigation' : undefined} tabIndex={navigationOpen ? -1 : undefined}>
            <aside id="stewardz-navigation" inert={mobile && !navigationOpen} className={`stewardz-sidebar ${navigationOpen ? 'open' : ''}`}>
                {navigationOpen && <button type="button" className="sidebar-close-button" data-dialog-initial-focus aria-label="Close navigation" onClick={() => setMenuOpen(false)}><X size={22} /></button>}
                <div className="sidebar-brand">
                    <span>SUNBREWED HOMESTEAD</span>
                    <h1>LAND<br />STEWARDZ!</h1>
                    <p>GET DIRTY. DO GOOD.</p>
                </div>

                <nav aria-label="Main navigation">
                    {navigation.map(({ label, icon: Icon }) => (

                        <button
                            key={label}
                            className={`nav-link ${activePage === label ? 'active' : ''
                                }`}
                            type="button"
                            aria-current={activePage === label ? 'page' : undefined}
                            onClick={() => navigate(label)}
                        >
                            <Icon size={19} />
                            {label}
                        </button>
                    ))}


                    <button
                        type="button"
                        className="nav-link"
                        onClick={() => {
                            setVolunteerPreview(true)
                            setMenuOpen(false)
                            requestAnimationFrame(() => document.querySelector('.volunteer-header-actions > button:first-of-type')?.focus())
                        }}
                    >
                        <Sprout size={19} />
                        VOLUNTEER VIEW
                    </button>

                </nav>

                <div className="sidebar-footer">
                    <span>CREW MEMBER</span>
                    <strong>{profile.displayName || 'Steward'}</strong>
                    <small>{profile.role.toUpperCase()}</small>

                    <button onClick={handleSignOut} className="signout-button">
                        <LogOut size={17} />
                        Sign out
                    </button>
                </div>
            </aside>

            {navigationOpen && (
                <div className="sidebar-backdrop" aria-hidden="true" onClick={() => setMenuOpen(false)} />
            )}
            </div>

            <main className="stewardz-main">
                <header className="dashboard-topbar">
                    <button
                        className="mobile-menu-button"
                        type="button"
                        aria-controls="stewardz-navigation"
                        aria-expanded={navigationOpen}
                        onClick={() => setMenuOpen(!menuOpen)}
                        aria-label={menuOpen ? 'Close menu' : 'Open menu'}
                    >
                        {menuOpen ? <X /> : <Menu />}
                    </button>

                    <div>
                        <span className="dashboard-eyebrow">
                            THE HOMESTEAD CONTROL ROOM
                        </span>
                        <h2 ref={pageHeading} tabIndex={-1}>{activePage.toUpperCase()}</h2>
                    </div>

                    <div className="dashboard-topbar-actions">
                        <QuickThemeSwitcher />

                        <span className="role-tag">
                            {profile.role === 'executive'
                                ? 'EXECUTIVE ACCESS'
                                : 'BOARD ACCESS'}
                        </span>
                    </div>
                </header>

                <Suspense fallback={<p role="status">Loading {activePage.toLowerCase()}...</p>}>
                {activePage === 'Dashboard' ? (
                    <>
                        <section className="dashboard-welcome">
                            <span>WELCOME BACK, STEWARD!</span>
                            <h3>GOOD THINGS GROW WHEN WE WORK TOGETHER.</h3>
                            <p>
                                Here's what's happening around the homestead.
                            </p>
                        </section>



                        <section className="dashboard-stats">
                            <StatCard
                                label="TOTAL TASKS"
                                value={activeTasks.length}
                                color="yellow"
                                icon={ClipboardList}
                                active={taskFilter === 'all'}
                                onClick={() => setTaskFilter('all')}
                            />

                            <StatCard
                                label="AVAILABLE"
                                value={available}
                                color="teal"
                                icon={Sprout}
                                active={taskFilter === 'available'}
                                onClick={() => setTaskFilter('available')}
                            />

                            <StatCard
                                label="IN PROGRESS"
                                value={inProgress}
                                color="orange"
                                icon={History}
                                active={taskFilter === 'in-progress'}
                                onClick={() => setTaskFilter('in-progress')}
                            />

                            <StatCard
                                label="COMPLETED"
                                value={completed}
                                color="green"
                                icon={Egg}
                                active={taskFilter === 'completed'}
                                onClick={() => setTaskFilter('completed')}
                            />
                        </section>



                        <section className="tasks-panel">
                            <div className="panel-heading">
                                <div>
                                    <span>THE DAILY GRIND</span>
                                    <h3>
                                        {taskFilter === 'all'
                                            ? "TODAY'S TASK BOARD"
                                            : `${taskFilter.replace('-', ' ').toUpperCase()} TASKS`}
                                    </h3>
                                </div>

                                <button
                                    className="add-task-button"
                                    onClick={openAddTask}
                                >
                                    <Plus size={18} />
                                    MANAGE TASKS
                                </button>


                            </div>


                            {tasksLoading && <p>Loading homestead tasks...</p>}

                            {tasksError && (
                                <p role="alert">{tasksError}</p>
                            )}

                            {!tasksLoading && !tasksError && filteredTasks.length === 0 && (
                                <p>
                                    {taskFilter === 'all'
                                        ? 'No tasks yet. Create the first mission!'
                                        : 'No tasks match this status.'}
                                </p>
                            )}


                            <div className="task-list">
                                {filteredTasks.map(task => {
                                    const { Icon, color } = getTaskAppearance(task.category)

                                    return (
                                        <article className="task-row" key={task.id}>
                                            <div className={`task-icon ${color}`}>                                                <Icon size={23} />
                                            </div>

                                            <div className="task-info">
                                                <h4>{task.title}</h4>

                                                <p>
                                                    {task.category}
                                                    {task.assignedTo &&
                                                        ` · ${crewNames[task.assignedTo] || 'Unknown crew member'}`}
                                                </p>

                                                <RecurrenceIndicator task={task} />
                                            </div>


                                            <span className={`task-status ${task.status}`}>
                                                {task.status.replace('-', ' ')}
                                            </span>
                                        </article>
                                    )
                                })}
                            </div>
                        </section>
                    </>

                ) : activePage === 'Tasks' ? (

                    <TasksPage
                        tasks={tasks}
                        onAddTask={openAddTask}
                        onEditTask={openEditTask}
                    />


                ) : activePage === 'Activity' ? (
                    <ActivityPage crewNames={crewNames} />
                ) : activePage === 'Volunteers' ? (
                    crewLoading ? (
                        <section className="placeholder-panel">
                            <h2>LOADING CREW...</h2>
                            <p>Getting the crew directory ready.</p>
                        </section>
                    ) : crewError ? (
                        <section className="placeholder-panel" role="alert">
                            <h2>UNABLE TO LOAD CREW</h2>
                            <p>{crewError}</p>
                        </section>

                    ) : (
                        <CrewPage
                            crew={crew}
                            profile={profile}
                        />
                    )
                ) : activePage === 'Settings' ? (
                    <section className="settings-page">
                        <header className="settings-page-heading">
                            <span>MAKE IT YOUR OWN</span>
                            <h2>SETTINGS</h2>
                            <p>
                                Customize your Land Stewardz experience.
                            </p>
                        </header>

                        <ThemeSwitcher />
                    </section>
                ) : (

                    <section className="placeholder-panel">

                        <h3>{activePage.toUpperCase()}</h3>
                        <p>This section is coming next.</p>
                    </section>
                )}

                </Suspense>
            </main>

            {showAddTask && (
                <AddTaskModal
                    key={editingTask?.id || 'new-task'}
                    task={editingTask}
                    onClose={closeTaskModal}
                />
            )}

        </div>
    )
}



function StatCard({
    label,
    value,
    color,
    icon: Icon,
    active,
    onClick
}) {
    return (
        <button
            type="button"
            className={`stat-card ${color} ${active ? 'selected' : ''}`}
            onClick={onClick}
            aria-pressed={active}
            aria-label={`Show ${label.toLowerCase()} tasks`}
        >
            <Icon size={24} strokeWidth={2.5} />
            <strong>{String(value).padStart(2, '0')}</strong>
            <span>{label}</span>
        </button>
    )
}


function getTaskAppearance(category) {
    switch (category) {
        case 'Watering':
            return { Icon: Droplets, color: 'teal' }
        case 'Animal Care':
            return { Icon: Egg, color: 'orange' }
        case 'Composting':
            return { Icon: Sprout, color: 'purple' }
        case 'Gardening':
            return { Icon: Sprout, color: 'green' }
        default:
            return { Icon: ClipboardList, color: 'teal' }
    }
}

