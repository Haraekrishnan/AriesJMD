import type { User } from './types';
export function supervisorChoices(users:User[],employeeId?:string){
 const excluded=new Set<string>();
 if(employeeId){
   const reports=[employeeId];
   while(reports.length){
     const id=reports.pop()!;
     if(excluded.has(id))continue;
     excluded.add(id);
     for(const u of users)if(u.supervisorId===id)reports.push(u.id);
   }
 }
 return users.filter(u=>!excluded.has(u.id)&&u.status!=='deactivated'&&
   ['Admin','Project Coordinator','Supervisor','Senior Safety Supervisor','Store in Charge','Document Controller'].includes(u.role));
}
