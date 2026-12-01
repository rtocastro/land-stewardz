
import {
    Users,
    UserCheck,
    ShieldCheck,
    UserX,
    UserRound
} from 'lucide-react'

import './CrewPage.css'

export default function CrewPage({ crew = [] }) {
    const totalCrew = crew.length

    const activeCrew = crew.filter(
        member => member.active === true
    ).length

    const coordinators = crew.filter(
        member =>
            member.active === true &&
            ['executive', 'board'].includes(member.role)
    ).length

    const inactiveCrew = crew.filter(
        member => member.active === false
    ).length

    const sortedCrew = [...crew].sort((a, b) =>
        (a.displayName || '').localeCompare(
            b.displayName || ''
        )
    )

    const stats = [
        {
            label: 'TOTAL CREW',
            value: totalCrew,
            Icon: Users,
            color: 'yellow'
        },
        {
            label: 'ACTIVE CREW',
            value: activeCrew,
            Icon: UserCheck,
            color: 'teal'
        },
        {
            label: 'COORDINATORS',
            value: coordinators,
            Icon: ShieldCheck,
            color: 'orange'
        },
        {
            label: 'INACTIVE',
            value: inactiveCrew,
            Icon: UserX,
            color: 'purple'
        }
    ]

    return (
        <section className="crew-page">
            <header className="crew-page-heading">
                <span>THE PEOPLE BEHIND THE PLANTS</span>
                <h2>CREW CONTROL</h2>
                <p>
                    Manage the people who make
                    the homestead grow.
                </p>
            </header>

            <div className="crew-stats">
                {stats.map(({ label, value, Icon, color }) => (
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

            <section className="crew-directory">
                <div className="crew-directory-heading">
                    <h3>CREW DIRECTORY</h3>
                    <span>{totalCrew} MEMBERS</span>
                </div>

                {sortedCrew.length === 0 ? (
                    <div className="crew-empty">
                        <Users size={32} />
                        <p>No crew members to display.</p>
                    </div>
                ) : (
                    <div className="crew-list">
                        {sortedCrew.map(member => (
                            <article
                                className="crew-member"
                                key={member.id}
                            >
                                <div className={`crew-avatar ${member.role}`}>
                                    <UserRound size={25} />
                                </div>

                                <div className="crew-member-info">
                                    <h4>
                                        {member.displayName ||
                                            'Unnamed crew member'}
                                    </h4>

                                    <span className={`crew-role ${member.role}`}>
                                        {member.role || 'Unknown role'}
                                    </span>
                                </div>

                                <span
                                    className={`crew-status ${
                                        member.active === true
                                            ? 'active'
                                            : 'inactive'
                                    }`}
                                >
                                    {member.active === true
                                        ? 'ACTIVE'
                                        : 'INACTIVE'}
                                </span>
                            </article>
                        ))}
                    </div>
                )}
            </section>
        </section>
    )
}
