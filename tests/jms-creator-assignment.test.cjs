const {test}=require('node:test');
const assert=require('node:assert/strict');
const ts=require('typescript');
const vm=require('node:vm');
const source=require('node:fs').readFileSync('src/contexts/planner-provider.tsx','utf8');
function setup(name){
 const start=source.indexOf('const '+name+' = useCallback(');
 const end=source.indexOf('\n    const ',start+1);
 const text=source.slice(start,end);
 const writes=[];
 const context={user:{id:'creator',name:'Creator',role:'Admin'},can:{manage_job_progress:true},users:[],notificationSettings:{},rtdb:{},jobProgressById:{job:{id:'job',title:'Job',steps:[{id:'step-0',assigneeId:'creator',status:'Acknowledged'}]}},useCallback:fn=>fn,ref:(_,path)=>path,push:()=> 'jobProgress/new',set:(path,data)=>writes.push({path,data}),update:(_,data)=>writes.push({data}),toast:()=>{},addJobStepComment:()=>{},finalizeJob:()=>{},sendNotificationEmail:()=>{}};
 vm.runInNewContext(ts.transpileModule(text+'\nglobalThis.action='+name,{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText,context);
 return {context,writes};
}
for(const name of ['JMS created','JMS no created'])test(name+' belongs to its creator and is automatically acknowledged',()=>{
 const {context,writes}=setup('createJobProgress');context.action({title:'Job',steps:[{name,assigneeId:'other'}]});
 const step=writes[0].data.steps[0];assert.equal(step.assigneeId,'creator');assert.equal(step.status,'Acknowledged');assert.ok(step.acknowledgedAt);
});
test('handover to JMS no created is self assigned, acknowledged and accepts an ISO due date',()=>{
 const {context,writes}=setup('addAndCompleteStep');context.action('job','step-0','Done',undefined,{jmsNo:'123'},{name:'JMS no created',assigneeId:null,dueDate:'2026-12-03T00:00:00.000Z'});
 const data=writes[0].data;const step=data['jobProgress/job/steps/1'];assert.equal(step.assigneeId,'creator');assert.equal(step.status,'Acknowledged');assert.ok(step.acknowledgedAt);assert.equal(step.dueDate,'2026-12-03T00:00:00.000Z');assert.equal(data['jobProgress/job/steps/0/status'],'Completed');assert.equal(data['jobProgress/job/jmsNo'],'123');
});
test('ordinary handovers keep selected owner and require acknowledgement',()=>{
 const {context,writes}=setup('addAndCompleteStep');context.action('job','step-0','Done',undefined,undefined,{name:'JMS Handed Over to',assigneeId:'other',dueDate:null});const step=writes[0].data['jobProgress/job/steps/1'];assert.equal(step.assigneeId,'other');assert.equal(step.status,'Pending');assert.equal(step.acknowledgedAt,null);
});
