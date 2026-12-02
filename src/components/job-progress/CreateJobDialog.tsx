'use client';
import { jmsAssignees } from '@/components/job-progress/jms-users';

import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMemo, useState, useEffect } from 'react';
import { useAuth } from '@/contexts/auth-provider';
import { useGeneral } from '@/contexts/general-provider';
import { usePlanner } from '@/contexts/planner-provider';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';
import { DatePickerInput } from '@/components/ui/date-picker-input';
import { useToast } from '@/hooks/use-toast';
import { JOB_PROGRESS_STEPS, JobProgress } from '@/lib/types';
import type { DateRange } from 'react-day-picker';
import { ScrollArea } from '../ui/scroll-area';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '../ui/alert-dialog';
import { isSameDay, parseISO } from 'date-fns';

const jobStepSchema = z.object({
  name: z.enum(JOB_PROGRESS_STEPS, { required_error: 'Step name is required' }),
  assigneeId: z.string().optional(),
  description: z.string().optional(),
  dueDate: z.date().optional().nullable(),
}).refine(data => {
    if (['JMS Hard copy submitted', 'JMS created', 'JMS no created'].includes(data.name)) {
        return true;
    }
    return !!data.assigneeId;
}, {
    message: 'Assignee is required for this step.',
    path: ['assigneeId'],
});

const jobSchema = z.object({
  title: z.string().min(3, 'Job description is required'),
  projectId: z.string().min(1, 'Project is required'),
  plantUnit: z.string().optional(),
  workOrderNo: z.string().optional(),
  foNo: z.string().optional(),
  jmsNo: z.string().optional(),
  amount: z.coerce.number().optional(),
  dateFrom: z.date().optional().nullable(),
  dateTo: z.date().optional().nullable(),
  steps: z.array(jobStepSchema).min(1),
});


type JobFormValues = z.infer<typeof jobSchema>;

interface Props {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
}

