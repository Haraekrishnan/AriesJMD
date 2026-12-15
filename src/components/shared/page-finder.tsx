'use client';
import {useEffect,useState,type ElementType} from 'react';
import {useRouter} from 'next/navigation';
import {ArrowUpRight} from 'lucide-react';
import {Command,CommandInput,CommandEmpty,CommandList,CommandItem,CommandGroup} from '@/components/ui/command';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';

const groups:Record<string,string>={
  '/dashboard':'Workspace','/ehs':'Workspace','/my-requests':'Workspace','/management-requests':'Workspace','/tasks':'Workspace',
  '/job-schedule':'Operations','/job-record':'Operations','/job-progress':'Operations','/project-management':'Operations',
  '/purchases':'Resources','/store-inventory':'Resources','/equipment-status':'Resources','/vehicle-status':'Resources',
  '/planner':'People & planning','/manpower':'People & planning','/accommodation':'People & planning',
  '/observation-reports':'Reports & tools','/downloads':'Reports & tools','/vendor-management':'Reports & tools',
  '/performance':'Reports & tools','/achievements':'Reports & tools','/account':'Preferences','/help':'Preferences'
};
export const area=(href:string)=>groups['/'+href.split('/')[1]]||'Workspace';
type Entry={label:string;href:string;icon:ElementType;notificationCount?:number};
export function PageFinder({items}:{items:Entry[]}){
  const [open,setOpen]=useState(false);
  const router=useRouter();
  useEffect(()=>{
    const show=()=>setOpen(true);
    const key=(e:KeyboardEvent)=>{
      if(e.defaultPrevented||e.repeat||!(e.metaKey||e.ctrlKey)||e.key.toLowerCase()!=='k'||e.altKey||e.shiftKey)return;
      if(document.querySelector('[role="dialog"][data-state="open"],[role="alertdialog"][data-state="open"]')||
        (e.target instanceof HTMLElement&&e.target.closest('input,textarea,select,[contenteditable="true"]')))return;
      e.preventDefault();show();
    };
    window.addEventListener('aries:find-page',show);
    window.addEventListener('keydown',key);
    return ()=>{window.removeEventListener('aries:find-page',show);window.removeEventListener('keydown',key)};
  },[]);
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogContent className="portal-finder">
      <DialogTitle className="sr-only">Find a page</DialogTitle>
      <DialogDescription className="sr-only">Search available pages and press Enter to open one.</DialogDescription>
      <Command label="Find a page">
        <CommandInput placeholder="Find a page…" />
        <CommandList>
          <CommandEmpty>No pages match your search.</CommandEmpty>
          {Array.from(new Set(items.map(i=>area(i.href)))).map(group=>
            <CommandGroup heading={group} key={group}>
              {items.filter(i=>area(i.href)===group).map(item=>
                <CommandItem key={item.href} value={item.label+' '+item.href+' '+group}
                  onSelect={()=>{setOpen(false);router.push(item.href)}}>
                  <item.icon size={17}/><span>{item.label}</span>
                  {!!item.notificationCount&&<b>{item.notificationCount}</b>}<ArrowUpRight size={15}/>
                </CommandItem>)}
            </CommandGroup>)}
        </CommandList>
      </Command>
    </DialogContent>
  </Dialog>
}
