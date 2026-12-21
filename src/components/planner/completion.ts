import type { PlannerEvent } from '@/lib/types';

const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});

export function istParts(at: string) {
  const p = Object.fromEntries(clock.formatToParts(new Date(at)).map(part => [part.type, part.value]));
  return { date: [p.year,p.month,p.day].join('-'), time: p.hour+':'+p.minute };
}

export function statusChanges(due: string, status: string, by: string, at: string, key: string) {
  const completed = status === 'Completed';
  return {
    ['instanceStatuses/'+due]: status,
    ['completionDates/'+due]: completed ? istParts(at).date : null,
    ['completionTimes/'+due]: completed ? at : null,
    ['statusHistory/'+due+'/'+key]: {status, by, at}
  };
}

export function completion(event: PlannerEvent, due: string) {
  const date = event.completionDates?.[due];
  if (!date || event.instanceStatuses?.[due] !== 'Completed') return null;
  const at = event.completionTimes?.[due];
  const time = at && Number.isFinite(Date.parse(at)) ? istParts(at).time : '';
  const late = date > due || (date === due && !!time && !!event.time && time > event.time);
  const label = new Date(date+'T00:00:00Z').toLocaleDateString('en-GB', {
    day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'
  }) + (time ? ', '+time : '');
  return {label, late};
}
