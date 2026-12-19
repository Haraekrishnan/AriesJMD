'use client';
import React,{useEffect,useMemo,useState} from 'react';
import {format, startOfDay, parseISO, subDays, differenceInCalendarDays} from 'date-fns';
import {ListChecks,Clock3,MessagesSquare,Hourglass,CalendarDays,ChevronRight,Send,Users,CheckCheck} from 'lucide-react';
import {push,ref,update} from 'firebase/database';
import {reviewVersion} from './delegated-review-state';
import {auth,rtdb} from '@/lib/rtdb';
import {useAuth} from '@/contexts/auth-provider';
import {usePlanner} from '@/contexts/planner-provider';
import {useToast} from '@/hooks/use-toast';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {filters,supervisorRows,followUpUpdates,type TaskRow} from './supervisor-tasks';
import {taskLink,plannerVisibleUsers} from './planner-visibility';
import css from './supervisor.module.css';

const staging=process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID==='aries-jmd-staging-20261202';
type Snapshot={rows:TaskRow[];names:Record<string,string>};
async function request(uid:string,body:object) {
  if(!auth.currentUser||auth.currentUser.uid!==uid)throw Error('Sign in again.');
  const token=await auth.currentUser.getIdToken();
  const res=await fetch('/api/supervisor-tasks',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});
  const result=await res.json();
  if(!res.ok)throw Error(result.error||'Request failed.');
  return result;
}
const icons=[ListChecks,Clock3,MessagesSquare,Hourglass,CalendarDays];
const tones=['blue','red','purple','gray','green'];
const defaultText='Please share the current progress, any blockers and your expected completion date.';
const initials=(name:string)=>name.split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase();

