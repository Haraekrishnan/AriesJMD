import { endOfDay, format, isValid, parseISO } from 'date-fns';
import type { Task, Comment } from '@/lib/types';

export function taskIsLate(task: Task, now = new Date()) {
  if (task.isArchived || ['Done','Completed','Pending Approval'].includes(task.status)) return false;
  return task.status === 'Overdue' || (!!task.dueDate && endOfDay(parseISO(task.dueDate)) < now);
}

export function taskUpdates(task: Task): Comment[] {
  const entries: Comment[] = Object.values(task.comments || {});
  return entries.filter(Boolean).sort((a,b) => Date.parse(a.date) - Date.parse(b.date));
}

export function taskDate(value?: string, withTime = false) {
  const date = value && parseISO(value);
  return date && isValid(date) ? format(date, withTime ? 'dd MMM yyyy, HH:mm' : 'dd MMM yyyy') : '—';
}
