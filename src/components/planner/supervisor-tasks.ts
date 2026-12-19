import { format, isValid, parseISO } from 'date-fns';
import type { PlannerEvent, DailyPlannerComment, Comment } from '@/lib/types';
import { delegatedFollowUp } from './delegated-follow-up';

export const filters = ['Open tasks','Overdue','New replies','Awaiting reply','Due today'] as const;
export function openDelegation(event: PlannerEvent, day: string, uid: string) {
  const status = event.instanceStatuses?.[day];
  return event.creatorId === uid && event.userId !== uid && !event.removedOccurrences?.[day]
    && (!event.stoppedFrom?.date || day < event.stoppedFrom.date)
    && status !== 'Completed' && status !== 'Not Applicable';
}

export function supervisorRows(uid: string, events: PlannerEvent[], blocks: DailyPlannerComment[],
  expanded: {event:PlannerEvent; eventDate:Date}[], today: string, others=false) {
  const owned = new Map(events.filter(e=>e.creatorId!==e.userId && (others?e.creatorId!==uid:e.creatorId===uid)).map(e=>[e.id,e]));
  const rows = new Map<string,{key:string;event:PlannerEvent;day:string;comments:Comment[]}>();
  function add(id:string,day:string) {
    const event=owned.get(id);
    if (!event || !openDelegation(event,day,event.creatorId) || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !isValid(parseISO(day))) return;
    const key=id+'_'+day;
    if (!rows.has(key)) rows.set(key,{key,event,day,comments:[]});
    return rows.get(key);
  }
  for (const {event,eventDate} of expanded) add(event.id,format(eventDate,'yyyy-MM-dd'));
  for (const e of owned.values()) {
    if (e.frequency==='once' && isValid(parseISO(e.date))) add(e.id,format(parseISO(e.date),'yyyy-MM-dd'));
    for (const day of Object.keys(e.instanceStatuses||{})) add(e.id,day);
  }
  for (const block of blocks) {
    for (const c of Object.values(block.comments||{})) {
      const e=owned.get(c.eventId);
      if (e && block.id===block.day+'_'+e.userId) add(e.id,block.day)?.comments.push(c);
    }
  }
  return Array.from(rows.values(),row=>{
    const {comments,event,day}=row;
    comments.sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
    const unread=comments.filter(c=>c.userId===event.userId && !c.viewedBy?.[uid]);
    const waiting=delegatedFollowUp(event,day,comments).state==='awaiting-reply';
    const overdue=day<today;
    return {...row,status:event.instanceStatuses?.[day] || 'Not Started',unread,waiting,overdue,
      priority:unread.length?0:waiting?3:overdue?1:2,
      matches:[true,overdue,!!unread.length,waiting,day===today]};
  });
}
export type TaskRow = ReturnType<typeof supervisorRows>[number];

export function followUpUpdates(uid:string,rows:TaskRow[],message:string,nextId:()=>string,now:string) {
  const text=message.trim();
  if (!text || text.length>2000 || !rows.length || new Set(rows.map(r=>r.key)).size!==rows.length)
    throw Error('Check the selected tasks and message.');
  const writes:Record<string,unknown>={};
  for (const {event,day,waiting} of rows) {
    if (!openDelegation(event,day,uid) || waiting) throw Error('The task list changed. Review your selection.');
    const id=nextId(),block=day+'_'+event.userId,path='dailyPlannerComments/'+block;
    writes[path+'/id']=block;
    writes[path+'/plannerUserId']=event.userId;
    writes[path+'/day']=day;
    writes[path+'/lastUpdated']=now;
    writes[path+'/comments/'+id]={id,eventId:event.id,userId:uid,date:now,text,viewedBy:{[uid]:true,[event.userId]:false}};
    writes['plannerEvents/'+event.id+'/viewedBy/'+event.userId]=false;
  }
  return writes;
}
