
'use client';
import { canSeeJms, isJmsCreator } from '@/components/job-progress/jms-visibility';
import { jmsAssignees } from '@/components/job-progress/jms-users';

import { useState, useMemo, useEffect } from 'react';
import { useAuth } from '@/contexts/auth-provider';
import { usePlanner } from '@/contexts/planner-provider';
import { useGeneral } from '@/contexts/general-provider';
import { Button } from '@/components/ui/button';
import { Bell, Clock, Folder, List, LayoutGrid, Search, ChevronLeft, ChevronRight, AlertTriangle, PlusCircle, CheckCircle } from 'lucide-react';
import ViewJobProgressDialog from '@/components/job-progress/ViewJobProgressDialog';
import { JobProgress, Timesheet, Role, DocumentMovement } from '@/lib/types';
import { format, startOfMonth, addMonths, isSameMonth, parseISO, isAfter, isBefore, startOfToday, differenceInDays, endOfMonth, isValid } from 'date-fns';
import CreateTimesheetDialog from '@/components/job-progress/CreateTimesheetDialog';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import JobProgressBoard from '@/components/job-progress/JobProgressBoard';
import { JobProgressTable } from '@/components/job-progress/JobProgressTable';
import TimesheetBoard from '@/components/job-progress/TimesheetBoard';
import ViewTimesheetDialog from '@/components/job-progress/ViewTimesheetDialog';
import { Badge } from '@/components/ui/badge';
import PendingActionsDialog from '@/components/job-progress/PendingActionsDialog';
import OngoingJobsReport from '@/components/job-progress/OngoingJobsReport';
import LongPendingJmsDialog from '@/components/job-progress/LongPendingJmsDialog';
import CreateDocumentMovementDialog from '@/components/job-progress/CreateDocumentMovementDialog';
import DocumentMovementList from '@/components/job-progress/DocumentMovementList';
import ViewDocumentMovementDialog from '@/components/job-progress/ViewDocumentMovementDialog';
import TimesheetTrackerTable from '@/components/job-progress/TimesheetTrackerTable';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import CreateJobDialog from '@/components/job-progress/CreateJobDialog';
import CompletedJmsDialog from '@/components/job-progress/CompletedJmsDialog';

const implementationStartDate = new Date(2025, 9, 1); // October 2025

