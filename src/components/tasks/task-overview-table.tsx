'use client';

import { useState } from 'react';
import { useAuth } from '@/contexts/auth-provider';
import type { Task } from '@/lib/types';
import { taskDate, taskIsLate, taskUpdates } from './task-display';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

const choices = ['All','To Do','In Progress','Completed','Overdue'] as const;
type Choice = typeof choices[number];

export default function TaskOverviewTable({tasks,onEditTask}: {tasks:Task[];onEditTask:(task:Task)=>void}) {
  const {users} = useAuth();
  const [selected,setSelected] = useState<Choice>('All');
  const names = new Map(users.map(u=>[u.id,u.name]));
  const now = new Date();
  const matches = (task:Task,choice:Choice) => {
    if (choice==='All') return true;
    if (choice==='Overdue') return taskIsLate(task,now);
    if (choice==='Completed') return ['Done','Completed'].includes(task.status);
    return task.status===choice;
  };
  const rows = tasks.filter(t=>matches(t,selected)).sort((a,b)=>
    Number(!!a.isArchived)-Number(!!b.isArchived) ||
    Number(taskIsLate(b,now))-Number(taskIsLate(a,now)) ||
    (a.dueDate||'').localeCompare(b.dueDate||''));
  return <section className="flex-1 min-h-[240px] overflow-auto rounded-xl border bg-card" aria-label="Task overview">
    <div className="flex gap-4 px-4 overflow-x-auto border-b">
      {choices.map(choice=><button key={choice} aria-pressed={selected===choice}
        onClick={()=>setSelected(choice)}
        className={cn('flex gap-2 shrink-0 items-center border-b-2 py-3 text-sm font-semibold',
          selected===choice?'border-blue-600 text-blue-700':'border-transparent text-muted-foreground',
          choice==='Overdue'&&'text-rose-600')}>
        {choice}<span className="rounded-full bg-muted px-2 text-xs">{tasks.filter(t=>matches(t,choice)).length}</span>
      </button>)}
    </div>
    <table className="w-full text-left text-sm">
      <thead className="sticky top-0 z-10 bg-blue-50 text-slate-700 max-md:hidden">
        <tr>{['Task / ID','Assigned to','Priority','Due date','Status','Latest update','View'].map(h=>
          <th key={h} className="whitespace-nowrap px-4 py-3 font-semibold">{h}</th>)}</tr>
      </thead>
      <tbody className="max-md:block">
        {rows.map(task=>{
          const late=taskIsLate(task,now);
          const comments=taskUpdates(task);
          const latest=comments[comments.length-1];
          const ids=task.assigneeIds?.length?task.assigneeIds:task.assigneeId?[task.assigneeId]:[];
          const done=['Done','Completed'].includes(task.status);
          return <tr key={task.id} className="border-b hover:bg-blue-50/40 max-md:grid max-md:grid-cols-2 max-md:gap-2 max-md:p-4 [&>td]:align-top md:[&>td]:px-4 md:[&>td]:py-3">
            <td className="col-span-2 md:w-[26%]">
              <button className="text-left font-semibold hover:text-blue-700 break-words" onClick={()=>onEditTask(task)}>{task.title}</button>
              <div className="text-xs text-muted-foreground mt-1" title={task.id}>ID {task.id.slice(-6).toUpperCase()} {task.isArchived&&' · Archived'}</div>
              <div className="text-xs text-muted-foreground line-clamp-2 mt-1" title={task.description}>{task.description}</div>
            </td>
            <td>{ids.map(id=><div key={id}>{names.get(id)||'Former user'}</div>)}{!ids.length&&'Unassigned'}</td>
            <td><span className={cn('rounded px-2 py-1 text-xs font-medium',task.priority==='High'?'bg-rose-50 text-rose-700':task.priority==='Medium'?'bg-amber-50 text-amber-800':'bg-emerald-50 text-emerald-800')}>{task.priority}</span></td>
            <td className={cn('whitespace-nowrap',late&&'text-rose-600')}>{taskDate(task.dueDate)}{late&&<div className="text-xs font-semibold">Overdue</div>}</td>
            <td><span className={cn('rounded px-2 py-1 text-xs font-medium whitespace-nowrap',done?'bg-green-100 text-green-800':task.status==='In Progress'?'bg-blue-100 text-blue-800':'bg-slate-100 text-slate-700')}>{done?'Completed':task.status}</span></td>
            <td className="col-span-2 md:w-[28%]"><div className="line-clamp-2 break-words">{latest?.text||'No updates yet'}</div>
              {latest&&<span className="text-xs text-muted-foreground">{names.get(latest.userId)||'Former user'} · {taskDate(latest.date,true)}</span>}
            </td>
            <td><button className="flex items-center p-1 text-blue-600 hover:underline" aria-label={'View '+task.title} onClick={()=>onEditTask(task)}>View <ChevronRight size={16}/></button></td>
          </tr>;
        })}
      </tbody>
    </table>
    {!rows.length&&<p className="p-8 text-center text-muted-foreground">No tasks match this view.</p>}
  </section>;
}
