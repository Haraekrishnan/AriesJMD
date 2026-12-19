import { format } from 'date-fns';
import type { Comment, PlannerEvent, DailyPlannerComment } from '@/lib/types';
export const frequencies = {
  once:'Once', daily:'Daily', 'daily-except-sundays':'Daily (Except Sundays)',
  weekly:'Weekly', weekends:'Weekends', monthly:'Monthly', 'month-end':'Month end (Last working day)'
};
export const statuses=['Not Started','In Progress','Pending','Completed','Not Applicable'] as const;
export type TaskStatus=typeof statuses[number];
export function dayRows(events:PlannerEvent[],blocks:DailyPlannerComment[],day:string,uid:string){
  const threads=new Map<string,Comment[]>();
  for(const b of blocks){
    if(b.day!==day)continue;
    for(const c of Object.values(b.comments||{})){
      const key=JSON.stringify([b.id,c.eventId]);
      if(!threads.has(key))threads.set(key,[]);
      threads.get(key)!.push(c);
    }
  }
  return events.map(event=>{
    const comments=(threads.get(JSON.stringify([day+'_'+event.userId,event.id]))||[])
      .sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
    const messages=comments.filter(c=>!(c.userId===event.creatorId&&c.text.startsWith('Event "')&&c.text.includes('" delegated by ')));
    const status=event.instanceStatuses?.[day]||'Not Started';
    return {event,day,status,comments,last:messages.at(-1),
      unread:messages.filter(c=>c.userId!==uid&&!c.viewedBy?.[uid]),
      missing:status==='Not Started'&&!messages.some(c=>c.userId===event.userId)};
  }).sort((a,b)=>(a.event.time||'99').localeCompare(b.event.time||'99')||a.event.title.localeCompare(b.event.title));
}
export type DayRow=ReturnType<typeof dayRows>[number];

export function dayChanges(row:DayRow,uid:string,action:'update'|'review'|'request',status:TaskStatus,
  note:string,nextId:()=>string,now:string){
  const {day,event}=row;
  const own=event.userId===uid;
  const changes:Record<string,unknown>={};
  const path='dailyPlannerComments/'+day+'_'+event.userId;
  if(action==='review'){
    for(const c of row.unread)changes[path+'/comments/'+c.id+'/viewedBy/'+uid]=true;
    return changes;
  }
  if(status!==row.status){
    if(!own||!statuses.includes(status))throw Error('Only the assignee can change status.');
    changes['plannerEvents/'+event.id+'/instanceStatuses/'+day]=status;
    changes['plannerEvents/'+event.id+'/completionDates/'+day]=status==='Completed'?format(new Date(now),'yyyy-MM-dd'):null;
  }
  const text=[status!==row.status?'Status changed to '+status+'.':'',note.trim(),action==='request'?'Please share your progress and expected completion date.':''].filter(Boolean).join('\n');
  if(!text||text.length>4500)throw Error('Enter a progress update or change the status.');
  const id=nextId();
  const viewedBy:Record<string,boolean>={[uid]:true};
  for(const recipient of new Set([event.creatorId,event.userId])){
    if(recipient===uid)continue;
    changes['plannerEvents/'+event.id+'/viewedBy/'+recipient]=false;
    viewedBy[recipient]=false;
  }
  changes[path+'/day']=day;
  changes[path+'/plannerUserId']=event.userId;
  changes[path+'/id']=day+'_'+event.userId;
  changes[path+'/lastUpdated']=now;
  changes[path+'/comments/'+id]={id,eventId:event.id,userId:uid,date:now,text,viewedBy};
  return changes;
}
