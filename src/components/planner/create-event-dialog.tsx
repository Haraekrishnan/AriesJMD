'use client';
import { useState, useMemo, useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '@/contexts/auth-provider';
import { usePlanner } from '@/contexts/planner-provider';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { plannerRequest, stagedPlanner } from './daily-client';
import { format, parseISO, startOfDay } from 'date-fns';
import { PlusCircle, CalendarIcon, Users } from 'lucide-react';
import { Label } from '../ui/label';
import { PLANNER_CATEGORIES } from './planner-categories';

const eventSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  description: z.string().optional(),
  time: z.string().default(''),
  category: z.enum(PLANNER_CATEGORIES).default('General'),
  equipmentRef: z.string().default(''),
  location: z.string().default(''),
  date: z.date({ required_error: 'Date is required' }).refine(date => startOfDay(date) >= startOfDay(new Date()), {
    message: "Cannot create an event in the past."
  }),
  frequency: z.enum(['once', 'daily', 'weekly', 'weekends', 'monthly', 'daily-except-sundays', 'month-end']),
  userId: z.string().min(1, 'Please select an employee for this event'),
});

type EventFormValues = z.infer<typeof eventSchema>;

interface CreateEventDialogProps {
  isDelegating?: boolean;
  isPlanning?: boolean;
  initialDay?: string;
  choices?: {id:string;name:string}[];
  onCreated?: (day:string,userId:string)=>void;
}

