'use client';

import * as React from "react";
import { useEffect, useState, useMemo } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '@/contexts/auth-provider';
import { useTask } from '@/contexts/task-provider';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { format, parseISO } from 'date-fns';
import { taskIsLate, taskUpdates, taskDate } from './task-display';
import { 
  Bell,
  Send, 
  ThumbsUp, 
  ThumbsDown, 
  Trash2, 
  MessageSquare,
  Paperclip,
  X,
  AlertTriangle,
} from 'lucide-react';
import type { Task, TaskStatus, Role } from '@/lib/types';
import { ScrollArea } from '../ui/scroll-area';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';
import { Label } from '../ui/label';
import { Badge } from '../ui/badge';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { DatePickerInput } from "../ui/date-picker-input";
import { Alert, AlertDescription, AlertTitle } from "../ui/alert";

const taskSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  description: z.string().min(1, 'Description is required'),
  assigneeIds: z.array(z.string()).min(1, 'Please select at least one assignee'),
  dueDate: z.date({ required_error: 'Due date is required' }),
  priority: z.enum(['Low', 'Medium', 'High']),
  link: z.string().url({ message: "Please enter a valid URL." }).optional().or(z.literal('')),
});

type TaskFormValues = z.infer<typeof taskSchema>;

interface EditTaskDialogProps {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  task: Task;
}

