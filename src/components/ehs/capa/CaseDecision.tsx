'use client';
import {RotateCcw,Ban} from 'lucide-react';
import {useState} from 'react';
import {push,ref,runTransaction} from 'firebase/database';
import {rtdb} from '@/lib/rtdb';
import {useAuth} from '@/contexts/auth-provider';
import {CAPA_STAGES} from '@/lib/ehs-observations';
import {canReopen,decideCase} from '@/lib/case-decision';
import type {CapaStage,EhsObservation} from '@/lib/types';

export default function CaseDecision({obs,stage,onResume}:{obs:EhsObservation;stage:CapaStage;onResume:(s:CapaStage)=>void}){
 const {user,users}=useAuth();
 const [reason,setReason]=useState('');
 const [open,setOpen]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [target,setTarget]=useState<CapaStage>(obs.currentStage);
 if(!user)return null;
 const closed=obs.status==='Closed';
 const inv=obs.stages.Investigation;
 const permitted=canReopen(user.role)||(!closed&&inv?.assigneeId===user.id&&['Pending','Returned'].includes(inv.status));
 if(!closed&&(stage!=='Investigation'||obs.currentStage!==stage||!permitted))return null;
 const action=closed?'Reopen observation':'Close as irrelevant';
 const choices=CAPA_STAGES.slice(1,CAPA_STAGES.indexOf(obs.currentStage)+1).filter(s=>obs.stages[s]);
 async function confirm(){
  if(!user||busy)return;
  setBusy(true);setError('');
  try{
   const path=ref(rtdb,'ehs/observations/'+obs.id);
   const id=push(path).key!;
   const now=new Date().toISOString();
   const result=await runTransaction(path,current=>{
    if(!current||current.lastUpdated!==obs.lastUpdated||current.status!==obs.status)return;
    return decideCase(current,user,closed?target:'Investigation',closed,reason,id,now);
   },{applyLocally:false});
   if(!result.committed)throw Error('Case changed. Reopen the record and check before retrying.');
   if(closed)onResume(target);
   setOpen(false);setReason('');
  }catch(e){setError(e instanceof Error?e.message:'Unable to save decision.')}
  finally{setBusy(false)}
 }
 return <section className="mb-3 rounded-lg border bg-white p-3 text-sm">
 {obs.irrelevant&&<p className="mb-2 whitespace-pre-wrap break-words"><strong>Closed/Irrelevant</strong> · {users.find(u=>u.id===obs.irrelevant?.by)?.name||'Former user'} · {new Date(obs.irrelevant.at).toLocaleString()}<br/>{obs.irrelevant.reason}</p>}
 {permitted&&!open&&<button type="button" className={'inline-flex items-center gap-2 rounded-lg px-4 py-2.5 font-semibold text-white shadow-sm '+(closed?'bg-blue-700 hover:bg-blue-800':'bg-amber-800 hover:bg-amber-900')} onClick={()=>{setTarget(obs.currentStage);setOpen(true)}}>{closed?<RotateCcw size={18}/>:<Ban size={18}/>}{action}</button>}
 {permitted&&open&&<div className="space-y-2">
 {closed?<><label>Resume from <select className="rounded border p-2" value={target} onChange={e=>setTarget(e.target.value as CapaStage)}>{choices.map(s=><option key={s}>{s}</option>)}</select></label><p>Data and attachments stay saved. This stage and subsequent stages will need approval again.</p></>:<p>Save any draft first. This closes the case without completing later stages. Existing attachments stay on the case.</p>}
 <textarea className="block w-full rounded border p-2" aria-label="Decision reason" maxLength={2000} placeholder="Required reason and supporting document reference" value={reason} onChange={e=>setReason(e.target.value)}/>
 {error&&<p role="alert">{error}</p>}
 <button type="button" className="mr-3 rounded bg-blue-700 p-2 text-white disabled:opacity-50" disabled={busy||!reason.trim()||(closed&&!choices.includes(target))} onClick={confirm}>Confirm · {action}</button>
 <button type="button" disabled={busy} onClick={()=>setOpen(false)}>Cancel</button></div>}
 </section>
}