export default function CreateJobDialog({ isOpen, setIsOpen }: Props) {
  const { user, users } = useAuth();
  const { projects, workOrders } = useGeneral();
  const { createJobProgress, jobProgress } = usePlanner();
  const { toast } = useToast();
  const [isConfirming, setIsConfirming] = useState(false);
  const [duplicateJobs, setDuplicateJobs] = useState<string[]>([]);

  const form = useForm<JobFormValues>({
    resolver: zodResolver(jobSchema),
    defaultValues: {
        steps: [{ name: 'JMS created', assigneeId: undefined, description: '', dueDate: null }]
    }
  });
  
  const watchedStepName = form.watch('steps.0.name');

  const assignableUsers = useMemo(() => {
    return jmsAssignees(users);
  }, [users]);

  const checkForDuplicates = (data: JobFormValues): string[] => {
    const conflicts = new Set<string>();

    const newJmsNo = data.jmsNo?.trim().toLowerCase();
    const newTitle = data.title.trim().toLowerCase();
    const newPlantUnit = (data.plantUnit || '').trim().toLowerCase();

    for (const job of jobProgress) {
        const existingJmsNo = job.jmsNo?.trim().toLowerCase();
        const existingTitle = job.title.trim().toLowerCase();
        const existingPlantUnit = (job.plantUnit || '').trim().toLowerCase();

        // Check 1: Exact JMS No. match (high confidence)
        if (newJmsNo && newJmsNo.length > 0 && newJmsNo === existingJmsNo) {
            conflicts.add(`A job with the same JMS No. ("${job.jmsNo}") already exists: "${job.title}".`);
        }

        // Check 2: Strong "core" duplicate match (high confidence)
        const coreDetailsMatch = newTitle === existingTitle &&
                                 data.projectId === job.projectId &&
                                 newPlantUnit === existingPlantUnit &&
                                 data.amount === job.amount;
        
        if (coreDetailsMatch) {
            // If dates also match, it's almost certainly a duplicate
            if (data.dateFrom && job.dateFrom && isSameDay(data.dateFrom, parseISO(job.dateFrom))) {
                 conflicts.add(`An identical job may already exist: "${job.title}" (Same title, project, amount, and start date).`);
            } else {
                 conflicts.add(`A very similar job exists: "${job.title}" (Same title, project, and amount).`);
            }
        }
    }

    return Array.from(conflicts);
  };

  const handleCreate = (data: JobFormValues) => {
    createJobProgress({
        ...data,
        dateFrom: data.dateFrom?.toISOString() || null,
        dateTo: data.dateTo?.toISOString() || null,
        steps: data.steps.map(step => ({
            ...step,
            assigneeId: ['JMS created', 'JMS no created'].includes(step.name) ? user?.id || null : step.assigneeId || null,
            dueDate: step.dueDate?.toISOString() || null
        }))
    });
    toast({ title: 'JMS Created', description: data.title });
    setIsOpen(false);
  };

  const onSubmit = (data: JobFormValues) => {
    const duplicates = checkForDuplicates(data);
    if (duplicates.length > 0) {
        setDuplicateJobs(duplicates);
        setIsConfirming(true);
    } else {
        handleCreate(data);
    }
  };

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      form.reset({
        steps: [{ name: 'JMS created', assigneeId: undefined, description: '', dueDate: null }]
      });
    }
    setIsOpen(open);
  };

  const renderStepFields = (fieldName: `steps.0`, title: string) => {
    return (
      <div className="border border-blue-200 p-4 rounded-xl space-y-4 bg-blue-50/60">
        <h4 className="font-semibold text-sm">{title}</h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <Label htmlFor={`${fieldName}.name`}>Step Name</Label>
            <Controller
              control={form.control}
              name={`${fieldName}.name`}
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select step" />
                  </SelectTrigger>
                  <SelectContent>
                    {JOB_PROGRESS_STEPS.map(step => (
                      <SelectItem key={step} value={step}>
                        {step}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>
          {['JMS created', 'JMS no created'].includes(watchedStepName) ? <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm"><strong>Assignee: {user?.name}</strong><p className="mt-1 text-xs text-blue-700">Automatically assigned to you and acknowledged when created.</p></div> : <div className="space-y-1">
            <Label>Assign To</Label>
            <Controller
              control={form.control}
              name={`${fieldName}.assigneeId`}
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange} disabled={watchedStepName === 'JMS Hard copy submitted'}>
                  <SelectTrigger>
                    <SelectValue placeholder="Unassigned" />
                  </SelectTrigger>
                  <SelectContent>
                    {assignableUsers.map((u) => (
                      <SelectItem key={u.id} value={u.id} disabled={u.status === 'locked'}>
                        {u.name} {u.status === 'locked' && <span className="text-muted-foreground">(Locked)</span>}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
             {form.formState.errors.steps?.[0]?.assigneeId && <p className="text-xs text-destructive mt-1">{form.formState.errors.steps[0].assigneeId.message}</p>}
          </div>}
        </div>
        <div className="space-y-1">
          <Label>Description (Optional)</Label>
          <Textarea {...form.register(`${fieldName}.description`)} rows={2} />
        </div>
        <div className="space-y-1">
          <Label>Due Date (Optional)</Label>
          <Controller
            control={form.control}
            name={`${fieldName}.dueDate`}
            render={({ field }) => <DatePickerInput value={field.value ?? undefined} onChange={field.onChange} />}
          />
        </div>
      </div>
    );
  };

  return (
    <>
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="w-[calc(100%-1rem)] sm:max-w-2xl max-h-[94dvh] flex flex-col gap-4 text-slate-900">
        <DialogHeader>
          <DialogTitle>Create New JMS</DialogTitle>
          <DialogDescription>Define the job and begin its workflow.</DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="flex-1 flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto pr-2 pb-4">
            <div className="space-y-4">
              <h3 className="font-semibold text-lg text-blue-950">01  Job details</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1 md:col-span-2">
                    <Label htmlFor="title" className="font-semibold">Job Description</Label>
                    <Input id="title" {...form.register('title')} />
                    {form.formState.errors.title && <p className="text-xs text-destructive mt-1">{form.formState.errors.title.message}</p>}
                </div>
                <div className="space-y-1">
                    <Label>Project</Label>
                    <Controller
                      control={form.control}
                      name="projectId"
                      render={({ field }) => (
                        <Select value={field.value} onValueChange={field.onChange}>
                          <SelectTrigger>
                            <SelectValue placeholder="Select project" />
                          </SelectTrigger>
                          <SelectContent>
                            {projects.map((p) => (
                              <SelectItem key={p.id} value={p.id}>
                                {p.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                    {form.formState.errors.projectId && <p className="text-xs text-destructive mt-1">{form.formState.errors.projectId.message}</p>}
                </div>
                <div className="space-y-1">
                    <Label>Plant/Unit</Label>
                    <Input {...form.register('plantUnit')} />
                </div>
                 <div className="space-y-1">
                    <Label>Start Date</Label>
                    <Controller
                      name="dateFrom"
                      control={form.control}
                      render={({ field }) => <DatePickerInput value={field.value ?? undefined} onChange={field.onChange} />}
                    />
                </div>
                <div className="space-y-1">
                    <Label>End Date</Label>
                    <Controller
                      name="dateTo"
                      control={form.control}
                      render={({ field }) => <DatePickerInput value={field.value ?? undefined} onChange={field.onChange} />}
                    />
                </div>
                 <div className="space-y-1">
                    <Label>Work Order No.</Label>
                     <Controller
                        control={form.control}
                        name="workOrderNo"
                        render={({ field }) => (
                            <Select value={field.value} onValueChange={field.onChange}>
                                <SelectTrigger>
                                    <SelectValue placeholder="Select..." />
                                </SelectTrigger>
                                <SelectContent>
                                    {workOrders.map((wo) => (
                                        <SelectItem key={wo.id} value={wo.number}>{wo.number}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )}
                    />
                </div>
                 <div className="space-y-1">
                    <Label>F.O No.</Label>
                    <Input {...form.register('foNo')} />
                </div>
                 <div className="space-y-1">
                    <Label>Value</Label>
                    <Input type="number" step="0.01" {...form.register('amount')} />
                </div>
                 <div className="space-y-1">
                    <Label>JMS No.</Label>
                    <Input {...form.register('jmsNo')} />
                </div>
              </div>

              <div className="space-y-4">
                {renderStepFields('steps.0', '02  First step & assignee')}
              </div>
            </div>
          </div>
          <DialogFooter className="pt-4 border-t">
            <Button type="button" variant="outline" onClick={() => setIsOpen(false)}>Cancel</Button>
            <Button type="submit">Create JMS</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
    <AlertDialog open={isConfirming} onOpenChange={setIsConfirming}>
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>Potential Duplicate Found</AlertDialogTitle>
                <AlertDialogDescription>
                    One or more existing jobs have similar details. Please review the conflicts below before proceeding.
                    <ul className="list-disc list-inside mt-2 text-sm text-foreground bg-muted p-2 rounded-md">
                        {duplicateJobs.map((d,i) => <li key={i}>{d}</li>)}
                    </ul>
                </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={() => { handleCreate(form.getValues()) }}>Create Anyway</AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
    </AlertDialog>
    </>
  );
}
