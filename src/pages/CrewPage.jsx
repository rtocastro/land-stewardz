import { useState } from 'react'
import { Users, UserCheck, ShieldCheck, UserX, UserRound, Clock, Pencil } from 'lucide-react'
import { auth } from '../firebase'
import EditCrewModal from '../components/EditCrewModal'
import './CrewPage.css'

const statusOf = m => m.pendingApproval === true ? 'pending' : m.active === true ? 'active' : 'inactive'
export default function CrewPage({ crew = [] }) {
  const [search,setSearch] = useState('')
  const [roleFilter,setRoleFilter] = useState('all')
  const [statusFilter,setStatusFilter] = useState('all')
  const [editing,setEditing] = useState(null)
  const uid = auth.currentUser?.uid
  const canManage = crew.some(m=>m.id===uid&&m.role==='executive'&&statusOf(m)==='active')
  const count = status => crew.filter(m=>statusOf(m)===status).length
  const pending = count('pending')
  const stats = [['TOTAL CREW',crew.length,Users,'yellow'],['ACTIVE CREW',count('active'),UserCheck,'teal'],['COORDINATORS',crew.filter(m=>statusOf(m)==='active'&&['executive','board'].includes(m.role)).length,ShieldCheck,'orange'],['INACTIVE',count('inactive'),UserX,'purple'],['PENDING APPROVAL',pending,Clock,'yellow']]
  function reset(){setSearch('');setRoleFilter('all');setStatusFilter('all')}
  const sorted = crew.filter(m=>(m.displayName||'Unnamed crew member').toLowerCase().includes(search.trim().toLowerCase())&&(roleFilter==='all'||m.role===roleFilter)&&(statusFilter==='all'||statusOf(m)===statusFilter)).sort((a,b)=>Number(statusOf(b)==='pending')-Number(statusOf(a)==='pending')||(a.displayName||'').localeCompare(b.displayName||''))
  return <section className="crew-page"><header className="crew-page-heading"><span>THE PEOPLE BEHIND THE PLANTS</span><h2>CREW CONTROL</h2><p>Manage the people who make the homestead grow.</p></header>
    <div className="crew-stats">{stats.map(([label,value,Icon,color])=><article key={label} className={`crew-stat ${color}`}><Icon size={25}/><strong>{value}</strong><span>{label}</span></article>)}</div>
    {pending>0&&<section className="crew-review-banner"><div><strong>NEW CREW MEMBERS ARE WAITING!</strong><p>{pending} pending {pending===1?'application':'applications'}</p></div><button type="button" onClick={()=>{reset();setStatusFilter('pending')}}>REVIEW APPLICATIONS</button></section>}
    <section className="crew-directory"><div className="crew-directory-heading"><h3>CREW DIRECTORY</h3><span>{sorted.length} OF {crew.length} MEMBERS</span></div>
      <div className="crew-filters"><div className="crew-filter-field crew-search-field"><label htmlFor="crew-search">SEARCH CREW</label><input id="crew-search" type="search" placeholder="Search crew members..." value={search} onChange={e=>setSearch(e.target.value)}/></div>
      <div className="crew-filter-field"><label htmlFor="crew-role-filter">ROLE</label><select id="crew-role-filter" value={roleFilter} onChange={e=>setRoleFilter(e.target.value)}><option value="all">All roles</option><option value="executive">Executive</option><option value="board">Board</option><option value="volunteer">Volunteer</option></select></div>
      <div className="crew-filter-field"><label htmlFor="crew-status-filter">STATUS</label><select id="crew-status-filter" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option><option value="pending">Pending approval</option></select></div><button className="crew-reset-filters" type="button" onClick={reset}>RESET</button></div>
      {sorted.length===0?<div className="crew-empty"><Users size={32}/><p>{statusFilter==='pending'&&pending===0?'You’re all caught up! No pending applications.':crew.length===0?'No crew members to display.':'No crew members match your filters.'}</p></div>:<div className="crew-list">{sorted.map(m=><article key={m.id} className="crew-member"><div className={`crew-avatar ${m.role}`}><UserRound size={25}/></div><div className="crew-member-info"><h4>{m.displayName||'Unnamed crew member'}{m.id===uid&&<span className="crew-self-tag">YOU</span>}</h4><span className={`crew-role ${m.role}`}>{m.role||'Unknown role'}</span></div><span className={`crew-status ${statusOf(m)}`}>{statusOf(m).toUpperCase()}</span>{canManage&&<button type="button" className="crew-edit-button" onClick={()=>setEditing(m)} aria-label={`${statusOf(m)==='pending'?'Review':'Edit'} ${m.displayName}`}><Pencil size={16}/>{statusOf(m)==='pending'?'REVIEW':'EDIT'}</button>}</article>)}</div>}
    </section>{canManage&&editing&&<EditCrewModal key={editing.id} member={editing} onClose={()=>setEditing(null)}/>}</section>
}
