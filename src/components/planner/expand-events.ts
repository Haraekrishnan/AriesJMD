import type { PlannerEvent } from '@/lib/types';
import { startOfDay, eachDayOfInterval, parseISO, isBefore, format, isSameDay, getDay, isWeekend, getDate } from 'date-fns';

export function expandEvents(plannerEvents:PlannerEvent[], startDate:Date, endDate:Date, userId:string) {
        const userEvents = plannerEvents.filter(e => e.userId === userId);
        const expanded: { eventDate: Date; event: PlannerEvent }[] = [];
        
        const interval = { start: startOfDay(startDate), end: startOfDay(endDate) };

        eachDayOfInterval(interval).forEach(day => {
            userEvents.forEach(event => {
                const eventStartDate = startOfDay(parseISO(event.date));
                
                if (isBefore(day, eventStartDate) || event.removedOccurrences?.[format(day, 'yyyy-MM-dd')] || (event.stoppedFrom?.date && format(day, 'yyyy-MM-dd') >= event.stoppedFrom.date)) return;

                let match = false;
                switch(event.frequency) {
                    case 'once':
                        match = isSameDay(day, eventStartDate);
                        break;
                    case 'daily':
                        match = true;
                        break;
                    case 'daily-except-sundays':
                        match = getDay(day) !== 0; // 0 is Sunday
                        break;
                    case 'weekly':
                        match = getDay(day) === getDay(eventStartDate);
                        break;
                    case 'weekends':
                        match = isWeekend(day);
                        break;
                    case 'month-end': {
                        // Planner working week is Monday-Saturday, matching daily-except-sundays.
                        const lastWorkingDay = new Date(day.getFullYear(), day.getMonth() + 1, 0);
                        if (lastWorkingDay.getDay() === 0) lastWorkingDay.setDate(lastWorkingDay.getDate() - 1);
                        match = isSameDay(day, lastWorkingDay);
                        break;
                    }
                    case 'monthly':
                        match = getDate(day) === getDate(eventStartDate);
                        break;
                }
                
                if(match) {
                    expanded.push({ eventDate: day, event });
                }
            });
        });
        return expanded;
}

/** Expand each visible series independently so unrelated tasks never enter an assignee's overdue list. */
export function overdueInstances(events:PlannerEvent[],today:string){
 const cutoff=startOfDay(parseISO(today));
 cutoff.setDate(cutoff.getDate()-1);
 return events.flatMap(event=>{
   const start=startOfDay(parseISO(event.date));
   if(!Number.isFinite(start.getTime())||start>cutoff)return [];
   const end=event.frequency==='once'?start:cutoff;
   return expandEvents([event],start,end,event.userId).filter(row=>{
     const status=event.instanceStatuses?.[format(row.eventDate,'yyyy-MM-dd')];
     return status!=='Completed'&&status!=='Not Applicable';
   });
 });
}