export default function CreateEventDialog({ isDelegating = false, isPlanning = false, initialDay, choices, onCreated }: CreateEventDialogProps) {
  const { user, getVisibleUsers } = useAuth();
  const { addPlannerEvent } = usePlanner();
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);

  const assignableUsers = useMemo(() => {
    // Exclude Managers and Locked users from the delegation list
    if(choices)return choices;
    return getVisibleUsers().filter(u => u.role !== 'Manager' && u.status !== 'locked');
  }, [getVisibleUsers,choices]);

  const form = useForm<EventFormValues>({
    resolver: zodResolver(eventSchema),
    defaultValues: {
      frequency: 'once',
      userId: user?.id,
    },
  });

  useEffect(() => {
    if (isOpen) {
      form.reset({
        frequency: 'once',
        date: initialDay && parseISO(initialDay)>=startOfDay(new Date()) ? parseISO(initialDay) : undefined,
        userId: isDelegating ? '' : user?.id,
        title: '',
        description: '',
        time: '', category: 'General', equipmentRef: '', location: '',
      });
    }
  }, [isOpen, isDelegating, user?.id, form, initialDay]);

  const onSubmit = async (data: EventFormValues) => {
    try {
    const {date,...event}=data;
    const day=format(date,'yyyy-MM-dd');
    const result = stagedPlanner ? await plannerRequest(user!.id,{action:'create',day,event}) : await addPlannerEvent({
      ...data,
      date: data.date.toISOString(),
      creatorId: user!.id,
      comments: [],
      viewedBy: { [user!.id]: true },
    });
    const toastMessage = isDelegating ? 'Event Delegated' : 'Event Created';
    toast({
      title: toastMessage,
      description: `"${data.title}" has been added to the schedule.`,
    });
    setIsOpen(false);
    onCreated?.(day,data.userId);
    if (result.emailWarning) toast({ variant: 'destructive', title: 'Email notification not sent', description: result.emailWarning });
    } catch { toast({ variant: 'destructive', title: 'Planning could not be saved', description: 'Your entries have been kept. Please try again.' }); }
  };
  
  const handleOpenChange = (open: boolean) => {
    if (!form.formState.isSubmitting) setIsOpen(open);
  };
  
  const dialogTitle = isDelegating ? "Delegate Event" : "Add Personal Planning";
  const dialogDescription = isDelegating 
    ? "Assign an event to another user's planner."
    : "Add a new event or note to your own planner.";
  const buttonText = isDelegating ? "Delegate Event" : "Add Planning";

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant={isDelegating ? "outline" : "default"} className={isDelegating ? "border-blue-200 text-blue-600" : undefined}>
          {isDelegating ? <Users className="mr-2 h-4 w-4" /> : <PlusCircle className="mr-2 h-4 w-4" />}
          {buttonText}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[540px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{dialogTitle}</DialogTitle>
          <DialogDescription>{dialogDescription}</DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4 py-4">
          {isDelegating && (
            <div>
              <Label>Delegate To</Label>
              <Controller
                control={form.control}
                name="userId"
                render={({ field }) => (
                  <Select onValueChange={field.onChange} value={field.value}>
                    <SelectTrigger><SelectValue placeholder="Select an employee" /></SelectTrigger>
                    <SelectContent>
                      {assignableUsers.map(u => (
                        <SelectItem key={u.id} value={u.id}>
                          {u.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {form.formState.errors.userId && <p className="text-xs text-destructive">{form.formState.errors.userId.message}</p>}
            </div>
          )}

          <div>
            <Label>Title</Label>
            <Input {...form.register('title')} placeholder="Event title" />
            {form.formState.errors.title && <p className="text-xs text-destructive">{form.formState.errors.title.message}</p>}
          </div>
          
          <div>
            <Label>Description</Label>
            <Textarea {...form.register('description')} placeholder="Event description (optional)" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div><Label>Time</Label><Input type="time" {...form.register('time')} /></div>
            <div>
              <Label htmlFor="new-planner-category">Category</Label>
              <Controller control={form.control} name="category" render={({ field }) => (
                <Select value={field.value || 'General'} onValueChange={field.onChange}>
                  <SelectTrigger id="new-planner-category"><SelectValue placeholder="Select category" /></SelectTrigger>
                  <SelectContent>
                    
                    {PLANNER_CATEGORIES.map(category => <SelectItem key={category} value={category}>{category}</SelectItem>)}
                  </SelectContent>
                </Select>
              )} />
            </div>
            <div><Label>Equipment / Reference</Label><Input placeholder="e.g. UT-01" {...form.register('equipmentRef')} /></div>
            <div><Label>Location</Label><Input placeholder="Project or site" {...form.register('location')} /></div>
          </div>
          <div>
            <Label>Date</Label>
            <Controller
              control={form.control}
              name="date"
              render={({ field }) => (
                <Popover open={isCalendarOpen} onOpenChange={setIsCalendarOpen}>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className={cn('w-full justify-start text-left font-normal', !field.value && 'text-muted-foreground')}>
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {field.value ? format(field.value, 'PPP') : <span>Pick a date</span>}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0">
                    <Calendar 
                        mode="single" 
                        selected={field.value} 
                        onSelect={(date) => {
                            field.onChange(date);
                            setIsCalendarOpen(false);
                        }} 
                        initialFocus 
                    />
                    </PopoverContent>
                </Popover>
              )}
            />
            {form.formState.errors.date && <p className="text-xs text-destructive">{form.formState.errors.date.message}</p>}
          </div>

          <div>
            <Label>Frequency</Label>
            <Controller
              control={form.control}
              name="frequency"
              render={({ field }) => (
                <Select onValueChange={field.onChange} value={field.value}>
                  <SelectTrigger><SelectValue placeholder="Set frequency" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="once">Once</SelectItem>
                    <SelectItem value="daily">Daily</SelectItem>
                    <SelectItem value="daily-except-sundays">Daily (Except Sundays)</SelectItem>
                    <SelectItem value="weekly">Weekly</SelectItem>
                    <SelectItem value="weekends">Weekends</SelectItem>
                    <SelectItem value="monthly">Monthly</SelectItem>
                    <SelectItem value="month-end">Month end (Last working day)</SelectItem>
                  </SelectContent>
                </Select>
              )}
            />
          </div>
          
          <DialogFooter>
             <Button type="button" variant="outline" onClick={() => setIsOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting ? 'Saving…' : buttonText}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
