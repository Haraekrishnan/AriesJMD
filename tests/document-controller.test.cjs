const {test}=require('node:test'),assert=require('node:assert/strict');
function load(path){
 const m={exports:{}};
 new Function('module','exports','require',require('esbuild').buildSync({entryPoints:['src/'+path+'.ts'],write:false,platform:'node',format:'cjs'}).outputFiles[0].text)(m,m.exports,require);
 return m.exports;
}
const {supervisorChoices}=load('lib/account-supervisors');
const {canReceiveOffice,officeReceipt}=load('lib/office-receipt');
const {canSeeJms}=load('components/job-progress/jms-visibility');
const {canReassignJms}=load('components/job-progress/jms-users');
const lead={role:'Document Controller',id:'lead'},assistant={role:'Assistant Document Controller',id:'assistant',supervisorId:'lead'};
test('controllers supervise assistants without circular reporting',()=>{
 const people=[lead,assistant,{role:'Supervisor',id:'child',supervisorId:'assistant'}];
 assert.deepEqual(supervisorChoices(people,'assistant'),[lead]);
 assert.deepEqual(supervisorChoices(people,'lead'),[]);
 assert(supervisorChoices(people).includes(lead));
});
test('both controller roles can view and reassign JMS and receive timesheets',()=>{
 for(const u of [lead,assistant]){
   assert(canSeeJms({projectId:'remote',steps:[]},u,true));
   assert(canReassignJms(u,false));
   assert(canReceiveOffice(u));
   assert(!canReceiveOffice({...u,status:'locked'}));
 }
 assert(!canReceiveOffice({role:'Team Member'}));
});
test('office acknowledgement preserves prior comments and first receiver',()=>{
 const ts={status:'Sent To Office',comments:{old:{text:'submitted'}}};
 const saved=officeReceipt(ts,assistant,'ts','note','now');
 assert.equal(saved.officeAcknowledgedById,assistant.id);
 assert.equal(saved.comments.note.userId,assistant.id);
 assert.equal(saved.comments.old.text,'submitted');
 assert.equal(officeReceipt(saved,lead,'ts','other','later'),undefined);
 assert.equal(officeReceipt({...ts,status:'Pending'},assistant,'ts','note','now'),undefined);
});