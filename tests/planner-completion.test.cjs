const {test}=require('node:test'),assert=require('node:assert/strict');
const m={exports:{}};
new Function('module','exports','require',require('esbuild').buildSync({
  entryPoints:['src/components/planner/completion.ts'],write:false,platform:'node',format:'cjs'
}).outputFiles[0].text)(m,m.exports,require);
const {completion,statusChanges}=m.exports;
const due='2026-12-21';
const at='2026-12-21T18:35:00Z';
test('late completion rolls into next IST date',()=>{
 const changes=statusChanges(due,'Completed','user',at,'a');
 assert.equal(changes['completionDates/'+due],'2026-12-22');
 assert.deepEqual(changes['statusHistory/'+due+'/a'],{by:'user',at,status:'Completed'});
 assert.deepEqual(completion({instanceStatuses:{[due]:'Completed'},completionDates:{[due]:'2026-12-22'},completionTimes:{[due]:at}},due),{label:'22 Dec 2026, 00:05',late:true});
});
test('reopening clears active completion only for the selected occurrence',()=>{
 const changes=statusChanges(due,'In Progress','user',at,'b');
 assert.equal(changes['completionTimes/'+due],null);
 assert.equal(changes['completionDates/'+due],null);
 assert.ok(Object.keys(changes).every(k=>k.includes(due)&&!k.endsWith('/a')));
});
test('legacy dates stay date-only and same-day lateness respects due minute',()=>{
 const event={time:'12:00',instanceStatuses:{[due]:'Completed'},completionDates:{[due]:due}};
 assert.deepEqual(completion(event,due),{label:'21 Dec 2026',late:false});
 for(const [minute,late] of [['30',false],['31',true]]){
   assert.equal(completion({...event,completionTimes:{[due]:'2026-12-21T06:'+minute+':59Z'}},due).late,late);
 }
});
