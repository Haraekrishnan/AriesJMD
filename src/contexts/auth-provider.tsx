
'use client';

import React, { createContext, useContext, ReactNode, useState, useEffect, useCallback, Dispatch, SetStateAction, useMemo, useRef } from 'react';
import { type DecorationTheme, User, RoleDefinition, Permission, ALL_PERMISSIONS, PasswordResetRequest, UnlockRequest, Feedback, FeedbackStatus, DailyPlannerComment, PlannerEvent, Role, NotificationSettings } from '@/lib/types';
import { useRouter } from 'next/navigation';
import { inMemoryPersistence, setPersistence, signInWithCustomToken, signOut } from 'firebase/auth';
import { auth, rtdb } from '@/lib/rtdb';
import { ref, onValue, get, query, orderByChild, equalTo, update, push, set, remove } from 'firebase/database';
import useLocalStorage from '@/hooks/use-local-storage';
import { visibleEvents } from '@/components/planner/planner-visibility';
import { plannerNotificationTotal } from '@/components/planner/planner-notifications';
import { sendNotificationEmail } from '@/app/actions/sendNotificationEmail';
import { useToast } from '@/hooks/use-toast';
import { fileToBase64 } from '@/lib/fileToBase64';

// --- TYPE DEFINITIONS ---

type PermissionsObject = Record<Permission, boolean>;

type AuthContextType = {
  user: User | null;
  loading: boolean;
  users: User[];
  roles: RoleDefinition[];
  passwordResetRequests: PasswordResetRequest[];
  unlockRequests: UnlockRequest[];
  can: PermissionsObject;
  appName: string;
  appLogo: string | null;
  activeTheme: DecorationTheme;
  plannerNotificationCount: number;

  login: (email: string, pass: string) => Promise<{ success: boolean; vendor?: boolean; user?: User }>;
  logout: () => void;
  updateProfile: (name: string, email: string, avatarFile: File | null, password?: string, signatureFile?: File | null) => Promise<boolean>;
  requestPasswordReset: (email: string) => Promise<boolean>;
  resetPassword: (email: string, code: string, newPass: string) => Promise<boolean>;
  lockUser: (userId: string) => void;
  unlockUser: (userId: string) => void;
  requestUnlock: (userId: string, userName: string) => Promise<void>;
  resolveUnlockRequest: (requestId: string, userId: string) => Promise<void>;
  cancelUnlockRequest: (requestId: string) => Promise<void>;
  addUser: (user: Omit<User, 'id' | 'avatar' | 'status'>) => Promise<boolean>;
  updateUser: (user: User) => Promise<boolean>;
  deleteUser: (userId: string) => void;
  addRole: (role: Omit<RoleDefinition, 'id' | 'isEditable'>) => Promise<boolean>;
  updateRole: (role: RoleDefinition) => Promise<boolean>;
  deleteRole: (roleId: string) => Promise<boolean>;
  updateBranding: (name: string, logo: string | null) => void;
  updateActiveTheme: (theme: DecorationTheme) => Promise<void>;
  addActivityLog: (userId: string, action: string, details?: string) => void;
  getVisibleUsers: () => User[];
  getAssignableUsers: () => User[];
  clearInventoryTransferHistory: () => void;
  markPlannerEventAsViewed: (eventId: string) => void;
  updateUserViewPreference: (key: 'jmsTracker' | 'timesheetTracker', value: 'board' | 'list') => void;
  markFeatureAsViewed: (featureId: string) => void;
};

// --- HELPER FUNCTIONS ---

const createDataListener = <T extends {}>(
    path: string,
    setData: Dispatch<SetStateAction<Record<string, T>>>,
) => {
    const dbRef = ref(rtdb, path);
    const listener = onValue(dbRef, (snapshot) => {
        const data = snapshot.val() || {};
        const processedData = Object.keys(data).reduce((acc, key) => {
            acc[key] = { ...data[key], id: key };
            return acc;
        }, {} as Record<string, T>);
        setData(currentData => {
            if (JSON.stringify(currentData) === JSON.stringify(processedData)) {
                return currentData;
            }
            return processedData;
        });
    });
    return () => listener();
};

