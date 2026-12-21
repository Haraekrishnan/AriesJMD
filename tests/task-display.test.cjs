const {test}=require('node:test');
const assert=require('node:assert/strict');
const m={exports:{}};
new Function('module','exports','require',require('esbuild').buildSync({
 entryPoints:['src/components/tasks/task-display.ts'],platform:'node',format:'cjs',write:false
}).outputFiles[0].text)(m,m.exports,require);
const {taskIsLate,taskUpdates,taskDate}=m.exports;
test('late flag respects due day, archive and workflow',()=>{
 const task={dueDate:'2026-08-20',status:'In Progress'};
 const now=new Date(2026,7,21);
 assert.equal(taskIsLate(task,new Date(2026,7,20,18)),false);
 assert.equal(taskIsLate(task,now),true);
 assert.equal(taskIsLate({...task,isArchived:true},now),false);
 for(const status of ['Done','Completed','Pending Approval']) assert.equal(taskIsLate({...task,status},now),false);
});
test('latest reply works for keyed and list records without reordering source',()=>{
 const a={date:'2026-08-20'},b={date:'2026-08-21'};
 const comments=[b,a];
 assert.deepEqual(taskUpdates({comments}),[a,b]);
 assert.deepEqual(comments,[b,a]);
 assert.deepEqual(taskUpdates({comments:{b,a}}),[a,b]);
 assert.deepEqual(taskUpdates({}),[]);
 assert.equal(taskDate('invalid'),'—');
});
