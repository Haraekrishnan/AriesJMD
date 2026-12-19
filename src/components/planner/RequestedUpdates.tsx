'use client';
import {useMemo,useState} from 'react';
import {Bell,Send} from 'lucide-react';
import {format,parseISO} from 'date-fns';
import {push,ref,update} from 'firebase/database';
import {rtdb} from '@/lib/rtdb';
import {useAuth} from '@/contexts/auth-provider';
import {usePlanner} from '@/contexts/planner-provider';
import {useToast} from '@/hooks/use-toast';
import {dayRows,dayChanges,statuses,type DayRow,type TaskStatus} from './daily-model';
import {delegatedFollowUp} from './delegated-follow-up';
import {taskLink} from './planner-visibility';
import {openDelegation} from './supervisor-tasks';

export default function RequestedUpdates({uid}:{uid:string}){
 const {plannerEvents,dailyPlannerComments}=usePlanner();
 const {users}=useAuth();
 const [pending,setPending]=useState<DayRow|null>(null);
 const items=useMemo(()=>{
   const mine=new Map(plannerEvents.filter(e=>e.userId===uid&&e.creatorId!==uid).map(e=>[e.id,e]));
   return dailyPlannerComments.flatMap(block=>{
     if(block.id!==block.day+'_'+uid||!Number.isFinite(Date.parse(block.day)))return [];
     const ids=new Set(Object.values(block.comments||{}).map(c=>c.eventId));
     const events=Array.from(ids).flatMap(id=>{
       const e=mine.get(id);
       return e&&openDelegation(e,block.day,e.creatorId)?[e]:[];
     });
     return dayRows(events,[block],block.day,uid).filter(r=>r.last&&delegatedFollowUp(r.event,r.day,r.comments).state==='awaiting-reply');
   }).sort((a,b)=>b.last!.date.localeCompare(a.last!.date));
 },[plannerEvents,dailyPlannerComments,uid]);
 const rows=pending&&!items.some(r=>r.day===pending.day&&r.event.id===pending.event.id)?[...items,pending]:items;
 if(!rows.length)return null;
 return <section className="rounded-xl border border-blue-200 border-t-2 border-t-blue-600 bg-white p-4 text-slate-900">
 <h2 className="flex items-center gap-2 font-semibold"><Bell className="h-5 w-5 text-orange-600"/> Updates requested from me ({rows.length})</h2>
 <div className="max-h-[60vh] overflow-y-auto">{rows.map(row=><Request key={row.event.id+row.day} row={row} uid={uid} saving={!!pending} setPending={setPending} name={users.find(u=>u.id===row.event.creatorId)?.name||'Former user'}/>)}</div></section>;
}
function Request({row,uid,name,saving,setPending}:{saving:boolean;setPending:(row:DayRow|null)=>void;row:DayRow;uid:string;name:string}){
 const {toast}=useToast();
 const [text,setText]=useState('');
 const [status,setStatus]=useState<TaskStatus|null>(null);
 const [busy,setBusy]=useState(false);
 const [show,setShow]=useState(false);
 const next=status||row.status;
 const message=row.last!;
 async function send(){
   if(busy||saving)return;
   setPending(row);
   setBusy(true);
   try{
     const writes=dayChanges(row,uid,'update',next,text,()=>push(ref(rtdb,'dailyPlannerComments')).key!,new Date().toISOString());
     Object.assign(writes,dayChanges(row,uid,'review',next,'',()=>'', ''));
     await update(ref(rtdb),writes);
     toast({title:'Update sent'});
   }catch{toast({title:'Update failed. Check the task and retry.',variant:'destructive'});}
   finally{setPending(null);setBusy(false)}
 }
 return <article className="mt-3 space-y-3 rounded-lg border p-3 text-sm [overflow-wrap:anywhere]">
 <div className="flex flex-wrap items-center gap-2"><strong>{row.event.title}</strong><code className="select-all">ID {row.event.id}</code>
 {row.day<format(new Date(),'yyyy-MM-dd')&&<span className="rounded bg-red-50 px-2 text-red-700">Overdue</span>}
 <span className="rounded bg-slate-100 px-2">{row.status}</span>
 <span>Task date {format(parseISO(row.day),'dd MMM yyyy')}</span>
 <span>Requested by {name} · {Number.isFinite(Date.parse(message.date))?format(parseISO(message.date),'dd MMM yyyy, h:mm a'):''}</span></div>
 <blockquote className="whitespace-pre-wrap rounded-md bg-blue-50 px-3 py-2 text-blue-900">{message.text}</blockquote>
 {show&&<div className="whitespace-pre-wrap">{row.event.description}{row.comments.map(c=><p key={c.id}>{c.userId===uid?'You':c.userId===row.event.creatorId?name:'Comment'} · {c.text}</p>)}</div>}
 <div className="flex flex-col gap-2 md:flex-row md:items-end">
 <label>Status<select disabled={busy} className="block h-10 w-full rounded border px-2" value={next} onChange={e=>setStatus(e.target.value as TaskStatus)}>{statuses.map(s=><option key={s}>{s}</option>)}</select></label>
 <label className="min-w-0 flex-1">Update / Reply<textarea disabled={busy} className="block min-h-10 w-full rounded border p-2" rows={1} placeholder="Write an update…" maxLength={4000} value={text} onChange={e=>setText(e.target.value)}/></label>
 <button className="flex h-10 items-center justify-center gap-2 rounded bg-blue-600 px-4 text-white disabled:opacity-50" disabled={saving||busy||(!text.trim()&&next===row.status)} onClick={send}><Send size={16}/>Send update</button>
 <button className="h-10 rounded border px-4 text-blue-700" aria-expanded={show} onClick={()=>setShow(!show)}>{show?'Hide history':'History'}</button>
 <a className="shrink-0 p-2 text-blue-700 underline" href={taskLink(row.event.id,row.day)}>View task</a>
 </div></article>
}