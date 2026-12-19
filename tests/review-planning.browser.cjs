const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core');
const assert=require('node:assert/strict'),fs=require('fs'),esbuild=require('esbuild');
(async()=>{
const bundle=await esbuild.build({define:{'process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID':'"offline-test"'},bundle:true,write:false,outdir:'out',jsx:'automatic',
stdin:{resolveDir:process.cwd(),loader:'jsx',contents:`
import React from 'react';
import {createRoot} from 'react-dom/client';
import Panel from './src/components/planner/SupervisorTasks';
createRoot(document.getElementById('root')).render(<Panel uid="boss"/>);`},
plugins:[{name:'fake',setup(build){
build.onResolve({filter:/^(firebase\/database|@\/lib\/rtdb|@\/contexts\/(auth|planner)-provider|@\/hooks\/use-toast)$/},()=>({path:'fake',namespace:'fake'}));
build.onLoad({filter:/.*/,namespace:'fake'},()=>({resolveDir:process.cwd(),contents:`
import React from 'react';
const date='2026-01-01', users=['Manager','Leena','Dev'].map((name,i)=>({id:i?'u'+i:'boss',name}));
const plannerEvents=['Inspection report','Crew list','Check permits','Close invoices','My personal task','Another manager'].map((title,i)=>({
 title,id:'t'+i,creatorId:i===5?'other':'boss',userId:i===4?'boss':i===1?'u2':'u1',frequency:'once',date,
 instanceStatuses:{[date]:i===3?'Completed':'In Progress'}}));
let comments={a:{id:'a',eventId:'t0',userId:'u1',date:date+'T12:00:00Z',text:'Photos uploaded'}};
window.extra=()=>{comments={...comments,b:{...comments.a,id:'b',date:date+'T13:00:00Z',text:'Second reply'}};window.refresh(x=>x+1)};
export const usePlanner=()=>{const [v,set]=React.useState(0);window.refresh=set;return {plannerEvents,dailyPlannerComments:[{day:date,id:date+'_u1',comments}],getExpandedPlannerEvents:()=>[]}};
export const useAuth=()=>({users,user:{id:'boss',role:'Admin'}}),useToast=()=>({toast:()=>{}});
let i=0;export const auth={},ref=()=>null,rtdb={},push=()=>({key:'new'+(++i)}),update=async(_,changes)=>{if(window.fail)throw Error();window.saved=changes;if(Object.hasOwn(changes,"users/boss/hiddenPlanningTasks/t1")){users[0].hiddenPlanningTasks={t1:changes["users/boss/hiddenPlanningTasks/t1"]};window.refresh(x=>x+1)}};
`}));
}}]});
const styles=(await require('postcss')([require('tailwindcss')({config:'./tailwind.config.ts'})]).process(fs.readFileSync('src/app/globals.css','utf8'),{from:'src/app/globals.css'})).css+fs.readFileSync('src/app/workspace.css','utf8');
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
const p=await browser.newPage({viewport:{width:1536,height:960}});
p.on('pageerror',e=>console.log(e.message));p.setDefaultTimeout(4000);
await p.setContent('<style>'+styles+bundle.outputFiles.find(x=>x.path.endsWith('.css')).text+'</style><body data-portal-theme="main"><div id="root" class="portal-content"></div>');
await p.addScriptTag({content:bundle.outputFiles.find(x=>x.path.endsWith('.js')).text});
const click=name=>p.getByRole('button',{name}).first().click();
await click('Review planning');
assert.equal(await p.getByRole('checkbox').count(),3);
await click('Delegated by others');
await p.getByText('Another manager',{exact:true}).waitFor();
assert.equal(await p.getByRole('checkbox').count(),1);
await click('View details');
assert.equal(await p.getByRole('button',{name:'Request an update'}).count(),0);
await p.keyboard.press('Escape');
await click('Tasks I delegated');
await click('Review reply');
await click('Mark reply reviewed');
assert.deepEqual(await p.evaluate(()=>Object.keys(window.saved)),['dailyPlannerComments/2026-01-01_u1/comments/a/viewedBy/boss']);
await click('Select all eligible');await click('Follow up (3)');
await p.evaluate(()=>window.extra());
await p.getByRole('alert').waitFor();
assert.ok(await p.getByRole('button',{name:/Send follow-up/}).isDisabled());
await p.keyboard.press('Escape');await click('Follow up (3)');
await p.locator('textarea').fill('Send your update');
await p.evaluate(()=>window.fail=true);await click('Send follow-up');
await p.getByRole('alert').waitFor();
assert.equal(await p.locator('textarea').inputValue(),'Send your update');
await p.evaluate(()=>window.fail=false);await click('Send follow-up');
const paths=await p.evaluate(()=>Object.keys(window.saved));
assert.equal(paths.filter(x=>x.includes('/comments/')).length,3);
assert.ok(paths.includes('plannerEvents/t1/viewedBy/u2'));
await p.setViewportSize({width:390,height:844});
await p.getByRole('searchbox').fill('Crew');
assert.equal(await p.getByRole('checkbox').count(),1);
await click('Follow up');
await p.getByText('Activity & replies').waitFor();
assert.ok(await p.evaluate(()=>Array.from(document.querySelectorAll('[role=dialog]')).every(x=>x.scrollWidth<=x.clientWidth+2)));
p.once('dialog',d=>d.accept());
await click('Hide from my review');
await p.waitForFunction(()=>window.saved['users/boss/hiddenPlanningTasks/t1']===true);
await click('Hidden');
await click('View details');
await click('Restore task');
await p.waitForFunction(()=>window.saved['users/boss/hiddenPlanningTasks/t1']===null);
await click('Tasks I delegated');
console.log('Supervisor dashboard desktop and mobile checks passed');
}finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,600));process.exitCode=1});
