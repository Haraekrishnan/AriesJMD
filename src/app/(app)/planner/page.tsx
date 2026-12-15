'use client';
import { useMemo, useState, useEffect } from 'react';
import { useAuth } from '@/contexts/auth-provider';
import { ALL_PLANNERS, plannerVisibleUsers } from '@/components/planner/planner-visibility';
import CreateEventDialog from '@/components/planner/create-event-dialog';
import styles from '@/components/planner/planner-dashboard.module.css';
import PlannerDashboard from '@/components/planner/planner-dashboard';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import DailyPlanner from '@/components/planner/DailyPlanner';
import { format, isValid, startOfMonth, parseISO } from 'date-fns';
import { useSearchParams, useRouter } from 'next/navigation';

export default function PlannerPage() {
    const { user, users } = useAuth();
    const router = useRouter();
    const [register,setRegister] = useState(false);
    const searchParams = useSearchParams();

    const [selectedUserId, setSelectedUserId] = useState<string>(() => {
        const urlUserId = searchParams.get('userId');
        return urlUserId || ALL_PLANNERS;
    });

    const [selectedDate, setSelectedDate] = useState<Date | undefined>(() => {
        const urlDate = searchParams.get('date');
        return urlDate && isValid(parseISO(urlDate)) ? parseISO(urlDate) : new Date();
    });

    const [currentMonth, setCurrentMonth] = useState(() => {
        const urlDate = searchParams.get('date');
        return urlDate && isValid(parseISO(urlDate)) ? startOfMonth(parseISO(urlDate)) : startOfMonth(new Date());
    });
    
    const visibleUsers = useMemo(() => plannerVisibleUsers(user, users), [user, users]);
    const visibleUserIds = useMemo(() => visibleUsers.map(u => u.id), [visibleUsers]);
    const safeSelectedUserId = selectedUserId === ALL_PLANNERS || visibleUserIds.includes(selectedUserId) ? selectedUserId : ALL_PLANNERS;
    useEffect(() => { setSelectedUserId(searchParams.get('userId') || ALL_PLANNERS); }, [searchParams]);

    const handleUserChange = (userId: string) => {
        setSelectedUserId(userId);
        router.push(`/planner?userId=${userId}`, { scroll: false });
    };

    if(!user)return null;
    const requested=searchParams.get('userId')||'';
    const initialOwner=requested==='all'||visibleUserIds.includes(requested)?requested:'';
    const dateParam=searchParams.get('date');
    const initialDay=dateParam&&isValid(parseISO(dateParam))?format(parseISO(dateParam),'yyyy-MM-dd'):format(new Date(),'yyyy-MM-dd');
    return <>
      <div hidden={register}><DailyPlanner key={JSON.stringify([user.id,initialOwner,initialDay])} uid={user.id} initialDay={initialDay} initialOwner={initialOwner} register={()=>setRegister(true)}/></div>
      {register&&<div><button className="mb-3 text-sm font-semibold text-blue-600" onClick={()=>setRegister(false)}>Back to daily planner</button>

        <div 
          className={styles.page}
          
        >
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shrink-0">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">Planner</h1>
                    <p className="text-muted-foreground font-medium">Plan work, track progress and stay updated.</p>
                </div>
                <div className="flex flex-wrap items-center gap-4">
                    {(
                        <div className="flex items-center gap-2">
                            <Label htmlFor="user-select" className="sr-only">View Planner of:</Label>
                            <Select value={safeSelectedUserId} onValueChange={handleUserChange}>
                                <SelectTrigger className="w-[200px] h-9 font-bold" id="user-select">
                                    <SelectValue placeholder="Select an employee" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value={ALL_PLANNERS}>All team members</SelectItem>
                                    {visibleUsers.map((u, index) => (
                                        <SelectItem key={`${u.id}-${index}`} value={u.id} className="font-bold">{u.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    )}
                    <div className="flex gap-2">
                      <CreateEventDialog isPlanning={true} />
                      <CreateEventDialog isDelegating={true} />
                    </div>
                </div>
            </div>
            
            <PlannerDashboard 
              selectedUserId={safeSelectedUserId}
              visibleUserIds={visibleUserIds} 
              selectedDate={selectedDate} 
              setSelectedDate={setSelectedDate}
              currentMonth={currentMonth}
              setCurrentMonth={setCurrentMonth}
            />
        </div>
    </div>}
    </>;
}