export default function SupervisorTasks({uid}:{uid:string}) {
  const {users,user}=useAuth();
  const [scope,setScope]=useState<'mine'|'others'|'hidden'>('mine');
  const hidden=(users.find(u=>u.id===uid)||user)?.hiddenPlanningTasks;
  const others=scope==='others';
  const readOnly=scope!=='mine';
  const {plannerEvents,dailyPlannerComments,getExpandedPlannerEvents}=usePlanner();
  const {toast}=useToast();
  const [today,setToday]=useState(()=>format(new Date(),'yyyy-MM-dd'));
  const [open,setOpen]=useState(false);
  const [view,setView]=useState(0);
  const [owner,setOwner]=useState('');
  const [query,setQuery]=useState('');
  const [sort,setSort]=useState('priority');
  const [checked,setChecked]=useState<string[]>([]);
  const [detail,setDetail]=useState('');
  const [batch,setBatch]=useState<TaskRow[]>([]);
  const [text,setText]=useState(defaultText);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  useEffect(()=>{
    const timer=setInterval(()=>setToday(format(new Date(),'yyyy-MM-dd')),60000);
    return ()=>clearInterval(timer);
  },[]);
  const [snapshot,setSnapshot]=useState<Snapshot>();
  const [failed,setFailed]=useState(false);
  const [reload,setReload]=useState(0);
  useEffect(()=>{
    if(!staging)return;
    let active=true;
    request(uid,{action:'list'}).then(data=>{if(active){setSnapshot(data);setFailed(false)}})
      .catch(()=>{if(active)setFailed(true)});
    return ()=>{active=false};
  },[uid,reload,today,open]);
  const allRows=useMemo(()=>{
    if(staging)return snapshot?.rows||[];
    const date=startOfDay(parseISO(today));
    const allowed=new Set(plannerVisibleUsers(user,users).map(u=>u.id));
    allowed.add(uid);
    const events=plannerEvents.filter(e=>e.creatorId!==e.userId && (others?
      e.creatorId!==uid && (user?.role==='Admin'||allowed.has(e.userId)):e.creatorId===uid&&(user?.role==='Admin'||allowed.has(e.userId)||!users.some(u=>u.id===e.userId))));
    const owners=new Set(events.filter(e=>e.frequency!=='once').map(e=>e.userId));
    const expanded=Array.from(owners).flatMap(id=>getExpandedPlannerEvents(subDays(date,30),date,id));
    return supervisorRows(uid,events,dailyPlannerComments,expanded,today,others);
  },[uid,user,users,others,plannerEvents,dailyPlannerComments,getExpandedPlannerEvents,today,snapshot]);
  const tasks=allRows.filter(t=>others||!!hidden?.[t.event.id]===(scope==='hidden'));
  async function toggleHidden(id:string){
    if(busy||others||staging)return;
    const restore=scope==='hidden';
    if(!restore&&!window.confirm('Hide this task and all its recurring dates from your review until you restore it? The task and history will remain in Planner.'))return;
    setBusy(true);
    try{
      await update(ref(rtdb),{['users/'+uid+'/hiddenPlanningTasks/'+id]:restore?null:true});
      closeDetails();filter(0);toast({title:restore?'Task restored':'Task hidden from your review'});
    }catch{setError('Could not save the review preference. Please retry.')}
    finally{setBusy(false)}
  }
  const names=useMemo(()=>new Map(users.map(u=>[u.id,u.name])),[users]);
  const name=(id:string)=>snapshot?.names[id]||names.get(id)||'Former user';
  const people=Array.from(new Set(tasks.map(t=>t.event.userId))).sort((a,b)=>name(a).localeCompare(name(b)));
  const count=(i:number,id='')=>tasks.filter(t=>(!id||t.event.userId===id)&&t.matches[i]).length;
  const rows=tasks.filter(t=>t.matches[view]&&(!owner||owner===t.event.userId)&&
    (t.event.id+' '+t.event.title+' '+name(t.event.userId)+' '+name(t.event.creatorId)).toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a,b)=>(sort==='priority'?a.priority-b.priority:sort==='person'?name(a.event.userId).localeCompare(name(b.event.userId)):0)||a.day.localeCompare(b.day));
  const eligible=rows.filter(t=>!readOnly&&!t.waiting);
  const selected=eligible.filter(t=>checked.includes(t.key));
  const item=tasks.find(t=>t.key===detail);
  const target=tasks.filter(t=>batch.some(original=>original.key===t.key));
  const recipients=Array.from(new Set(target.map(t=>t.event.userId)));
  const changed=target.length!==batch.length||target.some(t=>{const original=batch.find(r=>r.key===t.key);return t.waiting||original?.event.userId!==t.event.userId||original?.status!==t.status||original?.comments.at(-1)?.id!==t.comments.at(-1)?.id});
  function filter(i:number,id=''){setOwner(id);setView(i);setChecked([]);setQuery('');setOpen(true)}
  function closeDetails(){setDetail('');setBatch([]);setError('')}
  function compose(items:TaskRow[]){setBatch(items);setText(defaultText);setError('')}
  async function save(review?:TaskRow){
    if(readOnly||busy||(!review&&(changed||!text.trim())))return;
    setBusy(true);setError('');
    try {
      if(staging){
        const items=(review?[review]:target).map(t=>({key:t.key,version:reviewVersion(t.event,t.day,t.comments)}));
        await request(uid,review?{action:'review',items}:{action:'request',items,text});
        setReload(v=>v+1);
      }else{
      const changes:Record<string,unknown>={};
      if(review){
        for(const c of review.unread) changes['dailyPlannerComments/'+review.day+'_'+review.event.userId+'/comments/'+c.id+'/viewedBy/'+uid]=true;
      } else {
        Object.assign(changes,followUpUpdates(uid,target,text,()=>push(ref(rtdb,'dailyPlannerComments')).key!,new Date().toISOString()));
      }
      await update(ref(rtdb),changes);
      }
      toast({title:review?'Reply reviewed. Task remains open.':'Update requested for '+target.length+' task(s).'});
      setChecked([]);closeDetails();
    }catch(e){if(staging)setReload(v=>v+1);setError(staging&&e instanceof Error?e.message:'Could not confirm the update. Check the conversation before retrying.')}
    finally{setBusy(false)}
  }
  function date(t:TaskRow){const d=parseISO(t.day);return <>{format(d,'dd MMM yyyy')}<small className={t.overdue?css.late:''}>{t.overdue?differenceInCalendarDays(parseISO(today),d)+'d overdue':t.day===today?'Today':'Upcoming'}</small></>}
  if(staging&&!open&&failed)return <div className={css.strip}>Could not load delegated tasks. <button onClick={()=>setReload(v=>v+1)}>Retry</button></div>;
  if(staging&&!tasks.length&&!open)return null;
  return <>
    <section className={css.strip} aria-label="Task delegated">
      <span className={css.icon}><ListChecks/></span>
      <div><strong>Task delegated</strong><small>{tasks.length} open · {people.length} team member{people.length===1?'':'s'}</small></div>
      <div className={css.shortcuts}>{[2,1,3,4].map(i=><button key={i} data-tone={tones[i]} onClick={()=>filter(i)}><b>{count(i)}</b> {filters[i]}</button>)}</div>
      <button className={css.primary} onClick={()=>filter(0)}>Review planning <ChevronRight/></button>
    </section>
    <Dialog open={open} onOpenChange={v=>{if(!busy){setOpen(v);if(!v)setScope('mine');closeDetails()}}}>
      <DialogContent className={css.window}>
        <div className={css.heading}><DialogTitle>Task delegated</DialogTitle>
        {!staging&&<div className={css.scopes}>{(['mine','others','hidden'] as const).map(s=><button key={s} aria-pressed={scope===s} onClick={()=>{setScope(s);closeDetails();filter(0)}}>{s==='mine'?'Tasks I delegated':s==='others'?'Delegated by others':'Hidden'}</button>)}</div>}
        <DialogDescription>Open assignments and recurring work from the last 30 days through today, plus recorded occurrences. Counts may overlap.</DialogDescription></div>
        <div className={css.metrics}>{filters.map((label,i)=>{const Icon=icons[i];return <button key={label} aria-pressed={view===i} onClick={()=>filter(i)}><span data-tone={tones[i]}><Icon/></span><div><b>{count(i)}</b>{label}</div></button>})}</div>
        <div className={css.work}>
          <div className={css.people}><h4>Assigned to</h4>{['',...people].map(id=><button key={id} aria-pressed={owner===id} onClick={()=>filter(view,id)}>
            <span className={css.icon}>{id?initials(name(id)):<Users/>}</span><div>{id?name(id):'All team members'}<small>{count(1,id)} overdue · {count(2,id)} new</small></div><b>{count(0,id)}</b>
          </button>)}</div>
          <div className={css.list}>
            <div className={css.tools}>{staging&&<button onClick={()=>setReload(v=>v+1)}>{failed?'Refresh failed · Retry':'Refresh'}</button>}<b>{owner?name(owner):filters[view]} ({rows.length})</b>
              <input type="search" aria-label="Search ID, task or person" placeholder="Search task or person" value={query} onChange={e=>{setQuery(e.target.value);setChecked([])}}/>
              <select className={css.mobile} aria-label="Assignee" value={owner} onChange={e=>filter(view,e.target.value)}><option value="">Everyone</option>{people.map(id=><option key={id} value={id}>{name(id)}</option>)}</select>
              <select aria-label="Sort tasks" value={sort} onChange={e=>setSort(e.target.value)}><option value="priority">Priority first</option><option value="date">Oldest due first</option><option value="person">Assignee</option></select>
              {selected.length?<><button onClick={()=>setChecked([])}>Clear</button><button className={css.primary} onClick={()=>compose(selected)}>Follow up ({selected.length})</button></>:!readOnly&&<button disabled={!eligible.length} onClick={()=>setChecked(eligible.map(t=>t.key))}>Select all eligible</button>}
            </div>
            <div className={css.scroll} key={view+owner+query+sort}>
              <div className={css.head}><span/><span>Task / status</span><span>Assignee</span><span>Due date</span><span>Latest activity</span><span>Next action</span></div>
              {rows.map(t=>{
                const last=t.comments.at(-1), tick=selected.includes(t);
                return <div key={t.key} className={css.row} data-picked={tick} onClick={()=>setDetail(t.key)}>
                  <input   type="checkbox" aria-label={'Select '+t.event.title+' '+t.day} disabled={readOnly||t.waiting} checked={tick} onClick={e=>e.stopPropagation()} onChange={()=>setChecked(prev=>tick?prev.filter(k=>k!==t.key):[...prev,t.key])}/>
                  <div><b>{t.event.title}</b><small className="break-all">ID <code className="select-all">{t.event.id}</code></small>{others&&<small>By {name(t.event.creatorId)}</small>}<small><span data-tone={t.status==='Pending'?'amber':t.status==='In Progress'?'blue':'gray'}>{t.status}</span></small></div>
                  <span>{name(t.event.userId)}<small><a className="text-blue-700 underline" href={taskLink(t.event.id,t.day)} onClick={e=>e.stopPropagation()}>View task</a></small></span><div>{date(t)}</div>
                  <div><span className={css.excerpt}>{last?.text||'No update yet'}</span>{last&&<small>{!readOnly&&t.unread.length?'● New reply · ':t.waiting?'Awaiting reply · ':''}{new Date(last.date).toLocaleString('en-IN',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})}</small>}</div>
                  <button onClick={e=>{e.stopPropagation();setDetail(t.key)}}>{readOnly?'View details':t.unread.length?'Review reply':t.waiting?'View request':'Follow up'}</button>
                </div>
              })}
              {!rows.length&&<p className={css.heading}>No matching open tasks. <button onClick={()=>filter(0)}>Show all</button></p>}
            </div>
            <footer>{others?'Read-only review of assignments visible to you.':scope==='hidden'?'Open a task to restore it to your review.':'Reviewing a reply keeps the task open. Tasks awaiting a response are excluded from bulk follow-up.'}</footer>
          </div>
        </div>
      </DialogContent>
    </Dialog>
    <Dialog open={!!detail||!!batch.length} onOpenChange={v=>{if(!v&&!busy)closeDetails()}}>
      <DialogContent className={css.drawer} onInteractOutside={e=>e.preventDefault()}>
        {batch.length?<><DialogTitle>Request a progress update</DialogTitle>
          <DialogDescription>{batch.length} tasks · {recipients.length} recipients. A separate comment will be added to each selected task.</DialogDescription>
          {recipients.map(id=><div key={id}><b>{name(id)}</b>{target.filter(t=>t.event.userId===id).map(t=><p key={t.key}>{t.event.title} · {t.day}</p>)}</div>)}
          <label>Message<textarea rows={5} maxLength={2000} value={text} onChange={e=>setText(e.target.value)}/></label>
          {changed&&<p role="alert">The selection changed. Close and review your tasks again.</p>}
          <button className={css.primary} disabled={busy||changed||!text.trim()} onClick={()=>save()}><Send/> Send follow-up ({batch.length})</button>
        </>:item?<><DialogTitle>{item.event.title}</DialogTitle>
          <DialogDescription> {name(item.event.userId)} · {item.status} · {item.day}</DialogDescription>
          <p className="break-all">Task ID <code className="select-all">{item.event.id}</code></p>
          <a className="text-blue-700 underline" href={taskLink(item.event.id,item.day)}>View task in Planner</a>
          {item.event.description&&<p>{item.event.description}</p>}
          <h3>Activity & replies</h3>
          {item.comments.map(c=><div key={c.id}><b>{name(c.userId)}</b><small>{new Date(c.date).toLocaleString('en-IN')}</small><p>{c.text}</p></div>)}
          {!item.comments.length&&<p>No updates yet.</p>}
          {!staging&&!others&&<button disabled={busy} onClick={()=>toggleHidden(item.event.id)}>{scope==='hidden'?'Restore task':'Hide from my review'}</button>}
          {!readOnly&&!!item.unread.length&&<button disabled={busy} className={css.primary} onClick={()=>save(item)}><CheckCheck/> Mark reply reviewed</button>}
          {!readOnly&&(item.waiting?<p>Awaiting a reply from {name(item.event.userId)}.</p>:<button disabled={busy} onClick={()=>compose([item])}>Request an update</button>)}
        </>:<><DialogTitle>Task no longer open</DialogTitle><DialogDescription>Close to refresh your selection.</DialogDescription></>}
        {error&&<p role="alert">{error}</p>}
      </DialogContent>
    </Dialog>
  </>;
}
