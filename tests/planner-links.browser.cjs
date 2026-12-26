const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core');
const assert=require('node:assert/strict'),fs=require('fs'),esbuild=require('esbuild');
(async()=>{
const bundle=await esbuild.build({define:{'process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID':'"offline-test"'},bundle:true,write:false,outdir:'out',jsx:'automatic',
stdin:{resolveDir:process.cwd(),loader:'jsx',contents:`
import React from 'react';
import {createRoot} from 'react-dom/client';
import Panel from './src/components/planner/planner-dashboard';
createRoot(document.getElementById('root')).render(<Panel scope="mine" members={[]} chooseUser={()=>{}} selectedUserId="boss" visibleUserIds={["boss"]} currentMonth={new Date("2020-01-01")} setCurrentMonth={()=>{}} setSelectedDate={()=>{}}/>);`},
plugins:[{name:'fake',setup(build){
build.onResolve({filter:/^(next\/navigation|firebase\/database|@\/lib\/rtdb|@\/contexts\/(auth|planner)-provider|@\/hooks\/use-toast)$/},()=>({path:'fake',namespace:'fake'}));
build.onLoad({filter:/.*/,namespace:'fake'},()=>({resolveDir:process.cwd(),contents:`
import React from 'react';
const date='2025-11-30', users=['Team lead','Employee','Dev'].map((name,i)=>({id:i?'u'+i:'boss',name}));
const plannerEvents=['Inspection report','Crew list','Check permits','Close invoices','My personal task','Another manager'].map((title,i)=>({
 title:i===0?'Job Record Completion':title,id:'t'+i,creatorId:i===5?'other':'boss',userId:i===4?'boss':i===1?'u2':'u1',frequency:'once',date,
 instanceStatuses:{[date]:i===3?'Completed':'Not Started'}}));
let comments={a:{id:'a',eventId:'t0',userId:'boss',date:'2026-12-15T10:24:00Z',text:'update the status'}};
window.extra=()=>{comments={...comments,b:{...comments.a,id:'b',date:date+'T13:00:00Z',text:'Second reply'}};window.refresh(x=>x+1)};
export const usePlanner=()=>{const [v,set]=React.useState(0);window.refresh=set;return {plannerEvents,dailyPlannerComments:[{day:date,id:date+'_u1',comments}],getExpandedPlannerEvents:()=>[]}};
export const useSearchParams=()=>new URLSearchParams('task=t0&date=2025-11-30');users[1].supervisorId='boss';export const useAuth=()=>({users,user:users[0],getVisibleUsers:()=>users}),useToast=()=>({toast:()=>{}});
let i=0;export const auth={},ref=()=>null,rtdb={},push=()=>({key:'new'+(++i)}),update=async(_,changes)=>{if(window.fail)throw Error();window.saved=changes};
`}));
}}]});
const styles=(await require('postcss')([require('tailwindcss')({config:'./tailwind.config.ts'})]).process(fs.readFileSync('src/app/globals.css','utf8'),{from:'src/app/globals.css'})).css+fs.readFileSync('src/app/workspace.css','utf8');
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
const p=await browser.newPage({viewport:{width:1536,height:960}});
p.on('pageerror',e=>console.log(e.message));p.setDefaultTimeout(4000);
await p.setContent('<style>'+styles+bundle.outputFiles.find(x=>x.path.endsWith('.css')).text+'</style><body data-portal-theme="main"><div id="root" class="portal-content p-4"></div>');
await p.addScriptTag({content:bundle.outputFiles.find(x=>x.path.endsWith('.js')).text});
const click=name=>p.getByRole('button',{name}).first().click();


await p.getByRole('heading',{name:'Job Record Completion'}).waitFor();
await p.getByRole('button',{name:'Delete task'}).click();
await p.getByText('Permanently delete entire task?').waitFor();
await click('Cancel');
await click('Filters');
await p.getByLabel('Task ID',{exact:true}).fill('t1');
await click('View task');
await p.getByText('Task unavailable or outside your access.').waitFor();
await p.getByLabel('Task ID',{exact:true}).fill('t0');
await click('View task');
await p.getByRole('button',{name:'Edit Master'}).click();
assert.equal(await p.getByPlaceholder('Event title').inputValue(),'Job Record Completion');
console.log('Dashboard link, delete confirmation, denied cross-team ID and creator edit passed');
}finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,500));process.exitCode=1});