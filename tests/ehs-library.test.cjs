const test=require('node:test');
const assert=require('node:assert/strict');
const ts=require('typescript');
require.extensions['.ts']=(mod,file)=>mod._compile(ts.transpileModule(require('fs').readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,file);
const {libraryEntry,validateFindings,caseLabel}=require('../src/lib/safety-library.ts');
const {filterObservations,EMPTY_OBSERVATION_FILTERS:f}=require('../src/lib/ehs-observations.ts');
const {observationAttention}=require('../src/lib/capa-workflow.ts');
const {canReopen,decideCase}=require('../src/lib/case-decision.ts');
const parent={id:'parent',createdAt:'2026-12-04',status:'Open',description:'test',currentStage:'Investigation',stages:{Investigation:{assigneeId:'a',status:'Pending'}}};
const child={...parent,id:'child1',parentId:'parent',description:'roof',stages:{Investigation:{assigneeId:'b',status:'Pending'}}};
test('one parent row with distinct child and searchable parent ID',()=>{
 assert.equal(caseLabel(child),'CAPA-PARENT / CHILD1');
 assert.deepEqual(filterObservations([parent,child],f,'all'),[parent]);
 assert.equal(filterObservations([parent,child],{...f,search:'CAPA-PARENT'},'all').length,2);
 assert.deepEqual(filterObservations([parent,child],{...f,search:'roof'},'all'),[child]);
});
test('child is actionable for investigator and matches sidebar count',()=>{
 assert.equal(observationAttention([parent,child],'b').count,1);
 assert.deepEqual(filterObservations([parent,child],f,'mine','b'),[child]);
});
test('split requires two distinct findings',()=>{
 assert.throws(()=>validateFindings([child]));
 assert.throws(()=>validateFindings([child,child]));
 validateFindings([parent,child]);
});
test('document fields and safe links',()=>{
 assert.equal(libraryEntry(' Form ',' Checklists ','https://example.org/a.pdf').category,'Checklists');
 for(const link of ['javascript:alert(0)','https://a:b@example.org','file:///test','bad'])assert.throws(()=>libraryEntry('Form','PPE',link));
 assert.throws(()=>libraryEntry(' ','PPE','https://example.org'));
});
test('supervisory roles and closure reason',()=>{
 for(const role of ['Admin','Project Coordinator','Senior Safety Supervisor','Senior Safety In Charge'])assert.ok(canReopen(role));
 assert.equal(canReopen('Document Controller'),false);
 const close=reason=>decideCase(child,{id:'b',role:'Safety Supervisor'},'Investigation',false,reason,'event','2026-12-06');
 assert.throws(()=>close(' '));
 assert.equal(close('Duplicate').irrelevant.reason,'Duplicate');
 assert.equal(parent.status,'Open');
});
test('split writes fresh independent workflows and parent history in one update',async()=>{
 const source=require('fs').readFileSync('src/contexts/ehs-provider.tsx','utf8');
 const code=source.slice(source.indexOf('const splitObservation ='),source.indexOf('const assignStageOwner ='));
 const js=ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText;
 let writes=[],i=0;
 const env={useCallback:f=>f,user:{id:'a',role:'Admin',name:'Alice'},users:[{id:'b',name:'Bob'}],observations:[{...parent,projectId:'p',reporterId:'a',activities:{old:{}},revisions:{old:{}}}],toast:()=>{},notifyCapa:async()=>{},ref:()=>null,rtdb:{},push:()=>({key:'id'+(++i)}),update:async(_,data)=>writes.push(data),generateInitialStages:()=>({Initiation:{},Investigation:{status:'Pending'}}),sanitizeData:x=>x,validateHandoff:require('../src/lib/capa-handoff.ts').validateHandoff,canReopen,caseLabel,validateFindings};
 const split=new Function(...Object.keys(env),js+';return splitObservation')(...Object.values(env));
 const rows=['Rail','Floor'].map(description=>({description,category:'Unsafe Condition',severity:'Low',assigneeId:'b',targetDate:'2099-01-01'}));
 await assert.rejects(split('parent',[rows[0],{...rows[1],assigneeId:'missing'}]));
 assert.equal(writes.length,0);
 await split('parent',rows);
 assert.equal(writes.length,1);
 const children=Object.values(writes[0]).filter(o=>o.parentId==='parent');
 assert.equal(children.length,2);
 assert.notEqual(children[0].id,children[1].id);
 assert.equal(children[0].stages.Investigation.assigneeId,'b');
 assert.ok(!children[0].activities.old&&!children[0].revisions);
 assert.ok(Object.keys(writes[0]).some(k=>k.startsWith('parent/activities/')));
});
test('library delete is limited to admin or link creator',()=>{
 const {canDeleteLibraryEntry:can}=require('../src/lib/safety-library.ts');
 assert.equal(can(null,'a'),false);
 assert.equal(can({id:'b',role:'Admin'},'a'),true);
 assert.equal(can({id:'a',role:'Senior Safety Supervisor'},'a'),true);
 assert.equal(can({id:'b',role:'Project Coordinator'},'a'),false);
});
test('reject deletion when the selected link has changed or disappeared',()=>{
 const {matchesLibraryEntry:matches}=require('../src/lib/safety-library.ts');
 const entry={by:'a',name:'Sample',url:'https://example.org/form',category:'Form',createdAt:new Date().toISOString()};
 assert.ok(matches(entry,entry));
 assert.ok(!matches(null,entry));
 for(const field of Object.keys(entry))assert.ok(!matches({...entry,[field]:'changed'},entry));
});
