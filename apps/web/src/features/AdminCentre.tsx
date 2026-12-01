import {customerMessage} from '../infrastructure/customerMessages';
import {useEffect,useState} from 'react';
import {jsonStagingClient as api,type DemoIdentity} from '../infrastructure/jsonStagingClient';
import {href} from './urlEngine';
import registry from '../config/module-registry.json';
export default function AdminCentre(){
 const [user,setUser]=useState<DemoIdentity>(null),[ready,setReady]=useState(false),[error,setError]=useState('');
 const [accounts,setAccounts]=useState<Awaited<ReturnType<typeof api.accounts>>|null>(null);
 useEffect(()=>{void(async()=>{try{await api.initialize();const r=await api.identity();setUser(r.identity);if(r.identity?.role==='admin')setAccounts(await api.accounts());}catch(e){setError(e instanceof Error?e.message:'Admin service unavailable');}finally{setReady(true);}})();},[]);
 const links=[['account-admin','User management'],['admin','Module controls'],['operations','Imports and operational health'],['buy-sell-marketplace','Produce offer review'],...registry.modules.filter(m=>[5,7,8,9,10,12,13,15,16,17,19,22,24].includes(m.id)).map(m=>[m.key,m.name])];
 return <section className="surface-card workspace-form"><h1>Administration</h1>{error&&<p role="alert">{user?.role==='admin'?error:customerMessage(error)}</p>}{!ready?<p role="status">Checking administrator access…</p>:!user?<p><a href={href('account')}>Sign in</a> to continue.</p>:!['admin','editor'].includes(user.role)?<p>Administrator or editor access required.</p>:<>
 <p>Signed in as {user.name} · {user.role}. Each linked workflow enforces its own server-side permissions.</p>
 {accounts&&<p>{accounts.accounts.length} accounts · {accounts.accounts.filter(a=>a.active).length} active · {accounts.accounts.filter(a=>!a.active).length} pending or suspended</p>}
 <div className="kg-connected-grid">{links.filter(([key])=>user.role==='admin'||!['account-admin','admin'].includes(key)).map(([key,name])=><a key={key} href={href(key)} className="surface-card kg-connected-tile"><strong>{name}</strong></a>)}</div>
 </>}</section>;
}
