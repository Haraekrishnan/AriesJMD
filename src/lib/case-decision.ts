import type {EhsObservation,CapaStage,User} from './types';
import {CAPA_STAGES} from './ehs-observations';

export function canReopen(role:string){
 return ['Admin','Project Coordinator','Senior Safety Supervisor','Senior Safety In Charge'].includes(role);
}
export function decideCase(obs:EhsObservation,actor:Pick<User,'id'|'role'>,stage:CapaStage,reopen:boolean,reason:string,id:string,at:string){
 const record=obs.stages?.[stage];
 const note=reason.trim();
 if(!record||!note||note.length>2000)throw Error('Select an existing stage and enter a reason.');
 const next={...obs,lastUpdated:at,stages:{...obs.stages}};
 let action:string;
 if(reopen){
   if(!canReopen(actor.role)||obs.status!=='Closed'||stage==='Initiation'||!CAPA_STAGES.includes(stage)||
      CAPA_STAGES.indexOf(stage)>CAPA_STAGES.indexOf(obs.currentStage))throw Error('Cannot reopen this stage.');
   next.status='In Progress';
   delete next.closedAt;
   delete next.irrelevant;
   next.currentStage=stage;
   for(const step of CAPA_STAGES.slice(CAPA_STAGES.indexOf(stage))){
     const prior=obs.stages[step];
     if(!prior)continue;
     const revised={...prior};
     revised.status=step===stage?'Returned':'Pending';
     delete revised.actionedAt;delete revised.actionedById;
     delete revised.reviewedAt;delete revised.reviewedById;
     delete revised.reviewAssigneeId;delete revised.reviewTargetDate;
     delete revised.reworkReason;
     if(step===stage){
       revised.assigneeId=prior.assigneeId||actor.id;
       revised.reworkReason=note;
     }
     next.stages[step]=revised;
   }
   action='Reopened at '+stage+' for correction. '+note;
 }else{
   if(obs.status==='Closed'||obs.currentStage!=='Investigation'||stage!=='Investigation'||
      !(canReopen(actor.role)||(record.assigneeId===actor.id&&['Pending','Returned'].includes(record.status))))throw Error('Cannot close this investigation.');
   next.status='Closed';
   next.closedAt=at;
   next.irrelevant={reason:note,by:actor.id,at};
   action='Closed/Irrelevant during Investigation. '+note;
 }
 next.activities={...obs.activities,[id]:{id,userId:actor.id,date:at,action}};
 return next;
}