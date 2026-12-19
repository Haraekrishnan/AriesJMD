import { format, parseISO } from 'date-fns';
import type { PlannerEvent, DailyPlannerComment } from '@/lib/types';
/** One badge per unread event occurrence, including later recurring dates. */
export function plannerNotificationTotal(userId:string,events:PlannerEvent[],days:DailyPlannerComment[]){
  return activeNotifications(userId,events,days).size;
}
export function activeNotifications(userId: string, events: PlannerEvent[], days: DailyPlannerComment[]) {
  const unread = new Map<string,{event:PlannerEvent;eventDate:Date}>();
  function add(event:PlannerEvent,day:string){
    const key=event.id+'_'+day;
    if(unread.has(key)||!/^\d{4}-\d{2}-\d{2}$/.test(day))return;
    const eventDate=new Date(day+'T00:00:00');
    if(Number.isFinite(eventDate.getTime()))unread.set(key,{event,eventDate});
  }
  const eligible = (e: PlannerEvent, day: string) => !e.removedOccurrences?.[day] && (!e.stoppedFrom?.date||day<e.stoppedFrom.date) && !['Not Applicable','Completed'].includes(e.instanceStatuses?.[day]||'');
  const byId = new Map<string, PlannerEvent>();
  for (const event of events) if (!byId.has(event.id)) byId.set(event.id, event);
  // An absent thread counts as a new assignment. A fully read thread does not.
  const initialThreads = new Map<string, Map<string, boolean>>();
  for (const block of days) {
    if (block.plannerUserId !== userId || initialThreads.has(block.day)) continue;
    const threads = new Map<string, boolean>();
    initialThreads.set(block.day, threads);
    for (const comment of Object.values(block.comments || {})) {
      if (!comment?.eventId || comment.userId === userId) continue;
      threads.set(comment.eventId, !!threads.get(comment.eventId) || !comment.viewedBy?.[userId]);
    }
  }
  for (const event of events) {
    if (!event.date || event.userId !== userId || event.creatorId === userId || event.viewedBy?.[userId]) continue;
    const date = parseISO(event.date); if (Number.isNaN(date.getTime())) continue;
    const day = format(date, 'yyyy-MM-dd');
    const threadUnread = initialThreads.get(day)?.get(event.id);
    // Later replies also update legacy event flags; do not resurrect a read initial assignment.
    if (eligible(event, day) && threadUnread !== false) add(event,day);
  }
  for (const block of days) {
    if (!block.day || !block.comments) continue;
    for (const comment of Object.values(block.comments)) {
      const event = comment?.eventId ? byId.get(comment.eventId) : undefined;
      if (!event || block.plannerUserId !== event.userId || ![event.creatorId, event.userId].includes(userId) || !eligible(event, block.day)) continue;
      if (comment.userId !== userId && !comment.viewedBy?.[userId]) add(event,block.day);
    }
  }
  return unread;
}
export function plannerDelegationEmail(event: Omit<PlannerEvent, 'id'>, creatorName: string, appUrl: string) {
  const escape = (value: string) => value.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
  const day = format(parseISO(event.date), 'yyyy-MM-dd');
  const link = appUrl.replace(/\/$/, '') + '/planner?userId=' + encodeURIComponent(event.userId) + '&date=' + day;
  return '<h2>New planning delegated to you</h2><p><strong>' + escape(creatorName) + '</strong> assigned the following planning to you.</p>' +
    '<h3>' + escape(event.title) + '</h3><p style="white-space:pre-wrap">' + escape(event.description || 'No description provided.') + '</p>' +
    '<p><strong>Date:</strong> ' + day + '<br><strong>Time:</strong> ' + escape(event.time || 'Not specified') + '<br><strong>Frequency:</strong> ' + escape(event.frequency) + '<br><strong>Category:</strong> ' + escape(event.category || 'General') + '<br><strong>Location:</strong> ' + escape(event.location || 'Not specified') + '</p><p><a href="' + escape(link) + '">Open your Planner</a></p>';
}
