'use client';

import { useAuth } from '@/contexts/auth-provider';
import SupervisorTasks from './SupervisorTasks';

export default function RecentPlannerActivity() {
  const { user } = useAuth();
  return user ? <SupervisorTasks key={user.id} uid={user.id} /> : null;
}
