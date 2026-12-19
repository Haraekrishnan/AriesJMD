'use client';

import { useAuth } from '@/contexts/auth-provider';
import RequestedUpdates from './RequestedUpdates';
import SupervisorTasks from './SupervisorTasks';

export default function RecentPlannerActivity() {
  const { user } = useAuth();
  return user ? <><RequestedUpdates key={user.id} uid={user.id} /><SupervisorTasks key={user.id} uid={user.id} /></> : null;
}