// --- CONTEXT ---

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [storedUserId, setAppStoredUserId, sessionHydrated] = useLocalStorage<string | null>('aries-userId-v1', null);
  const [usersById, setUsersById] = useState<Record<string, User>>({});
  const [rolesById, setRolesById] = useState<Record<string, RoleDefinition>>({});
  const [passwordResetRequestsById, setPasswordResetRequestsById] = useState<Record<string, PasswordResetRequest>>({});
  const [unlockRequestsById, setUnlockRequestsById] = useState<Record<string, UnlockRequest>>({});
  const [appName, setAppName] = useState('Aries Marine');
  const [appLogo, setAppLogo] = useState<string | null>(null);
  const [activeTheme, setActiveTheme] = useState<DecorationTheme>('none');
  const [plannerEventsById, setPlannerEventsById] = useState<Record<string, PlannerEvent>>({});
  const [dailyPlannerCommentsById, setDailyPlannerCommentsById] = useState<Record<string, DailyPlannerComment>>({});

  const users = useMemo(() => Object.values(usersById), [usersById]);
  const roles = useMemo(() => Object.values(rolesById), [rolesById]);
  const passwordResetRequests = useMemo(() => Object.values(passwordResetRequestsById), [passwordResetRequestsById]);
  const unlockRequests = useMemo(() => Object.values(unlockRequestsById), [unlockRequestsById]);
  const plannerEvents = useMemo(() => Object.values(plannerEventsById), [plannerEventsById]);
  const dailyPlannerComments = useMemo(() => Object.values(dailyPlannerCommentsById), [dailyPlannerCommentsById]);
  
  const { toast } = useToast();
  const router = useRouter();

  const can: PermissionsObject = useMemo(() => {
    const userRole = roles.find(r => r.name === user?.role);
    const permissions = userRole?.permissions || [];
    const canObject: PermissionsObject = {} as PermissionsObject;
    for (const permission of ALL_PERMISSIONS) {
      canObject[permission] = permissions.includes(permission);
    }
    canObject.manage_recruitment_sheet = user?.role === 'Admin' || canObject.manage_recruitment_sheet;
    canObject.view_recruitment_sheet = canObject.manage_recruitment_sheet || canObject.view_recruitment_sheet;
    return canObject;
  }, [user, roles]);

  const plannerNotificationCount = useMemo(() => user ? plannerNotificationTotal(user.id, visibleEvents(plannerEvents,user,users), dailyPlannerComments) : 0, [user, users, plannerEvents, dailyPlannerComments]);

  const addActivityLog = useCallback((userId: string, action: string, details?: string) => {
    if (!userId) return;
    const logRef = push(ref(rtdb, 'activityLogs'));
    const newLog = {
      userId, action, details: details || null, timestamp: new Date().toISOString(),
    };
    set(logRef, newLog);
  }, []);


  const portal = useCallback(async (action:string,body:Record<string,unknown>={})=>{
    try{
      const res=await fetch('/api/agreements',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:storedUserId,action,...body})})
      const data=await res.json()
      if(!res.ok)throw Error(data.message)
      return data
    }catch(e){toast({title:'Account request failed',description:(e as Error).message,variant:'destructive'});return null}
  },[storedUserId,toast])
  const login = useCallback(async(email:string,pass:string)=>{
    setLoading(true)
    const result=await portal('login',{email,password:pass})
    if(result?.landing==='/vendor'){
      await signOut(auth).catch(()=>{})
      setAppStoredUserId(null)
      setUser(null)
      window.location.replace('/vendor')
      return {success:true,vendor:true}
    }
    setLoading(false)
    if(!result?.user)return {success:false}
    const foundUser:User=result.user
    setAppStoredUserId(foundUser.id)
    return {success:true,user:foundUser}
  },[portal,setAppStoredUserId,addActivityLog])
  const logout = useCallback(() => {
    void signOut(auth).catch(()=>{})
    if(storedUserId) void fetch('/api/agreements',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'logout',id:storedUserId})}).catch(()=>{});
    setAppStoredUserId(null);
    setUser(null);
  }, [setAppStoredUserId,storedUserId]);
  
  const prevUserRef = useRef<User | null>(null);
  useEffect(() => {
    if (prevUserRef.current && !user) {
      router.replace('/login');
    }
    prevUserRef.current = user;
  }, [user, addActivityLog, router]);


  const updateUser = useCallback(async (updatedUser: User): Promise<boolean> => {
    const { id, ...data } = updatedUser;
    const dataToSave: any = { ...data };
    
    if (dataToSave.supervisorId === 'none' || dataToSave.supervisorId === undefined) {
      dataToSave.supervisorId = null;
    }
    
    if (updatedUser.signatureBase64) dataToSave.signatureBase64 = updatedUser.signatureBase64;
    if (updatedUser.avatar) dataToSave.avatar = updatedUser.avatar;

    Object.keys(dataToSave).forEach(key => {
        if (dataToSave[key] === undefined) {
            delete dataToSave[key];
        }
    });

    try {
        if(!await portal('account',{target:id,changes:dataToSave}))return false;
        return true;
    } catch (error) {
        console.error("[AuthProvider] Database update failed:", error);
        return false;
    }
  }, [user,portal]);
  
  const updateProfile = useCallback(async (name: string, email: string, avatarFile: File | null, password?: string, signatureFile?: File | null): Promise<boolean> => {
    if (!user) {
        return false;
    }

    try {
        const updatedUser: User = { ...user, name, email };
        if (password) updatedUser.password = password;

        if (avatarFile) {
            const avatarBase64 = await fileToBase64(avatarFile);
            updatedUser.avatar = avatarBase64;
        }

        if (signatureFile) {
            const signatureBase64 = await fileToBase64(signatureFile);
            updatedUser.signatureBase64 = signatureBase64;
            updatedUser.signatureUrl = ""; 
        }
        
        const success = await updateUser(updatedUser);
        return success;
    } catch (error) {
        console.error("[AuthProvider] updateProfile exception:", error);
        toast({
            variant: "destructive",
            title: "Update Failed",
            description: "An error occurred while updating the profile."
        });
        return false;
    }
  }, [user, updateUser, toast]);

  const requestPasswordReset = useCallback(async(email:string)=>!!await portal('requestReset',{email}),[portal])
  const resetPassword = useCallback(async(email:string,code:string,newPass:string)=>!!await portal('reset',{email,code,password:newPass}),[portal])
  const resolveResetRequest = useCallback(()=>{},[])
  const lockUser = useCallback((target:string)=>portal('account',{target,changes:{status:'locked'}}),[portal])
  const unlockUser = useCallback((target:string)=>portal('account',{target,changes:{status:'active'}}),[portal])
  const requestUnlock = useCallback(async (userId: string, userName: string) => {
    if (!user || user.id !== userId) throw new Error('You can only request access for your own account.');
    const existing = await get(query(ref(rtdb, 'unlockRequests'), orderByChild('userId'), equalTo(userId)));
    if (Object.values(existing.val() || {}).some((r: any) => r.status === 'pending')) return;
    await set(push(ref(rtdb, 'unlockRequests')), { userId, userName, date: new Date().toISOString(), status: 'pending' });
  }, [user]);

  const resolveUnlockRequest = useCallback(async (requestId: string, userId: string) => {
    if (!user || !(user.role === 'Admin' || can.manage_user_lock_status)) throw new Error('Permission denied.');
    const snapshot = await get(ref(rtdb, 'unlockRequests/' + requestId));
    if (!snapshot.exists() || snapshot.val().status !== 'pending' || snapshot.val().userId !== userId) throw new Error('This request is no longer pending.');
    const pending = await get(query(ref(rtdb, 'unlockRequests'), orderByChild('userId'), equalTo(userId)));
    if(!await unlockUser(userId))throw Error('Unlock failed'); const changes: Record<string, unknown> = {};
    Object.entries(pending.val() || {}).forEach(([id, value]: [string, any]) => {
      if (value.status === 'pending') {
        changes['unlockRequests/' + id + '/status'] = 'resolved';
        changes['unlockRequests/' + id + '/handledBy'] = user.id;
        changes['unlockRequests/' + id + '/handledAt'] = new Date().toISOString();
      }
    });
    await update(ref(rtdb), changes);
    addActivityLog(user.id, 'Account unlock request resolved', 'Unlocked account: ' + snapshot.val().userName);
  }, [user, can.manage_user_lock_status, addActivityLog,unlockUser]);

  const cancelUnlockRequest = useCallback(async (requestId: string) => {
    const snapshot = await get(ref(rtdb, 'unlockRequests/' + requestId));
    const request = snapshot.val();
    if (!user || !(user.role === 'Admin' || can.manage_user_lock_status || request?.userId === user.id)) throw new Error('Permission denied.');
    if (!request || request.status !== 'pending') throw new Error('This request is no longer pending.');
    await update(ref(rtdb, 'unlockRequests/' + requestId), { status: 'cancelled', handledBy: user.id, handledAt: new Date().toISOString() });
    addActivityLog(user.id, 'Account unlock request cancelled', 'Account: ' + request.userName);
  }, [user, can.manage_user_lock_status, addActivityLog]);

  const addUser=useCallback(async(data:Omit<User,'id'|'avatar'|'status'>)=>{
    const target=push(ref(rtdb,'users')).key!
    const ok=await portal('account',{target,changes:{...data,status:'active',supervisorId:data.supervisorId==='none'?null:data.supervisorId||null,avatar:'https://i.pravatar.cc/150?u='+target,planningScore:0}})
    if(ok&&user)addActivityLog(user.id,'New User Added',data.name)
    return !!ok
  },[portal,user,addActivityLog])
  const deleteUser=useCallback(async(target:string)=>{
    const u=usersById[target];if(!u)return
    if(await portal('account',{target,changes:{status:'deactivated',email:'deactivated_'+Date.now()+'_'+u.email}})) {
      if(user)addActivityLog(user.id,'User Deactivated',u.name)
      toast({title:'User access removed'})
    }
  },[portal,user,usersById,addActivityLog,toast])
  const addRole=useCallback(async(changes:Omit<RoleDefinition,'id'|'isEditable'>)=>!!await portal('role',{target:push(ref(rtdb,'roles')).key,changes}),[portal])
  const updateRole=useCallback(async({id,...changes}:RoleDefinition)=>!!await portal('role',{target:id,changes}),[portal])
  const deleteRole=useCallback(async(target:string)=>!!await portal('role',{target,changes:null}),[portal])
  const updateBranding = useCallback((name: string, logo: string | null) => {
    if (!user || user.role !== 'Admin') {
      toast({ variant: 'destructive', title: 'Permission Denied', description: 'Only administrators can change branding settings.' });
      return;
    }
    const updates: { [key: string]: any } = { '/branding/appName': name };
    if (logo !== undefined) updates['/branding/appLogo'] = logo;
    update(ref(rtdb), updates);
    addActivityLog(user.id, 'Branding Updated', `App name changed to "${name}"`);
  }, [user, addActivityLog, toast]);

  const updateActiveTheme = useCallback((theme: DecorationTheme) => {
    return set(ref(rtdb, 'decorations/activeTheme'), theme);
  }, []);

  const getSubordinateChain = useCallback((userId: string, allUsers: User[]): Set<string> => {
    const subordinates = new Set<string>();
    const queue = [userId];
    const visited = new Set<string>();
  
    while (queue.length > 0) {
      const currentId = queue.shift()!;
      if(visited.has(currentId)) continue;
      visited.add(currentId);

      const directReports = allUsers.filter(u => u.supervisorId === currentId);
      directReports.forEach(report => {
        if (!subordinates.has(report.id)) {
          subordinates.add(report.id);
          queue.push(report.id);
        }
      });
    }
    return subordinates;
  }, []);

  const getVisibleUsers = useCallback(() => {
    if (!user) return [];
    
    const highLevelRoles: RoleDefinition['name'][] = ['Admin', 'Manager', 'Project Coordinator'];
    const supervisorRoles: RoleDefinition['name'][] = [
      'Supervisor', 
      'Junior Supervisor', 
      'Senior Safety Supervisor', 
      'Safety Supervisor',
      'Document Controller',
      'Store in Charge',
      'Assistant Store Incharge'
    ];
  
    if (highLevelRoles.includes(user.role)) {
      if (user.role === 'Manager' || user.role === 'Admin') return users.filter(u => u.status !== 'deactivated');
      if (user.role === 'Project Coordinator') return users.filter(u => u.role !== 'Manager' && u.status !== 'deactivated');
    }
  
    let visibleUserIds = new Set<string>([user.id]);
    const myDirectReports = users.filter(u => u.supervisorId === user.id && u.status !== 'deactivated');
    myDirectReports.forEach(u => visibleUserIds.add(u.id));

    if (supervisorRoles.includes(user.role) && user.supervisorId) {
      const directSupervisor = users.find(u => u.id === user.supervisorId);
      if (directSupervisor && supervisorRoles.includes(directSupervisor.role)) {
        getSubordinateChain(directSupervisor.id, users).forEach(id => visibleUserIds.add(id));
      }
    }
  
    return users.filter(u => visibleUserIds.has(u.id) && u.id !== user.supervisorId && u.status !== 'deactivated');
  }, [user, users, getSubordinateChain]);

  const getAssignableUsers = useCallback(() => {
    if (!user) return [];
    return users.filter(u => u.role !== 'Manager' && u.status === 'active');
  }, [user, users]);
  
  const clearInventoryTransferHistory = useCallback(() => {}, []);
  
  const markPlannerEventAsViewed = useCallback((eventId: string) => {
    if (!user) return;
    update(ref(rtdb, `plannerEvents/${eventId}/viewedBy`), { [user.id]: true });
  }, [user]);

  const updateUserViewPreference = useCallback((key: 'jmsTracker' | 'timesheetTracker', value: 'board' | 'list') => {
    if (!user) return;
    const path = `users/${user.id}/viewPreferences/${key}`;
    set(ref(rtdb, path), value);
  }, [user]);

  const markFeatureAsViewed = useCallback((featureId: string) => {
    if (!user) return;
    const path = `users/${user.id}/viewedFeatures/${featureId}`;
    set(ref(rtdb, path), true);
  }, [user]);

  useEffect(() => {
    if (!sessionHydrated) return;
    let active = true;
    if (storedUserId) setLoading(true);
    const unsubscribers = [
      onValue(ref(rtdb, 'branding'), (snapshot) => {
        const data = snapshot.val();
        if (data) {
          setAppName(currentAppName => {
            const newName = data.appName || 'Aries Marine';
            if (newName === currentAppName) return currentAppName;
            return newName;
          });
          setAppLogo(currentAppLogo => {
            const newLogo = data.appLogo || null;
            if (newLogo === currentAppLogo) return currentAppLogo;
            return newLogo;
          });
        }
      }),
      onValue(ref(rtdb, 'decorations/activeTheme'), (snapshot) => {
        const newTheme = snapshot.val() || 'none';
        setActiveTheme(currentTheme => {
            if (currentTheme === newTheme) {
                return currentTheme;
            }
            return newTheme;
        });
      }),
    ];

    if (!storedUserId) {
        setLoading(false);
    } else {
      let stop=()=>{}
      void fetch('/api/agreements',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'databaseSession',id:storedUserId})}).then(async response=>{
      if(!active)return
      if(response.status===401||response.status===403){logout();setLoading(false);return}
      if(!response.ok)throw Error()
      const {databaseToken,locked,until}=await response.json()
      if(!active)return
      await setPersistence(auth,inMemoryPersistence)
      if(!active)return
      await signInWithCustomToken(auth,databaseToken)
      if(!active)return
      const timer=setTimeout(logout,Math.max(0,until-Date.now()))
      unsubscribers.push(()=>clearTimeout(timer))
      if(locked){
        unsubscribers.push(onValue(query(ref(rtdb,'unlockRequests'),orderByChild('userId'),equalTo(storedUserId)),snap=>setUnlockRequestsById(snap.val()||{})))
      }else unsubscribers.push(
        createDataListener('users', setUsersById),
        createDataListener('roles', setRolesById),
        createDataListener('passwordResetRequests', setPasswordResetRequestsById),
        createDataListener('unlockRequests', setUnlockRequestsById),
        createDataListener('plannerEvents', setPlannerEventsById),
        createDataListener('dailyPlannerComments', setDailyPlannerCommentsById),
      );
      const userRef = ref(rtdb, `users/${storedUserId}`);
      const unsubscribeUser = onValue(userRef, (snapshot) => {
        if (!active) return;
        if(snapshot.exists()) {
          const userData = { id: snapshot.key!, ...snapshot.val() };
          if(locked !== (userData.status==="locked")){window.location.reload();return}
          setUser(currentUser => {
            if (JSON.stringify(currentUser) === JSON.stringify(userData)) {
              return currentUser;
            }
            return userData;
          });
        } else {
          logout();
        }
        setLoading(false);
      },()=>{if(active)logout()});
      stop=unsubscribeUser
      }).catch(()=>{if(active){setAppStoredUserId(null);setUser(null);setLoading(false)}})
      unsubscribers.push(()=>stop())
    }

    return () => {active = false;unsubscribers.forEach(unsubscribe => unsubscribe());};
  }, [storedUserId, logout, sessionHydrated]);

  const contextValue: AuthContextType = {
    user, loading: loading || !sessionHydrated || Boolean(storedUserId && user?.id !== storedUserId), users, roles, passwordResetRequests, unlockRequests, can, appName, appLogo, activeTheme, plannerNotificationCount,
    login, logout, updateProfile, requestPasswordReset,
    resetPassword, lockUser, unlockUser, requestUnlock, resolveUnlockRequest, cancelUnlockRequest, addUser, updateUser, deleteUser, addRole, updateRole, deleteRole, updateBranding, updateActiveTheme, addActivityLog, getVisibleUsers, getAssignableUsers, clearInventoryTransferHistory, markPlannerEventAsViewed,
    updateUserViewPreference, markFeatureAsViewed
  };

  return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>;
}

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