export default function EditTaskDialog({ isOpen, setIsOpen, task }: EditTaskDialogProps) {
  const { user, users } = useAuth();
  const { 
    tasks, updateTask, deleteTask,
    requestTaskStatusChange, approveTaskStatusChange, returnTaskStatusChange, 
    addComment, markTaskAsViewed 
  } = useTask();
  const { toast } = useToast();
  const [newComment, setNewComment] = useState('');
  const [isOverrideMode, setIsOverrideMode] = useState(false);

  const taskToDisplay = useMemo(() => tasks.find(t => t.id === task.id) || task, [tasks, task]);

  const creator = useMemo(() => users.find(u => u.id === taskToDisplay.creatorId), [users, taskToDisplay.creatorId]);
  const assignees = useMemo(() => users.filter(u => taskToDisplay.assigneeIds?.includes(u.id)), [users, taskToDisplay.assigneeIds]);

  const form = useForm<TaskFormValues>({
    resolver: zodResolver(taskSchema),
  });

  const isAdmin = user?.role === 'Admin';
  const isCreator = user?.id === taskToDisplay.creatorId;
  
  const requesterId = taskToDisplay.statusRequest?.requestedBy;
  const requester = users.find(u => u.id === requesterId);
  const isSupervisorOfRequester = requester?.supervisorId === user?.id;

  const isAuthorizedManager = isAdmin || user?.role === 'Project Coordinator' || user?.role === 'Manager' || isSupervisorOfRequester;
  
  const isCompleted = taskToDisplay.status === 'Done' || taskToDisplay.status === 'Completed';

  const canEditMetadata = !!user && (isAdmin || isCreator);
  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = canEditMetadata && isOpen && editingId === taskToDisplay.id;
  const beginEdit = () => {
    if (!canEditMetadata) return;
      form.reset({
        title: (taskToDisplay.title || ''),
        description: (taskToDisplay.description || ''),
        assigneeIds: taskToDisplay.assigneeIds || [],
        dueDate: taskToDisplay.dueDate ? new Date(taskToDisplay.dueDate) : new Date(),
        priority: taskToDisplay.priority || 'Medium',
        link: taskToDisplay.link || '',
      });
    setEditingId(taskToDisplay.id);
  };

  const opened = React.useRef<string | null>(null);
  useEffect(() => {
    if (!isOpen) { opened.current = null; setEditingId(null); }
    if (taskToDisplay && isOpen && opened.current !== taskToDisplay.id) {
      opened.current = taskToDisplay.id;
      setEditingId(null);
      setNewComment('');
      setIsOverrideMode(false);
      markTaskAsViewed(taskToDisplay.id);
    }
  }, [taskToDisplay, form, isOpen, markTaskAsViewed]);

  const handleAddComment = () => {
    if (!newComment.trim() || !user) return;
    addComment(taskToDisplay.id, newComment);
    setNewComment('');
  };
  
  const handleRequestStatusChange = async (newStatus: TaskStatus) => {
    if (!user) return;
    try {
      let commentText = newComment.trim();
      if (!commentText) {
          if (newStatus === 'In Progress') commentText = 'Task started.';
          else if (newStatus === 'Done') commentText = 'Task completed.';
      }
      await requestTaskStatusChange(taskToDisplay.id, newStatus, commentText);
      setNewComment('');
      toast({ title: 'Task Updated' });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Update failed' });
    }
  };
  
  const handleApprovalAction = (action: 'approve' | 'return') => {
    let commentText = newComment.trim();
    
    // Provide a default if empty to satisfy the log and context
    if (!commentText) {
        commentText = action === 'approve' ? 'Task finalized and approved.' : 'Task returned for modification.';
    }

    let finalComment = commentText;
    if (!isCreator && isAuthorizedManager) {
        const actionPast = action === 'approve' ? 'Approved' : 'Returned';
        finalComment = `[MANAGEMENT OVERRIDE] ${actionPast} by ${user?.name}. Feedback: ${commentText}`;
    }

    if (action === 'approve') {
        approveTaskStatusChange(taskToDisplay.id, finalComment);
        toast({ title: isOverrideMode ? 'Override Approved' : 'Task Approved' });
    } else {
        returnTaskStatusChange(taskToDisplay.id, finalComment);
        toast({ title: isOverrideMode ? 'Override Returned' : 'Task Returned' });
    }
    setNewComment('');
    setIsOpen(false);
  };

  const onSubmit = async (data: TaskFormValues) => {
    if (!editing) return;
    const { title, description, priority, link, dueDate } = data;
    const changes = { title, description, priority, link: link || '', dueDate: dueDate.toISOString() };
    const patch = Object.fromEntries(Object.entries(changes).filter(([key]) =>
      form.getFieldState(key as keyof TaskFormValues).isDirty
    ));
    try {
      if (Object.keys(patch).length) {
        await updateTask({ id: taskToDisplay.id, ...patch });
        toast({ title: 'Task updated' });
      }
      setEditingId(null);
    } catch {
      toast({variant:'destructive', title:'Could not save changes. Please try again.'});
    }
  };

  const handleDeleteTask = () => {
    deleteTask(taskToDisplay.id);
    setIsOpen(false);
  };

  const isAssignee = useMemo(() => user?.id && taskToDisplay.assigneeIds?.includes(user.id), [user, taskToDisplay]);
  const mySubtask = useMemo(() => user && taskToDisplay.subtasks?.[user.id], [user, taskToDisplay]);
  
  const commentsArray = useMemo(() => taskUpdates(taskToDisplay), [taskToDisplay.comments]);

  const shortId = useMemo(() => (taskToDisplay.id || '').slice(-6).toUpperCase(), [taskToDisplay.id]);

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent className="max-w-[95vw] md:max-w-6xl w-full h-auto max-h-[95dvh] gap-0 flex flex-col p-0 overflow-hidden bg-white shadow-2xl" onInteractOutside={(e) => e.preventDefault()}>
        
        <DialogHeader className="border-b px-5 py-4 pr-12 shrink-0 text-left">
          <div className="flex flex-wrap items-center gap-3">
            <span className="bg-blue-50 text-blue-800 px-2 py-1 rounded font-mono text-xs select-all">ID {shortId}</span>
            <DialogTitle className="text-xl text-slate-900 font-semibold break-words min-w-0">{taskToDisplay.title}</DialogTitle>
            <Badge className={isCompleted?'bg-green-100 text-green-800':'bg-blue-100 text-blue-800'}>{taskToDisplay.status}</Badge>
            {taskIsLate(taskToDisplay)&&<Badge className="bg-rose-50 text-rose-700">Overdue</Badge>}
          </div>
          <DialogDescription className="sr-only">Assignment, deadline and conversation</DialogDescription>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto visible-scrollbar">
            <div className="p-4 md:p-6">
                {taskToDisplay.status === 'Pending Approval' && (
                    <Alert className="mb-6 bg-[#EFF6FF] border-[#DBEAFE] shadow-sm">
                        <Bell className="h-4 w-4 text-[#1E40AF]" />
                        <AlertTitle className="text-[10px] font-black uppercase text-[#1E40AF] tracking-widest">APPROVAL WORKFLOW ACTIVE</AlertTitle>
                        <AlertDescription className="text-sm text-[#1E40AF] font-medium">
                            Submitted to <span className="font-black underline">{creator?.name}</span> on {taskToDisplay.statusRequest?.date ? format(parseISO(taskToDisplay.statusRequest.date), 'dd MMM') : 'N/A'}. Awaiting primary approval.
                        </AlertDescription>
                    </Alert>
                )}

                {taskToDisplay.status === 'Pending Approval' && (isCreator || isAuthorizedManager) && (
                    <div className="mb-8">
                        {(isCreator || isOverrideMode) ? (
                            <div className="grid grid-cols-2 gap-4 animate-in fade-in slide-in-from-top-2">
                                <Button className="bg-[#10B981] hover:bg-[#059669] text-white font-semibold text-sm h-12 rounded-lg shadow-sm" onClick={() => handleApprovalAction('approve')}>
                                    <ThumbsUp className="mr-2 h-4 w-4" /> {isOverrideMode ? 'OVERRIDE & APPROVE' : 'FINAL APPROVE'}
                                </Button>
                                <Button className="bg-[#EF4444] hover:bg-[#DC2626] text-white font-black uppercase tracking-widest text-[10px] h-12 rounded-lg shadow-sm" onClick={() => handleApprovalAction('return')}>
                                    <ThumbsDown className="mr-2 h-4 w-4" /> {isOverrideMode ? 'OVERRIDE & RETURN' : 'RETURN BACK'}
                                </Button>
                            </div>
                        ) : (
                            <Button 
                                className="w-full bg-[#FFF8E1] hover:bg-[#FEF3C7] text-[#7A5B3E] border border-[#FCE4A8] font-black uppercase tracking-[0.2em] text-[11px] h-14 rounded-lg shadow-sm transition-all active:scale-[0.98] group"
                                onClick={() => setIsOverrideMode(true)}
                            >
                                <AlertTriangle className="mr-3 h-5 w-5 text-[#7A5B3E] group-hover:scale-110 transition-transform" /> 
                                <span>OVERTAKE APPROVAL (MANAGEMENT OVERRIDE)</span>
                            </Button>
                        )}
                    </div>
                )}

                {isAssignee && !isCompleted && taskToDisplay.status !== 'Pending Approval' && (
                    <Button className="w-full bg-[#2563EB] hover:bg-blue-700 text-white font-semibold h-10 rounded-lg text-sm mb-4 transition-all active:scale-95" onClick={() => handleRequestStatusChange(mySubtask?.status === 'To Do' ? 'In Progress' : 'Done')}>
                        {mySubtask?.status === 'To Do' ? 'Start task' : 'Submit for approval'}
                    </Button>
                )}

                <div className="flex flex-col md:flex-row gap-6 items-start text-left">
                    <div className="w-full md:w-1/2 space-y-6">
                        <form id="task-metadata" onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                            <div className="space-y-1.5">
                                <Label className="text-sm font-semibold text-slate-700">Task title</Label>
                                {editing ? <Input aria-label="Task title" disabled={!canEditMetadata} {...form.register("title")} /> : <p className="break-words text-sm font-medium">{taskToDisplay.title}</p>}
                            </div>

                            <div className="space-y-1.5">
                                <Label className="text-sm font-semibold text-slate-700">Description</Label>
                                {editing ? <Textarea aria-label="Description" rows={3} disabled={!canEditMetadata} {...form.register("description")} /> : <p className="whitespace-pre-wrap break-words text-sm text-slate-700">{taskToDisplay.description || "—"}</p>}
                            </div>

                            <div className="space-y-1.5">
                                <Label className="text-sm font-semibold text-slate-700">Resource link</Label>
                                <div className="flex items-center gap-2">
                                    {editing ? <Input {...form.register('link')} disabled={!canEditMetadata} placeholder="Add external link..." className="h-10 bg-slate-50 border-slate-200 text-xs italic" /> : <span className="min-w-0 break-all text-sm">{taskToDisplay.link || "No link attached"}</span>}
                                    {taskToDisplay.link && /^https?:\/\//i.test(taskToDisplay.link) && (
                                        <Button asChild size="icon" variant="outline" className="shrink-0 h-10 w-10 border-2">
                                            <a aria-label="Open resource link" href={taskToDisplay.link} target="_blank" rel="noopener noreferrer"><Paperclip className="h-4 w-4"/></a>
                                        </Button>
                                    )}
                                </div>
                            </div>
                            <div className="text-sm"><span className="font-semibold">Assigned by</span> · {creator?.name||'Former user'}</div>
                            <div className="space-y-1.5">
                                <Label className="text-sm font-semibold text-slate-700">Assignees</Label>
                                <div className="space-y-2">
                                    {assignees.map(a => {
                                        const sub = taskToDisplay.subtasks?.[a.id];
                                        const status = sub?.status || 'To Do';
                                        return (
                                            <div key={a.id} className="flex justify-between items-center p-3 border-2 border-slate-50 rounded-lg bg-white shadow-sm">
                                                <div className="flex items-center gap-3">
                                                    <Avatar className="h-9 w-9 border-2 border-slate-100">
                                                        <AvatarImage src={a.avatar} />
                                                        <AvatarFallback className="font-black text-[10px]">{a.name[0]}</AvatarFallback>
                                                    </Avatar>
                                                    <div className="flex flex-col min-w-0">
                                                        <span className="text-xs font-black text-slate-800 uppercase tracking-tight truncate">{a.name}</span>
                                                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest truncate">{a.role}</span>
                                                    </div>
                                                </div>
                                                <Badge variant="outline" className={cn(
                                                    "h-5 px-2 rounded-sm text-[9px] font-black tracking-widest uppercase border-2",
                                                    status === 'Done' ? "bg-emerald-50 text-emerald-600 border-emerald-100" : "bg-slate-50 text-slate-400 border-slate-100"
                                                )}>
                                                    {status}
                                                </Badge>
                                            </div>
                                        )
                                    })}
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <Label className="text-sm font-semibold text-slate-700">Due date</Label>
                                    {editing ? <Controller name="dueDate"
                                        control={form.control}
                                        render={({ field }) => (
                                            <DatePickerInput value={field.value} onChange={field.onChange} disabled={!canEditMetadata} />
                                        )}
                                    /> : <p className="text-sm">{taskDate(taskToDisplay.dueDate)}</p>}
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-sm font-semibold text-slate-700">Priority</Label>
                                    {editing ? <Controller name="priority"
                                        control={form.control}
                                        render={({ field }) => (
                                            <Select onValueChange={field.onChange} value={field.value} disabled={!canEditMetadata}>
                                                <SelectTrigger className="h-10 bg-slate-50 border-slate-200 font-bold"><SelectValue /></SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="Low">Low</SelectItem>
                                                    <SelectItem value="Medium">Medium</SelectItem>
                                                    <SelectItem value="High">High</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        )}
                                    /> : <p className="text-sm">{taskToDisplay.priority}</p>}
                                </div>
                            </div>

                            {editing && Object.values(form.formState.errors).map((error,i)=><p key={i} role="alert" className="text-sm text-rose-700">{error?.message}</p>)}
                        </form>
                    </div>

                    <div className="w-full min-w-0 md:w-1/2 md:border-l md:pl-6 flex flex-col self-stretch">
                        <div className="flex items-center justify-between mb-6">
                            <div className="flex items-center gap-2">
                                <MessageSquare className="h-4 w-4 text-slate-400" />
                                <h3 className="font-semibold text-base text-slate-900">
                                    Activity &amp; replies
                                </h3>
                            </div>
                            <Badge variant="outline" className="font-black text-[9px] h-5 border-slate-200 text-slate-400 bg-white">
                                {commentsArray.length} ENTRIES
                            </Badge>
                        </div>

                        <div className="overflow-y-auto max-h-[42vh] pr-2 mb-5">
                          <div className="space-y-4 border-l pl-3">
                            <div className="text-sm text-slate-600 break-words">{creator?.name||'Former user'} created this task · {taskDate(taskToDisplay.createdAt,true)}</div>
                                {commentsArray.map((c, index) => {
                                    const author = users.find(u => u.id === c.userId);
                                    return (
                                        <div key={c.id || index} className="flex gap-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
                                            <Avatar className="h-10 w-10 border-2 border-white shadow-sm shrink-0">
                                                <AvatarImage src={author?.avatar} />
                                                <AvatarFallback className="font-black text-xs">{author?.name?.[0]}</AvatarFallback>
                                            </Avatar>
                                            <div className="flex-1 space-y-1.5 min-w-0">
                                                <div className="flex justify-between items-baseline gap-2">
                                                    <span className="font-semibold text-blue-700 text-sm">{author?.name}</span>
                                                    <span className="text-xs text-slate-500">
                                        {taskDate(c.date,true)}
                                                    </span>
                                                </div>
                                                <div className="bg-slate-50 p-3 rounded-lg break-words">
                                                    <p className="text-[13px] text-slate-700 font-medium leading-relaxed whitespace-pre-wrap">{c.text}</p>
                                                </div>
                                            </div>
                                        </div>
                                    )
                                })}
                            </div>
                        </div>

                        <div className="relative mt-auto">
                            <Textarea 
                                placeholder="Add an update or reply..." 
                              className="bg-white border-slate-200 min-h-[110px] pb-12 text-sm"
                                value={newComment}
                                onChange={e => setNewComment(e.target.value)}
                            />
                            <Button 
                                size="sm" className="absolute right-2 bottom-2 gap-2"
                                onClick={handleAddComment} 
                                disabled={!newComment.trim()}
                            >
                                <Send className="h-4 w-4" /> Post update
                            </Button>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <DialogFooter className="border-t p-3 sm:px-6 flex-row flex-wrap items-center gap-2 shrink-0">
            {editing && isAdmin ? (
                <AlertDialog>
                    <AlertDialogTrigger asChild>
                        <Button variant="ghost" className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 font-black uppercase tracking-widest text-[10px] h-10">
                            <Trash2 className="mr-2 h-4 w-4" /> Delete task
                        </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                        <AlertDialogHeader>
                            <AlertDialogTitle>Delete Permanently?</AlertDialogTitle>
                            <AlertDialogDescription>This action will wipe all history and comments for this task. It cannot be undone.</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={handleDeleteTask} className="bg-destructive text-white font-bold">Confirm Delete</AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            ) : (
                <div />
            )}
            
          {editing ? <>
            <Button type="button" variant="outline" className="ml-auto" disabled={form.formState.isSubmitting}
              onClick={()=>{form.reset();setEditingId(null);}}>Cancel</Button>
            <Button type="submit" form="task-metadata" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? 'Saving…' : 'Save changes'}
            </Button>
          </> : <>
            <Button type="button" variant="outline" className="ml-auto" onClick={() => setIsOpen(false)}>Close</Button>
            {canEditMetadata && <Button key="edit" type="button" onClick={beginEdit}>Edit task</Button>}
          </>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
