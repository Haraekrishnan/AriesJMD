const {test}=require('node:test'),assert=require('node:assert/strict');
const React=require('react'),{act,create}=require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT=true;
const task={id:'task1',creatorId:'owner',assigneeIds:['staff'],title:'Review',description:'Check sheet',priority:'High',status:'To Do',dueDate:'2026-12-24'};
const user={name:'Test',id:'admin',role:'Admin'};
const writes=[];
const ui=new Proxy({},{get:(_,k)=>String(k).toLowerCase()});
const mocks={'lucide-react':ui,
 '@/contexts/auth-provider':{useAuth:()=>({user,users:[user]})},
 '@/contexts/task-provider':{useTask:()=>({tasks:[task],markTaskAsViewed(){},updateTask:async data=>writes.push(data)})},
 '@/hooks/use-toast':{useToast:()=>({toast(){}})},
 '@/lib/utils':{cn:()=>''}
};
function load(file){
 const m={exports:{}};
 const code=require('esbuild').buildSync({entryPoints:['src/components/tasks/'+file],write:false,format:'cjs',platform:'node'}).outputFiles[0].text;
 new Function('module','exports','require',code)(m,m.exports,id=>mocks[id]||(id.includes('/ui/')?ui:require(id)));
 return m.exports;
}
mocks['./task-display']=load('task-display.ts');
const Dialog=load('edit-task-dialog.tsx').default;
test('view first, cancel, save changed fields only, reopen and enforce roles',async()=>{
 let root;
 const render=open=>React.createElement(Dialog,{task,isOpen:open,setIsOpen(){}});
 await act(async()=>{root=create(render(true))});
 const button=text=>root.root.findAllByType('button').find(b=>b.children.includes(text));
 const click=text=>act(async()=>button(text).props.onClick());
 const inputs=()=>root.root.findAllByType('input');
 assert.equal(inputs().length,0);
 assert.ok(!button('Save changes'));
 await click('Edit task');
 assert.ok(inputs().length);
 await click('Cancel');
 assert.equal(inputs().length,0);
 assert.equal(writes.length,0);
 await click('Edit task');
 await act(async()=>inputs()[0].props.onChange({target:{name:'title',value:'Updated'}}));
 await act(async()=>root.root.findByType('form').props.onSubmit({preventDefault(){}}));
 assert.deepEqual(writes,[{id:'task1',title:'Updated'}]);
 assert.equal(inputs().length,0);
 await click('Edit task');
 await act(async()=>root.update(render(false)));
 await act(async()=>root.update(render(true)));
 assert.equal(inputs().length,0);
 user.role='Staff';user.id='staff';
 await act(async()=>root.update(render(true)));
 assert.ok(!button('Edit task'));
 user.id='owner';
 await act(async()=>root.update(render(true)));
 assert.ok(button('Edit task'));
 await act(async()=>root.unmount());
});