export default function JobProgressPage() {
  const { user, users, can } = useAuth();
  const { projects, workOrders } = useGeneral();
  const { jobProgress, timesheets, trackerNotificationCount, documentMovements } = usePlanner();

  const [isCreateTimesheetOpen, setIsCreateTimesheetOpen] = useState(false);
  const [isCreateDocumentOpen, setIsCreateDocumentOpen] = useState(false);
  const [isCreateJmsOpen, setIsCreateJmsOpen] = useState(false);
  const [viewingJob, setViewingJob] = useState<JobProgress | null>(null);
  const [viewingTimesheet, setViewingTimesheet] = useState<Timesheet | null>(null);
  const [viewingDocument, setViewingDocument] = useState<DocumentMovement | null>(null);
  const [isPendingDialogOpen, setIsPendingDialogOpen] = useState(false);
  const [isLongPendingDialogOpen, setIsLongPendingDialogOpen] = useState(false);
  const [isCompletedDialogOpen, setIsCompletedDialogOpen] = useState(false);
  
  const hasTrackerPermission = !!(can.view_job_progress || can.view_all);
  const hasCreatedJobs = jobProgress.some(job => isJmsCreator(job, user));

  const [jmsSearchTerm, setJmsSearchTerm] = useState('');
  const [jmsAssigneeId, setJmsAssigneeId] = useState('all');
  const [jmsProjectFilter, setJmsProjectFilter] = useState('all');
  const [jmsUnitFilter, setJmsUnitFilter] = useState('all');
  const [jmsStatusFilter, setJmsStatusFilter] = useState('all');
  
  const [timesheetSearchTerm, setTimesheetSearchTerm] = useState('');
  const [timesheetSubmitterFilter, setTimesheetSubmitterFilter] = useState('all');
  const [timesheetProjectFilter, setTimesheetProjectFilter] = useState('all');
  
  const [docSearchTerm, setDocSearchTerm] = useState('');

  const [currentMonth, setCurrentMonth] = useState(startOfMonth(new Date()));
  const [jmsView, setJmsView] = useState<'board' | 'list'>('list');
  const [timesheetView, setTimesheetView] = useState<'board' | 'list'>('list');
  const [activeTab, setActiveTab] = useState('jms');
  useEffect(()=>{
    const sync=()=>{const tab=window.location.hash.slice(1);if(['timesheets','documents','jms'].includes(tab))setActiveTab(tab)};
    sync();window.addEventListener('hashchange',sync);
    return ()=>window.removeEventListener('hashchange',sync);
  },[]);

  const assignableUsers = useMemo(() => {
    return jmsAssignees(users);
  }, [users]);

  const canGoToPreviousMonth = useMemo(() => {
    const firstDayOfCurrentMonth = startOfMonth(currentMonth);
    return isAfter(firstDayOfCurrentMonth, implementationStartDate);
  }, [currentMonth]);

  const canGoToNextMonth = useMemo(() => {
    const firstDayOfCurrentMonth = startOfMonth(currentMonth);
    return isBefore(firstDayOfCurrentMonth, startOfToday());
  }, [currentMonth]);

  const longPendingJobs = useMemo(() => {
    if (!user) return [];
    const allowedRoles: Role[] = ['Admin', 'Project Coordinator', 'Document Controller', 'Assistant Document Controller'];
    if (!allowedRoles.includes(user.role)) return [];
    
    return jobProgress.filter(job => {
        const isPendingAck = job.steps.some(s => s.status === 'Pending');
        const isInProgress = job.steps.some(s => s.status === 'Acknowledged');
        
        if (job.status !== 'Completed' && (isPendingAck || isInProgress)) {
            const daysIdle = differenceInDays(new Date(), parseISO(job.lastUpdated));
            return daysIdle > 3;
        }
        return false;
    });
  }, [jobProgress, user]);

  const completedJobs = useMemo(() => {
    if (!user) return [];
    const isPrivileged = ['Admin', 'Project Coordinator', 'Document Controller', 'Assistant Document Controller'].includes(user.role);
    return jobProgress.filter(job => {
      if (job.status !== 'Completed') return false;
      if (job.notedById) return false;
      return isPrivileged || job.creatorId === user.id;
    });
  }, [jobProgress, user]);

  const visibleJobs = useMemo(() => jobProgress.filter(job =>
    canSeeJms(job, user, hasTrackerPermission)
  ), [jobProgress, user, hasTrackerPermission]);

  const jobsInMonth = useMemo(() => {
    return visibleJobs.filter(job => {
        const jobStartDate = job.dateFrom ? parseISO(job.dateFrom) : parseISO(job.createdAt);
        const jobEndDate = job.dateTo ? parseISO(job.dateTo) : null;
        if (!isValid(jobStartDate)) return false;

        if (jobEndDate && isValid(jobEndDate)) {
            return isSameMonth(jobStartDate, currentMonth) || 
                   isSameMonth(jobEndDate, currentMonth) ||
                   (isBefore(jobStartDate, startOfMonth(currentMonth)) && isAfter(jobEndDate, endOfMonth(currentMonth)));
        }
        return isSameMonth(jobStartDate, currentMonth);
    });
  }, [visibleJobs, currentMonth]);

  const availableUnits = useMemo(() => {
    const units = new Set<string>();
    jobsInMonth.forEach(job => {
      if (job.plantUnit) units.add(job.plantUnit);
    });
    return Array.from(units).sort();
  }, [jobsInMonth]);

  const filteredJobs = useMemo(() => {
    let jobs = visibleJobs;

    if (jmsSearchTerm) {
      const lowercasedTerm = jmsSearchTerm.toLowerCase();
      jobs = jobs.filter(job => {
        const project = projects.find(p => p.id === job.projectId);
        const amountStr = job.amount?.toString() || '';
        const formattedAmount = job.amount ? new Intl.NumberFormat('en-IN').format(job.amount) : '';

        return (
            job.title.toLowerCase().includes(lowercasedTerm) ||
            (job.jmsNo && job.jmsNo.toLowerCase().includes(lowercasedTerm)) ||
            (project && project.name.toLowerCase().includes(lowercasedTerm)) ||
            (job.plantUnit && job.plantUnit.toLowerCase().includes(lowercasedTerm)) ||
            amountStr.includes(lowercasedTerm) ||
            formattedAmount.includes(lowercasedTerm)
        );
      });
    } else {
      jobs = jobsInMonth;
    }

    if (jmsProjectFilter !== 'all') {
      jobs = jobs.filter(job => job.projectId === jmsProjectFilter);
    }
    if (jmsUnitFilter !== 'all') {
      jobs = jobs.filter(job => job.plantUnit === jmsUnitFilter);
    }
    if (jmsAssigneeId !== 'all') {
      jobs = jobs.filter(job => {
        const currentStep = job.steps.find(s => s.status === 'Pending' || s.isReturned || s.status === 'Acknowledged');
        if (job.status === 'Completed') {
            const lastStep = job.steps[job.steps.length - 1];
            return lastStep?.completedBy === jmsAssigneeId;
        } else {
            return currentStep?.assigneeId === jmsAssigneeId;
        }
      });
    }

    if (jmsStatusFilter !== 'all') {
      jobs = jobs.filter(job => {
        const hasPending = job.steps.some(s => s.status === 'Pending');
        const hasReturned = job.steps.some(s => s.isReturned);
        const hasInProgress = job.steps.some(s => s.status === 'Acknowledged');

        switch(jmsStatusFilter) {
          case 'pending': return (hasPending || hasReturned) && job.status !== 'Completed';
          case 'in_progress': return hasInProgress && !hasReturned && job.status !== 'Completed';
          case 'completed': return job.status === 'Completed';
          case 'not_completed': return job.status !== 'Completed';
          default: return true;
        }
      });
    }
    
    return jobs;
  }, [visibleJobs, jobsInMonth, jmsSearchTerm, jmsAssigneeId, jmsProjectFilter, jmsUnitFilter, jmsStatusFilter, projects]);

  const filteredTimesheets = useMemo(() => {
    let visibleTs = timesheets.filter(ts => {
      const canViewAll = user?.role === 'Admin' || user?.role === 'Project Coordinator' || user?.role === 'Document Controller' || user?.role === 'Assistant Document Controller';
      if (canViewAll) return true;
      if (ts.submitterId === user?.id || ts.submittedToId === user?.id) return true;
      if (!user?.projectIds) return false;
      return user.projectIds.includes(ts.projectId);
    });

    if (timesheetSearchTerm) {
        const lowercasedTerm = timesheetSearchTerm.toLowerCase();
        return visibleTs.filter(ts => {
            const project = projects.find(p => p.id === ts.projectId);
            return (
              (ts.plantUnit && ts.plantUnit.toLowerCase().includes(lowercasedTerm)) ||
              (project && project.name.toLowerCase().includes(lowercasedTerm))
            );
        });
    }

    if (timesheetSubmitterFilter !== 'all') {
        visibleTs = visibleTs.filter(ts => ts.submitterId === timesheetSubmitterFilter);
    }
    if (timesheetProjectFilter !== 'all') {
        visibleTs = visibleTs.filter(ts => ts.projectId === timesheetProjectFilter);
    }

    return visibleTs.filter(ts => {
        const tsStartDate = parseISO(ts.startDate);
        const tsEndDate = parseISO(ts.endDate);
        if (!isValid(tsStartDate) || !isValid(tsEndDate)) return false;
        return isSameMonth(tsStartDate, currentMonth) || isSameMonth(tsEndDate, currentMonth) || (isBefore(tsStartDate, startOfMonth(currentMonth)) && isAfter(tsEndDate, endOfMonth(currentMonth)));
    });
  }, [timesheets, user, timesheetSearchTerm, currentMonth, timesheetSubmitterFilter, timesheetProjectFilter, projects]);
  
  const filteredDocuments = useMemo(() => {
    if (!docSearchTerm) return documentMovements;
    const lowercasedTerm = docSearchTerm.toLowerCase();
    return documentMovements.filter(doc => doc.title.toLowerCase().includes(lowercasedTerm));
  }, [documentMovements, docSearchTerm]);

  const handleViewJob = (job: JobProgress) => {
    setViewingJob(job);
  };
  
  const handleViewTimesheet = (timesheet: Timesheet) => {
    setViewingTimesheet(timesheet);
  };

  const changeMonth = (amount: number) => {
    setCurrentMonth(prev => addMonths(prev, amount));
    setJmsUnitFilter('all');
  };
  
  const handleTodayClick = () => {
    setCurrentMonth(startOfMonth(new Date()));
    setJmsUnitFilter('all');
  };

  const allSubmitters = useMemo(() => {
    const submitterIds = new Set(timesheets.map(ts => ts.submitterId));
    return jmsAssignees(users).filter(u => submitterIds.has(u.id));
  }, [timesheets, users]);
    
  if (!hasTrackerPermission && !hasCreatedJobs) {
      return (
         <Card className="w-full max-w-md mx-auto mt-20">
             <CardHeader className="text-center items-center">
                 <div className="mx-auto bg-destructive/10 p-3 rounded-full w-fit mb-4">
                     <AlertTriangle className="h-10 w-10 text-destructive" />
                 </div>
                 <CardTitle>Access Denied</CardTitle>
                 <CardDescription>You do not have permission to view this page.</CardDescription>
             </CardHeader>
         </Card>
     );
  }

  return (
    <div
    className="flex flex-col gap-4"
    style={{
        height: "calc(100vh - 165px)"
    }}
>
       <div className="shrink-0">
          <h1 className="text-3xl font-bold tracking-tight">JMS Tracker</h1>
          <p className="text-muted-foreground text-sm">Monitor the progress of Job Measurement Sheets, Timesheets, and Documents.</p>
       </div>
      
       <Tabs value={hasTrackerPermission ? activeTab : 'jms'} onValueChange={setActiveTab} className="flex flex-1 h-0 flex-col min-h-0">
            <div className="shrink-0 mb-2">
                <TabsList className="bg-muted/50">
                    <TabsTrigger value="jms" className="text-xs px-3">JMS Tracker</TabsTrigger>
                    {hasTrackerPermission && <TabsTrigger value="timesheets" className="text-xs px-3">Timesheet Tracker</TabsTrigger>}
                    {hasTrackerPermission && <TabsTrigger value="documents" className="text-xs px-3">Document Tracker</TabsTrigger>}
                </TabsList>
            </div>

            <TabsContent value="jms" className="m-0 flex-1 overflow-hidden">
                <div className="flex h-full flex-col rounded-lg border bg-card">
                    <div className="border-b shrink-0 p-3 space-y-3">
                        <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4">
                            <div className="flex items-center justify-center gap-2">
                                <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => changeMonth(-1)} disabled={!canGoToPreviousMonth || !!jmsSearchTerm}>
                                    <ChevronLeft className="h-4 w-4" />
                                </Button>
                                <Button variant="ghost" className="h-8 px-2 text-sm font-bold" onClick={handleTodayClick} disabled={!!jmsSearchTerm}>
                                  {jmsSearchTerm ? 'Global Search Results' : format(currentMonth, 'MMMM yyyy')}
                                </Button>
                                <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => changeMonth(1)} disabled={!canGoToNextMonth || !!jmsSearchTerm}>
                                    <ChevronRight className="h-4 w-4" />
                                </Button>
                            </div>
                            <div className="flex flex-wrap items-center justify-center sm:justify-end gap-1.5">

                                {hasTrackerPermission && <Button variant="outline" size="sm" onClick={() => setIsPendingDialogOpen(true)} className="relative h-8 px-2">
                                    <Bell className="sm:mr-1.5 h-3.5 w-3.5" />
                                    <span className="hidden sm:inline">Pending with Me</span>
                                    {trackerNotificationCount > 0 && (
                                        <Badge variant="destructive" className="absolute -top-1.5 -right-1.5 h-4 min-w-[1rem] flex items-center justify-center p-0.5 rounded-full text-[9px] animate-pulse">
                                            {trackerNotificationCount}
                                        </Badge>
                                    )}
                                </Button>}
                                {user && ['Admin', 'Project Coordinator', 'Document Controller', 'Assistant Document Controller'].includes(user.role) && (
                                    <Button variant="outline" size="sm" onClick={() => setIsLongPendingDialogOpen(true)} className="h-8 px-2">
                                        <Clock className="sm:mr-1.5 h-3.5 w-3.5" />
                                        <span className="hidden sm:inline">Long Pending</span>
                                        {longPendingJobs.length > 0 && <Badge variant="destructive" className="ml-1.5 h-4 text-[9px]">{longPendingJobs.length}</Badge>}
                                    </Button>
                                )}
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-8 px-2"
                                    onClick={() => setIsCompletedDialogOpen(true)}
                                >
                                    <CheckCircle className="sm:mr-1.5 h-3.5 w-3.5 text-green-600" />
                                    <span className="hidden sm:inline">Completed</span>

                                    {completedJobs.length > 0 && (
                                        <Badge
                                            variant="success"
                                            className="ml-1.5 h-4 text-[9px]"
                                        >
                                            {completedJobs.length}
                                        </Badge>
                                    )}
                                </Button>
                                <OngoingJobsReport jobs={filteredJobs} />
                                {can.create_jms && (
                                    <Button onClick={() => setIsCreateJmsOpen(true)} size="sm" className="h-8 px-2">
                                        <PlusCircle className="sm:mr-1.5 h-3.5 w-3.5" /> 
                                        <span className="hidden sm:inline">New JMS</span>
                                    </Button>
                                )}
                            </div>
                        </div>
                        <div className="flex flex-wrap gap-2 items-center">
                            <div className="relative w-full sm:w-56">
                                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                                <Input
                                    placeholder="Search job, jms no, value..."
                                    className="pl-8 h-8 text-xs"
                                    value={jmsSearchTerm}
                                    onChange={e => setJmsSearchTerm(e.target.value)}
                                />
                            </div>
                            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                                <Select value={jmsProjectFilter} onValueChange={jmsProjectFilter => setJmsProjectFilter(jmsProjectFilter)} disabled={!!jmsSearchTerm}>
                                    <SelectTrigger className="w-[120px] h-8 text-xs"><SelectValue placeholder="Project" /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">All Projects</SelectItem>
                                        {projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                                <Select value={jmsUnitFilter} onValueChange={jmsUnitFilter => setJmsUnitFilter(jmsUnitFilter)} disabled={!!jmsSearchTerm}>
                                    <SelectTrigger className="w-[110px] h-8 text-xs"><SelectValue placeholder="Plant Unit" /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">All Units</SelectItem>
                                        {availableUnits.map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                                <Select value={jmsAssigneeId} onValueChange={jmsAssigneeId => setJmsAssigneeId(jmsAssigneeId)} disabled={!!jmsSearchTerm}>
                                    <SelectTrigger className="w-[120px] h-8 text-xs"><SelectValue placeholder="Assignee" /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">All Assignees</SelectItem>
                                        {assignableUsers.map(u => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                                <Select value={jmsStatusFilter} onValueChange={setJmsStatusFilter} disabled={!!jmsSearchTerm}>
                                    <SelectTrigger className="w-[140px] h-8 text-xs">
                                        <SelectValue placeholder="Workflow Status" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">All Status</SelectItem>
                                        <SelectItem value="not_completed">Not Completed</SelectItem>
                                        <SelectItem value="pending">Action Required</SelectItem>
                                        <SelectItem value="in_progress">In Progress</SelectItem>
                                        <SelectItem value="completed">Completed</SelectItem>
                                    </SelectContent>
                                </Select>
                                <div className="flex items-center gap-1.5 ml-auto">
                                    <Button variant={jmsView === 'board' ? 'secondary' : 'outline'} size="icon" className="h-8 w-8" onClick={() => setJmsView('board')}><LayoutGrid className="h-4 w-4" /></Button>
                                    <Button variant={jmsView === 'list' ? 'secondary' : 'outline'} size="icon" className="h-8 w-8" onClick={() => setJmsView('list')}><List className="h-4 w-4" /></Button>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div className="flex-1 flex flex-col rounded-lg border bg-card overflow-hidden">
                        {jmsView === 'board' ? (
                              <JobProgressBoard jobs={filteredJobs} onViewJob={handleViewJob} />
                        ) : (
                            <JobProgressTable jobs={filteredJobs} onViewJob={handleViewJob} />
                        )}
                    </div>
                </div>
            </TabsContent>

            <TabsContent value="timesheets" className="m-0 flex-1 overflow-hidden">
                <div className="flex h-full flex-col rounded-lg border bg-card">
                    <div className="border-b shrink-0 p-3 space-y-3">
                        <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4">
                            <div className="flex items-center justify-center gap-2">
                                <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => changeMonth(-1)} disabled={!canGoToPreviousMonth || !!timesheetSearchTerm}>
                                    <ChevronLeft className="h-4 w-4" />
                                </Button>
                                <Button variant="ghost" className="h-8 px-2 text-sm font-bold" onClick={handleTodayClick} disabled={!!timesheetSearchTerm}>
                                    {timesheetSearchTerm ? 'Global Search Results' : format(currentMonth, 'MMMM yyyy')}
                                </Button>
                                <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => changeMonth(1)} disabled={!canGoToNextMonth || !!timesheetSearchTerm}>
                                    <ChevronRight className="h-4 w-4" />
                                </Button>
                            </div>
                            <Button onClick={() => setIsCreateTimesheetOpen(true)} size="sm" className="h-8 px-3">
                                <PlusCircle className="mr-1.5 h-3.5 w-3.5" /> 
                                <span className="hidden sm:inline">New Timesheet</span>
                                <span className="sm:hidden">New</span>
                            </Button>
                        </div>
                        <div className="flex flex-wrap gap-2 items-center">
                            <div className="relative w-full sm:w-56">
                                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                                <Input
                                    placeholder="Search unit or project..."
                                    className="pl-8 h-8 text-xs"
                                    value={timesheetSearchTerm}
                                    onChange={e => setTimesheetSearchTerm(e.target.value)}
                                />
                            </div>
                            <div className="flex flex-wrap items-center gap-2 flex-1">
                                <Select value={timesheetProjectFilter} onValueChange={setTimesheetProjectFilter} disabled={!!timesheetSearchTerm}>
                                    <SelectTrigger className="w-[120px] h-8 text-xs"><SelectValue placeholder="Project" /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">All Projects</SelectItem>
                                        {projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                                <Select value={timesheetSubmitterFilter} onValueChange={setTimesheetSubmitterFilter} disabled={!!timesheetSearchTerm}>
                                    <SelectTrigger className="w-[120px] h-8 text-xs"><SelectValue placeholder="Submitter" /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">All Submitters</SelectItem>
                                        {allSubmitters.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                                <div className="flex items-center gap-1.5 ml-auto">
                                    <Button variant={timesheetView === 'board' ? 'secondary' : 'outline'} size="icon" className="h-8 w-8" onClick={() => setTimesheetView('board')}><LayoutGrid className="h-4 w-4" /></Button>
                                    <Button variant={timesheetView === 'list' ? 'secondary' : 'outline'} size="icon" className="h-8 w-8" onClick={() => setViewingTimesheet(null)}><List className="h-4 w-4" /></Button>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div className="flex-1 min-h-0 overflow-auto">
                        {timesheetView === 'board' ? (
                              <TimesheetBoard timesheets={filteredTimesheets} onViewTimesheet={handleViewTimesheet} />
                        ) : (
                            <TimesheetTrackerTable timesheets={filteredTimesheets} onViewTimesheet={handleViewTimesheet} />
                        )}
                    </div>
                </div>
            </TabsContent>

            <TabsContent value="documents" className="m-0 flex-1 overflow-hidden">
                <div className="flex h-full flex-col rounded-lg border bg-card">
                    <div className="border-b shrink-0 p-3 flex justify-between items-center gap-2">
                        <div className="relative flex-1 sm:max-w-md">
                            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                            <Input
                                placeholder="Search document title..."
                                className="pl-8 h-8 text-xs"
                                value={docSearchTerm}
                                onChange={e => setDocSearchTerm(e.target.value)}
                            />
                        </div>
                        <Button onClick={() => setIsCreateDocumentOpen(true)} size="sm" className="h-8 px-3 shrink-0">
                            <Folder className="sm:mr-1.5 h-3.5 w-3.5" /> 
                            <span className="hidden sm:inline">New Tracker</span>
                            <span className="sm:hidden">New</span>
                        </Button>
                    </div>
                    <div className="flex-1 min-h-0 overflow-auto">
                        <DocumentMovementList documents={filteredDocuments} onViewDocument={setViewingDocument} />
                    </div>
                </div>
            </TabsContent>
        </Tabs>

      <CreateTimesheetDialog isOpen={isCreateTimesheetOpen} setIsOpen={setIsCreateTimesheetOpen} />
      <CreateDocumentMovementDialog isOpen={isCreateDocumentOpen} setIsOpen={setIsCreateDocumentOpen} />
      <CreateJobDialog isOpen={isCreateJmsOpen} setIsOpen={setIsCreateJmsOpen} />
      {viewingJob && <ViewJobProgressDialog isOpen={!!viewingJob} setIsOpen={() => setViewingJob(null)} job={viewingJob} />}
      {viewingTimesheet && <ViewTimesheetDialog isOpen={!!viewingTimesheet} setIsOpen={() => setViewingTimesheet(null)} timesheet={viewingTimesheet} />}
      {viewingDocument && <ViewDocumentMovementDialog isOpen={!!viewingDocument} setIsOpen={() => setViewingDocument(null)} movement={viewingDocument} />}
      <PendingActionsDialog isOpen={isPendingDialogOpen} setIsOpen={setIsPendingDialogOpen} onViewJob={handleViewJob} onViewTimesheet={handleViewTimesheet} onViewDocument={setViewingDocument} />
      <LongPendingJmsDialog isOpen={isLongPendingDialogOpen} setIsOpen={setIsLongPendingDialogOpen} longPendingJobs={longPendingJobs} onViewJob={handleViewJob} />
      <CompletedJmsDialog
        isOpen={isCompletedDialogOpen}
        setIsOpen={setIsCompletedDialogOpen}
        onViewJob={handleViewJob}
      />
    </div>
  );
}
