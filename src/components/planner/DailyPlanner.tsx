'use client';
import {useEffect,useMemo,useState} from 'react';
import {format,parseISO,addDays,isValid} from 'date-fns';
import {ChevronLeft,ChevronRight,CalendarDays,Users,Clock,CheckCircle2,ListChecks,MessageSquare,PauseCircle,Send,X} from 'lucide-react';
import {push,ref,update} from 'firebase/database';
import {rtdb} from '@/lib/rtdb';
import {useAuth} from '@/contexts/auth-provider';
import {usePlanner} from '@/contexts/planner-provider';
import {useToast} from '@/hooks/use-toast';
import CreateEventDialog from './create-event-dialog';
import {plannerVisibleUsers} from './planner-visibility';
import {dayRows,dayChanges,frequencies,statuses,type TaskStatus,type DayRow} from './daily-model';
import {stagedPlanner,plannerRequest} from './daily-client';
import s from './daily.module.css';

type Person={id:string;name:string};
type Draft={text:string;status?:TaskStatus;before?:TaskStatus};
const keyOf=(r:DayRow)=>JSON.stringify([r.day,r.event.userId,r.event.id]);
const stamp=(value:string)=>isValid(parseISO(value))?format(parseISO(value),'dd MMM, h:mm a'):'';
export default function DailyPlanner({uid,initialDay,initialOwner,register}:{uid:string;initialDay:string;initialOwner:string;register:()=>void}){
  const {user,users}=useAuth();
  const {getExpandedPlannerEvents,dailyPlannerComments}=usePlanner();
  const {toast}=useToast();
  const [day,setDay]=useState(initialDay);
  const [team,setTeam]=useState(!!initialOwner&&initialOwner!==uid);
  const [owner,setOwner]=useState(initialOwner==='all'||initialOwner===uid?'':initialOwner);
  const [filter,setFilter]=useState('All tasks');
  const [query,setQuery]=useState('');
  const [selected,setSelected]=useState('');
  const [mobile,setMobile]=useState(false);
  const [drafts,setDrafts]=useState<Record<string,Draft>>({});
  const [busy,setBusy]=useState(false);
  const [reload,setReload]=useState(0);
  const [remote,setRemote]=useState<{scope:string;team:Person[];rows:DayRow[]}>();
  const [error,setError]=useState('');
  const scope=JSON.stringify([uid,day,team,owner]);
  useEffect(()=>{
    if(!stagedPlanner)return;
    let active=true;
    setError('');
    plannerRequest(uid,{action:'list',day,team,owner:team&&owner?owner:undefined}).then(data=>{
      if(active)setRemote({...data,scope});
    }).catch(()=>{if(active)setError('Could not refresh planning. Check your connection and access.');});
    return ()=>{active=false};
  },[scope,reload,uid,team,owner,day]);
  const members=useMemo(()=>stagedPlanner?remote?.team||[]:plannerVisibleUsers(user,users).filter(u=>u.id!==uid),[user,users,uid,remote]);
  const people=useMemo(()=>new Map([...users,...members].map(u=>[u.id,u.name])),[users,members]);
  const name=(id:string)=>people.get(id)||'Former user';
  const date=parseISO(day);
  const rows=useMemo(()=>{
    if(stagedPlanner)return remote?.scope===scope?remote.rows:[];
    const date=parseISO(day);
    const ids=team?members.filter(p=>!owner||p.id===owner).map(p=>p.id):[uid];
    const events=ids.flatMap(id=>getExpandedPlannerEvents(date,date,id).map(r=>r.event));
    return dayRows(events,dailyPlannerComments,day,uid);
  },[remote,scope,day,team,members,owner,uid,getExpandedPlannerEvents,dailyPlannerComments]);
  const filters=team?['All tasks','New updates','Pending','No update','Completed']:['All tasks','In Progress','Pending','Not Started','Completed','Not Applicable'];
  const match=(r:DayRow,f:string)=>f==='All tasks'||f===r.status||(f==='New updates'&&r.unread.length>0)||(f==='No update'&&r.missing);
  const count=(f:string)=>rows.filter(r=>match(r,f)).length;
  const shown=rows.filter(r=>match(r,filter)&&[r.event.title,r.event.category,name(r.event.userId),r.last?.text].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const item=shown.find(r=>keyOf(r)===selected)||shown[0];
  const key=item?keyOf(item):'';
  const draft=drafts[key]||{text:''};
  const status=draft.status||item?.status;
  function edit(patch:Partial<Draft>){setDrafts(prev=>({...prev,[key]:{...draft,...patch}}))}
  function switchView(next:boolean){setTeam(next);setOwner('');setSelected('');setQuery('');setFilter('All tasks');setMobile(false)}
  function changeDay(next:string){if(isValid(parseISO(next))&&/^20\d\d-\d\d-\d\d$/.test(next)){setDay(next);setSelected('');setFilter('All tasks');setMobile(false)}}
  async function save(kind:'review'|'update'|'request'){
    if(!item||busy)return;
    const next=kind==='review'?item.status:status;
    if(kind!=='review'&&draft.before&&draft.before!==item.status&&draft.status!==item.status){
      toast({variant:'destructive',title:'Status changed elsewhere. Select the status again.'});return;
    }
    setBusy(true);
    try{
      if(stagedPlanner){
        await plannerRequest(uid,{action:'save',day,owner:item.event.userId,eventId:item.event.id,kind,expected:item.status,status:next,note:draft.text,read:item.unread.map(c=>c.id)});
        setReload(n=>n+1);
      }else{
        const changes=dayChanges(item,uid,kind,next,draft.text,()=>push(ref(rtdb,'dailyPlannerComments')).key!,new Date().toISOString());
        await update(ref(rtdb),changes);
      }
      if(kind!=='review')setDrafts(prev=>{const copy={...prev};delete copy[key];return copy});
      setMobile(false);
      toast({title:kind==='review'?'Updates reviewed':kind==='request'?'Update requested':'Progress saved'});
    }catch(e){toast({variant:'destructive',title:'Could not confirm update',description:stagedPlanner&&e instanceof Error?e.message:'Your draft is still here. Check the task before retrying.'})}
    finally{setBusy(false)}
  }
  const stats=team?['Team members','New updates','No update','Completed']:['Planned tasks','In Progress','Pending','Completed'];
  const loading=stagedPlanner&&remote?.scope!==scope;
  return <div className={s.page}>
    <div className={s.top}><div><h1>{team?'Team review':'My daily plan'}</h1><p>{team?'Review progress, check replies and follow up with your team.':'Plan your day and share progress as you work.'}</p></div>
      <div className={s.controls}><button aria-label="Previous day" onClick={()=>changeDay(format(addDays(date,-1),'yyyy-MM-dd'))}><ChevronLeft/></button>
      <input aria-label="Plan date" type="date" value={day} onChange={e=>changeDay(e.target.value)}/>
      <button aria-label="Next day" onClick={()=>changeDay(format(addDays(date,1),'yyyy-MM-dd'))}><ChevronRight/></button>
      <button onClick={()=>changeDay(format(new Date(),'yyyy-MM-dd'))}>Today</button></div>
      <div className={s.create}><CreateEventDialog isPlanning initialDay={day} onCreated={created=>{switchView(false);changeDay(created);setReload(x=>x+1)}}/>
      {!!members.length&&<CreateEventDialog isDelegating initialDay={day} choices={members} onCreated={(created,id)=>{switchView(true);setOwner(id);changeDay(created);setReload(x=>x+1)}}/>}</div>
    </div>
    <nav className={s.tabs}><button aria-pressed={!team} onClick={()=>switchView(false)}><CalendarDays/> My plan</button>
      {(team||!!members.length)&&<button aria-pressed={team} onClick={()=>switchView(true)}><Users/> Team review</button>}
      <div className={s.push}/>{stagedPlanner&&<button onClick={()=>setReload(x=>x+1)}>Refresh</button>}
      <button onClick={register}>Calendar &amp; register</button></nav>
    {error&&<p role="alert">{error} <button onClick={()=>switchView(false)}>My plan</button></p>}
    {loading?(!error&&<p role="status">Loading tasks…</p>):<>
    <div className={s.stats}>{stats.map((label,i)=>{
      const Icon=(team?[Users,MessageSquare,Clock,CheckCircle2]:[ListChecks,Clock,PauseCircle,CheckCircle2])[i];
      return <button key={label} onClick={()=>setFilter(i?label:'All tasks')}><span><Icon/></span><div>{label}<b>{i===0?(team?members.filter(u=>!owner||u.id===owner).length:rows.length):i===3?count(label)+' / '+rows.length:count(label)}</b></div></button>
    })}</div>
    <div className={s.grid}>
      <section className={s.list}><div className={s.toolbar}><h2>{format(date,'EEE, dd MMM yyyy')}</h2>
        {team&&<select aria-label="Team member" value={owner} onChange={e=>{setOwner(e.target.value);setFilter('All tasks');setSelected('')}}><option value="">All team members</option>{members.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select>}
        <input type="search" aria-label="Search tasks" placeholder="Search tasks or updates" value={query} onChange={e=>setQuery(e.target.value)}/></div>
        <div className={s.filters}>{filters.map(f=><button key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f} {count(f)}</button>)}</div>
        <div className={s.head}><span>{team?'Assignee':'Time'}</span><span>Task</span><span>Status</span><span>Latest update</span><span/></div>
        {shown.map(r=><button className={s.row} key={keyOf(r)} aria-pressed={key===keyOf(r)} onClick={()=>{setSelected(keyOf(r));setMobile(true)}}>
          <b>{team?name(r.event.userId):r.event.time||'Any time'}</b>
          <span><b>{r.event.title}</b><small>{team&&r.event.time?r.event.time+' · ':''}{r.event.creatorId!==r.event.userId?'From '+name(r.event.creatorId):r.event.category||'General'} · {frequencies[r.event.frequency]}</small></span>
          <span className={s.badge} data-status={r.status}>{r.status}</span>
          <span>{r.last?<><span className={s.excerpt}>{r.last.text}</span><small>{r.unread.length?'● New · ':''}{name(r.last.userId)} · {stamp(r.last.date)}</small></>:'No update yet'}</span><ChevronRight/>
        </button>)}
        {!shown.length&&<p className={s.empty}>{rows.length?'No matching tasks.':'No tasks planned for this date.'}</p>}
      </section>
      {item&&<section className={s.panel} data-open={mobile}>
        <div className={s.details}><div className={s.line}><strong>{team?'Review task':'Task details'}</strong><span className={s.badge} data-status={item.status}>{item.status}</span><button className={s.close} aria-label="Close details" onClick={()=>setMobile(false)}><X/></button></div>
        <h2>{item.event.title}</h2><small>{format(date,'dd MMM')} · {item.event.time||'Any time'} · {frequencies[item.event.frequency]}</small>
        <p>{item.event.description}</p><p>{[item.event.category,item.event.location,item.event.equipmentRef].filter(Boolean).join(' · ')}</p>
        <p><b>{name(item.event.userId)}</b> · {item.event.creatorId===item.event.userId?'Self planned':'Assigned by '+name(item.event.creatorId)}</p></div>
        <div className={s.history} key={key}><h3>Activity &amp; comments</h3>
          {!item.comments.length&&<p>No updates yet.</p>}
          {item.comments.map(c=><article key={c.id}><div className={s.line}><b>{name(c.userId)}</b><small>{stamp(c.date)}</small></div><p>{c.text}</p></article>)}</div>
        <div className={s.form}>
          {!team&&<label>Task status<select disabled={busy} value={status} onChange={e=>edit({status:e.target.value as TaskStatus,before:item.status})}>{statuses.map(st=><option key={st}>{st}</option>)}</select></label>}
          <label>{team?'Comment for '+name(item.event.userId):'Progress update'}<textarea disabled={busy} maxLength={4000} rows={3} value={draft.text} placeholder={team?'Write a comment…':'What changed? Any blockers?'} onChange={e=>edit({text:e.target.value})}/></label>
          <button className={s.primary} disabled={busy||(!draft.text.trim()&&status===item.status)} onClick={()=>save('update')}><Send/>{team?'Send comment':'Save update'}</button>
          {team&&!['Completed','Not Applicable'].includes(item.status)&&<button disabled={busy} onClick={()=>save('request')}>Request update</button>}
          {!!item.unread.length&&<button disabled={busy} onClick={()=>save('review')}>{team?'Mark reviewed':'Mark as read'}</button>}
        </div>
      </section>}
    </div></>}
  </div>
}
