import {completeLogin,returnRoute,href} from './urlEngine';
import {customerMessage} from '../infrastructure/customerMessages';
import {useEffect,useState,type FormEvent} from 'react';
import {jsonStagingClient as api,type AccountProfile,type DemoIdentity} from '../infrastructure/jsonStagingClient';

export default function AccountWorkspace({admin=false,onPreview,onIdentityChange}:{admin?:boolean;onPreview?:()=>void;onIdentityChange?:()=>void}){
 const [user,setUser]=useState<DemoIdentity>(null),[profile,setProfile]=useState<AccountProfile|null>(null);
 const [accounts,setAccounts]=useState<AccountProfile[]>([]),[dashboard,setDashboard]=useState<Awaited<ReturnType<typeof api.dashboard>>|null>(null);
 const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [available,setAvailable]=useState(false),[guestChecked,setGuestChecked]=useState(false);
 const [register,setRegister]=useState(false),[form,setForm]=useState({username:'',display_name:'',password:'',role:'farmer'});
 const [pw,setPw]=useState({current:'',next:''});
 async function load(identity:DemoIdentity){
  setUser(identity);setProfile(null);setDashboard(null);setAccounts([]);
  if(!identity)return;
  if(admin){if(identity.role==='admin')setAccounts((await api.accounts()).accounts);return;}
  const summary=await api.dashboard();setDashboard(summary);
  setProfile((await api.profile()).profile);
 }
 async function task(fn:()=>Promise<void>){setBusy(true);setError('');setNotice('');try{await fn();}catch(e){setError(e instanceof Error?e.message:'Account service unavailable');}finally{setBusy(false);}}
 useEffect(()=>{void task(async()=>{try{await api.initialize();const r=await api.identity();setAvailable(true);if(r.identity&&!admin&&completeLogin())return;await load(r.identity);}finally{setReady(true);}});},[admin]);
 function submit(e:FormEvent){e.preventDefault();void task(async()=>{
  if(register){const r=await api.register(form);setNotice(r.status==='pending_admin_approval'?'Registration saved. An administrator must approve access. Identity is not verified.':r.status);setRegister(false);setForm({...form,password:''});}
  else{const identity=await api.login(form.username,form.password);setForm({...form,password:''});if(identity&&!admin&&completeLogin())return;await load(identity);onIdentityChange?.();}
 });}
 function save(e:FormEvent){e.preventDefault();if(!profile)return;void task(async()=>{setProfile((await api.saveProfile({display_name:profile.display_name,district:profile.district,language:profile.language})).profile);setNotice('Profile saved.');});}
 return <section className="surface-card workspace-form kg-account-card"><h1>{admin?'User management':'My account'}</h1><p>Sign in to manage your farm and account. New accounts require approval.</p>{!admin&&returnRoute(new URLSearchParams(window.location.search).get('returnTo'))&&<p role="note">After sign-in, you will return to the page you were visiting. <a href={href(returnRoute(new URLSearchParams(window.location.search).get('returnTo'))!)}>Return without signing in</a></p>}
 {error&&<p className="kg-form-alert" role="alert">{customerMessage(error)}</p>}{notice&&<p role="status">{notice}</p>}{ready&&!available&&<button type="button" className="btn btn-soft" disabled={busy} onClick={()=>void task(async()=>{setAvailable(false);await api.initialize();const r=await api.identity();setAvailable(true);if(r.identity&&!admin&&completeLogin())return;await load(r.identity);})}>Try again</button>}
 {!ready?<p role="status">Checking account…</p>:!user?<form className="workspace-form" onSubmit={submit}>
 <h2>{register?'Create account':'Sign in'}</h2><fieldset disabled={!available||busy} className="kg-auth-fields">
 <label>Username<input required maxLength={79} autoComplete="username" value={form.username} onChange={e=>setForm({...form,username:e.target.value})}/></label>
 {register&&<><label>Display name<input required maxLength={100} value={form.display_name} onChange={e=>setForm({...form,display_name:e.target.value})}/></label><label>Account type<select value={form.role} onChange={e=>setForm({...form,role:e.target.value})}><option value="farmer">Farmer</option><option value="buyer">Buyer</option></select></label></>}
 <label>Password<input type="password" required minLength={register?12:undefined} maxLength={register?72:200} autoComplete={register?'new-password':'current-password'} value={form.password} onChange={e=>setForm({...form,password:e.target.value})}/></label>
 <button className="btn btn-primary" disabled={busy}>{register?'Request account':'Sign in'}</button></fieldset>
 {!admin&&<button className="btn btn-soft" type="button" disabled={!available||busy} onClick={()=>{setRegister(!register);setForm({...form,password:''});}}>{register?'Back to sign in':'Create account'}</button>}
 {!admin&&onPreview&&<div className="kg-guest-panel"><label><input type="checkbox" checked={guestChecked} onChange={e=>setGuestChecked(e.target.checked)}/> Temporarily skip login (guest preview)</label><p>Review the interface without creating an account session. Private records, admin controls and transactions remain protected.</p><button className="btn btn-soft" type="button" disabled={!guestChecked} onClick={onPreview}>Continue as guest</button></div>}
 </form>:<>
 <p>Signed in as {user.name} · {user.role}</p><button className="btn btn-soft" disabled={busy} onClick={()=>void task(async()=>{await api.logout();await load(null);onIdentityChange?.();})}>Sign out</button>
 {admin?<>{user.role!=='admin'?<p>Administrator access required.</p>:accounts.map(a=><article key={a.username} className="connected-record"><strong>{a.display_name} · {a.username}</strong><p>{a.role} · {a.active?'Active':'Pending or suspended'} · identity not verified</p>{!['admin','editor'].includes(a.role)&&a.username!==user.name&&<button className="btn btn-soft" disabled={busy} onClick={()=>void task(async()=>{await api.accountActive(a.username,!a.active);setAccounts((await api.accounts()).accounts);})}>{a.active?'Suspend':'Approve access'}</button>}</article>)}</>:<>
 {dashboard&&<><h2>My records</h2><div className="kg-connected-grid">{dashboard.collections.map(c=><div className="surface-card kg-connected-tile" key={c.domain}><strong>{c.domain}</strong><span>{c.count} records</span></div>)}</div></>}
 {profile&&<form className="workspace-form" onSubmit={save}><h2>Profile</h2><label>Display name<input required maxLength={100} value={profile.display_name} onChange={e=>setProfile({...profile,display_name:e.target.value})}/></label><label>District<input maxLength={100} value={profile.district} onChange={e=>setProfile({...profile,district:e.target.value})}/></label><label>Preferred language<select value={profile.language} onChange={e=>setProfile({...profile,language:e.target.value})}><option value="en">English</option><option value="mr">मराठी</option><option value="hi">हिन्दी</option></select></label><button className="btn btn-primary" disabled={busy}>Save profile</button></form>}
 {profile&&<form className="workspace-form" onSubmit={e=>{e.preventDefault();void task(async()=>{await api.changePassword(pw.current,pw.next);setPw({current:'',next:''});await api.initialize();await load(null);onIdentityChange?.();setNotice('Password changed. Sign in again.');});}}><h2>Change password</h2><label>Current password<input type="password" required autoComplete="current-password" value={pw.current} onChange={e=>setPw({...pw,current:e.target.value})}/></label><label>New password<input type="password" required minLength={12} maxLength={72} autoComplete="new-password" value={pw.next} onChange={e=>setPw({...pw,next:e.target.value})}/></label><button disabled={busy} className="btn btn-primary">Change password</button></form>}
 </>}
 </>}
 </section>;
}
