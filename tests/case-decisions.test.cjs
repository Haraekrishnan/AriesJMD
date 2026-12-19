const {test}=require('node:test'),assert=require('node:assert/strict');
const load=path=>{
 const code=require('esbuild').buildSync({entryPoints:['src/lib/'+path+'.ts'],bundle:true,write:false,format:'cjs',platform:'node'}).outputFiles[0].text;
 const mod={exports:{}};
 new Function('module','exports','require',code)(mod,mod.exports,require);
 return mod.exports;
};
const {decideCase}=load('case-decision'),{transitionCase}=load('capa-handoff'),{workflowStatus,needsAction}=load('capa-workflow');
const actor={id:'a',role:'Safety Supervisor',name:'Owner'};
const obs={currentStage:'Investigation',status:'Open',stages:{Investigation:{status:'Pending',assigneeId:'a',attachments:{doc:{id:'doc'}}}}};
const decide=(o,role,reopen,note='Documented reason')=>decideCase(o,{...actor,role},'Investigation',reopen,note,'key'+reopen,new Date().toISOString());
test('owner draft persists through reload without advancing, then submits',()=>{
 const save=(o,user,action,data)=>transitionCase(o,'Investigation',user,[{id:'r',role:'Admin',name:'Reviewer'}],action,{assigneeId:'r',targetDate:'2099-01-01'},data,'',new Date(),'id');
 const row=JSON.parse(JSON.stringify(save(obs,actor,'draft',{who:'Crew'})));
 assert.equal(row.stages.Investigation.drafts.a.values.who,'Crew');
 assert.equal(row.stages.Investigation.status,'Pending');
 const {filterObservations,EMPTY_OBSERVATION_FILTERS}=load('ehs-observations');
 assert.equal(filterObservations([row],EMPTY_OBSERVATION_FILTERS,'drafts','a').length,1);
 assert.equal(filterObservations([row],EMPTY_OBSERVATION_FILTERS,'drafts','b').length,0);
 assert.throws(()=>save(row,{...actor,id:'b'},'draft',{}));
 assert.throws(()=>save(row,actor,'submit',{}));
 const data=Object.fromEntries(Object.keys(load('capa-workflow').REQUIRED_STAGE_FIELDS.Investigation).map(k=>[k,'entered']));
 Object.assign(data,{whenDate:'2025-01-01',whenTime:'09:00'});
 const result=save(row,actor,'submit',data);
 assert.equal(result.stages.Investigation.status,'In Progress');
 assert.equal(result.stages.Investigation.drafts,undefined);
});
test('irrelevant requires remark and privileged reopening preserves evidence',()=>{
 assert.throws(()=>decide(obs,actor.role,false,' '));
 const closed=decide(obs,actor.role,false);
 assert.equal(workflowStatus(closed),'Closed/Irrelevant');
 const {filterObservations,EMPTY_OBSERVATION_FILTERS}=load('ehs-observations');
 assert.equal(filterObservations([closed],EMPTY_OBSERVATION_FILTERS,'irrelevant').length,1);
 assert.equal(filterObservations([closed],EMPTY_OBSERVATION_FILTERS,'closed').length,0);
 assert.equal(needsAction(closed,'a'),false);
 assert.throws(()=>decide(closed,actor.role,true));
 for(const role of ['Project Coordinator','Admin','Senior Safety Supervisor']){
  const next=decide(closed,role,true);
  assert.equal(next.stages.Investigation.attachments.doc.id,'doc');
  assert.equal(next.irrelevant,undefined);
  assert.equal(next.stages.Investigation.status,'Returned');
  assert.equal(Object.keys(next.activities).length,2);
 }
});
test('ordinary closed case can return to investigation with subsequent review reset',()=>{
 const next=decide({...obs,status:'Closed',currentStage:'Closure',stages:{...obs.stages,Closure:{status:'Completed',data:{finalSummary:'original'}}}},'Admin',true);
 assert.equal(next.stages.Closure.status,'Pending');
 assert.equal(next.stages.Closure.data.finalSummary,'original');
});
