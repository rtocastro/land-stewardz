import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import { auth } from '../firebase'
import { updateCrewMember } from '../services/crewAdministration'
import useAccessibleDialog from '../hooks/useAccessibleDialog'
import './EditCrewModal.css'

export default function EditCrewModal({ member, onClose }) {
  const [displayName,setName] = useState(member.displayName || '')
  const [role,setRole] = useState(member.role)
  const [active,setActive] = useState(member.active === true)
  const [saving,setSaving] = useState(false)
  const [error,setError] = useState('')
  const pendingSave = useRef(false)
  function requestClose() { if (!pendingSave.current) onClose(false) }
  const dialogRef = useAccessibleDialog({ onClose: requestClose, canClose: !saving })
  const self = auth.currentUser?.uid === member.id
  const pending = member.pendingApproval === true
  async function save(decision = null) {
    if (pendingSave.current) return
    if (!window.confirm(decision ? `${decision === 'approve' ? 'Approve' : 'Decline'} ${member.displayName}?` : `Save changes for ${member.displayName}?`)) return
    pendingSave.current = true
    setSaving(true); setError('')
    try { await updateCrewMember(member,{displayName,role,active},decision); onClose(true) }
    catch(err) { setError(err.code === 'permission-denied' ? 'Permission denied. Check your account and deployed rules.' : err.message || 'Unable to save.') }
    finally { pendingSave.current = false; setSaving(false) }
  }
  return <div className="crew-edit-overlay"><section className="crew-edit-modal" role="dialog" aria-modal="true" aria-labelledby="crew-edit-title" ref={dialogRef} tabIndex={-1}>
    <header><h2 id="crew-edit-title">{pending?'REVIEW APPLICATION':'EDIT CREW MEMBER!'}</h2><button data-dialog-initial-focus type="button" aria-label="Close" disabled={saving} onClick={requestClose}><X size={22}/></button></header>
    <form onSubmit={e=>{e.preventDefault(); if(!pending)save()}}>
      {pending ? <><h3>{member.displayName}</h3><p>Confirm this person's identity before granting volunteer access. Declining retains an inactive profile.</p><p className="crew-edit-warning">Approval grants access to volunteer missions.</p></> : <>
      <label htmlFor="crew-edit-name">Display name</label><input id="crew-edit-name" required maxLength={100} value={displayName} onChange={e=>setName(e.target.value)} disabled={saving}/>
      <label htmlFor="crew-edit-role">Role</label><select id="crew-edit-role" value={role} onChange={e=>setRole(e.target.value)} disabled={saving||self}><option value="volunteer">Volunteer</option><option value="board">Board</option><option value="executive">Executive</option></select>
      <label htmlFor="crew-edit-active">Status</label><select id="crew-edit-active" value={active?'active':'inactive'} onChange={e=>setActive(e.target.value==='active')} disabled={saving||self}><option value="active">Active</option><option value="inactive">Inactive</option></select>
      {self&&<p>You can edit your name, but not your own permissions.</p>}{!active&&!self&&<p className="crew-edit-warning">Inactive members lose access. Existing mission assignments remain.</p>}{role==='executive'&&member.role!=='executive'&&<p className="crew-edit-warning">Executives can administer other accounts.</p>}
      </>}
      {error&&<p role="alert" className="crew-edit-error">{error}</p>}
      <div className="crew-edit-actions"><button type="button" disabled={saving} onClick={requestClose}>CANCEL</button>{pending?<><button type="button" disabled={saving} onClick={()=>save('decline')}>DECLINE</button><button className="primary" type="button" disabled={saving} onClick={()=>save('approve')}>{saving?'SAVING...':'APPROVE'}</button></>:<button className="primary" type="submit" disabled={saving}>{saving?'SAVING...':'SAVE CHANGES'}</button>}</div>
    </form></section></div>
}
