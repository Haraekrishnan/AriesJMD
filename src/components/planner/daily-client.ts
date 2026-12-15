import {auth} from '@/lib/rtdb';
export const stagedPlanner=process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID==='aries-jmd-staging-20261202';
export async function plannerRequest(uid:string,body:object){
  if(!auth.currentUser||auth.currentUser.uid!==uid)throw Error('Sign in again.');
  const token=await auth.currentUser.getIdToken();
  const res=await fetch('/api/daily-planner',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});
  const data=await res.json();
  if(!res.ok)throw Error(data.error||'Planner request failed.');
  return data;
}
