const {test}=require('node:test'),assert=require('node:assert/strict');
function load(name){
 const m={exports:{}};
 new Function('module','exports','require',require('esbuild').buildSync({entryPoints:['src/components/planner/'+name+'.ts'],write:false,platform:'node',format:'cjs'}).outputFiles[0].text)(m,m.exports,require);
 return m.exports;
}
const {findVisibleTask,taskLink}=load('planner-visibility');
const {activeNotifications,plannerNotificationTotal}=load('planner-notifications');
const {overdueInstances}=load('expand-events');
const manager={id:'boss',role:'Project Coordinator'},team=[manager,{id:'mid',supervisorId:'boss'},{id:'staff',supervisorId:'mid'},{id:'other'}];
const event={id:'-PL1',userId:'staff',creatorId:'mid',date:'2025-11-30',frequency:'once'};
test('IDs and dashboard links respect nested reporting lines',()=>{
 const outside={...event,id:'secret',userId:'other'};
 const lookup=(id,user)=>findVisibleTask(id,[event,outside],user,team);
 assert.equal(lookup('-PL1',manager),event);
 assert.equal(lookup('secret',manager),undefined);
 assert.equal(lookup('secret',{...manager,role:'Admin'}),outside);
 assert.equal(lookup('-PL1',team[3]),undefined);
 assert.equal(lookup('-PL1',team[2]),event);
 assert.equal(taskLink(event.id,event.date),'/planner?task=-PL1&date=2025-11-30');
});
test('8 completed threads and one removed thread yield zero notifications',()=>{
 const days=Array.from({length:9},(_,i)=>({day:'2026-01-0'+(i+1),plannerUserId:'staff',comments:{a:{userId:'mid',eventId:event.id,text:'Update'}}}));
 const e={...event,date:days[0].day,frequency:'daily',instanceStatuses:Object.fromEntries(days.slice(0,8).map(d=>[d.day,'Completed'])),removedOccurrences:{[days[8].day]:true}};
 assert.equal(plannerNotificationTotal('staff',[e],days),0);
 delete e.instanceStatuses[days[2].day];
 assert.equal(activeNotifications('staff',[e],days).size,1);
});
test('older and recent overdue dates coexist, ignoring closed and stopped occurrences',()=>{
 const daily={...event,id:'daily',date:'2026-12-15',frequency:'daily',stoppedFrom:{date:'2026-12-18'},instanceStatuses:{'2026-12-15':'Completed'},removedOccurrences:{'2026-12-16':true}};
 assert.deepEqual(overdueInstances([event,daily],'2026-12-19').map(r=>r.event.id),['-PL1','daily']);
});
