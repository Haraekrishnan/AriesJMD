import type {User,Timesheet} from './types';

export function canReceiveOffice(user?:User|null){
 return !!user && user.status!=='locked' && user.status!=='deactivated' &&
   ['Admin','Project Coordinator','Document Controller','Assistant Document Controller'].includes(user.role);
}

export function officeReceipt(current:Timesheet|null,user:User,id:string,key:string,now:string){
 if(!current||current.status!=='Sent To Office'||!canReceiveOffice(user))return;
 const entry={id:key,userId:user.id,date:now,eventId:id,text:'Acknowledged by office.'};
 return {...current,status:'Office Acknowledged',officeAcknowledgedById:user.id,officeAcknowledgedDate:now,
   lastUpdated:now,comments:{...current.comments,[key]:entry}};
}
