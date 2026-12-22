'use client';
import {SeasonalGreeting} from '@/components/decorations/DecorationProvider';
import { area } from './page-finder';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/contexts/auth-provider';
import { useInventory } from '@/contexts/inventory-provider';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Menu, ShieldAlert, History, Ship, Hammer, Radio,
} from 'lucide-react';
import AnnouncementApprovalDialog from '../announcements/AnnouncementApprovalDialog';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import NewAnnouncementDialog from '../announcements/NewAnnouncementDialog';
import { Badge } from '../ui/badge';
import NewBroadcastDialog from '../announcements/NewBroadcastDialog';

import { AppSidebar } from './app-sidebar';

export default function Header() {
  const { user, appName, appLogo, can } = useAuth();
  const { damageReports } = useInventory();
  const pathname = usePathname();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isBroadcastOpen, setIsBroadcastOpen] = useState(false);

  const pendingDamageReportCount = useMemo(() => {
    if (!can.manage_inventory) return 0;
    return (damageReports || []).filter(r => r.status === 'Pending').length;
  }, [damageReports, can.manage_inventory]);

  const getPageTitle = () => {
    if (pathname.startsWith('/planner')) return 'Planner';
    if (pathname.startsWith('/tp-certification')) return 'TP Certification Lists';
    if (pathname.startsWith('/damage-reports')) return 'Damage Reports';
    if (pathname.startsWith('/incident-reporting')) return 'Incident Reporting';
    if (pathname.startsWith('/job-progress')) return 'JMS Tracker';
    if (pathname.startsWith('/observation-reports')) return 'Observation Reports';
    if (pathname.startsWith('/delivery-notes')) return 'Delivery Notes';
    if (pathname.startsWith('/purchases')) return 'Purchases';
    if (pathname.startsWith('/request-list')) return 'Request List';
    if (pathname.startsWith('/project-management')) return 'Project Management';
    if (pathname.startsWith('/service-codes')) return 'Service Codes';
    const name = pathname.split('/').pop()?.replace(/-/g, ' ');
    if (!name || name === 'app') return 'Dashboard';
    if (name === 'downloads') return 'Forms & Documents';
    if (name === 'management-requests') return 'Management Requests';
    return name.charAt(0).toUpperCase() + name.slice(1);
  };

  const canBroadcast = useMemo(() => {
    if (!can) return false;
    return can.create_broadcast;
  }, [can]);

  return (
    <>
    <header className="portal-topbar sticky top-0 z-30 flex h-16 items-center justify-between border-b bg-card px-4 md:px-8">
      <div className="flex items-center gap-4">
        <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" size="icon" aria-label="Open navigation" className="md:hidden">
              <Menu className="h-5 w-5" />
              <span className="sr-only">Toggle Menu</span>
            </Button>
          </SheetTrigger>
          <SheetContent side="left" onOpenAutoFocus={event => {
            const home = document.getElementById('mobile-home');
            if (home) { event.preventDefault(); home.focus(); }
          }} className="portal-navigation flex flex-col p-0 w-64 border-r">
             <SheetHeader className="p-4 pr-9 border-b">
                <SheetTitle>
                    <Link id="mobile-home" href="/dashboard" className="flex items-center gap-3" onClick={() => setIsMobileMenuOpen(false)}>
                        <div className="flex items-center justify-center h-8 w-8">
                            {appLogo ? (
                                <img src={appLogo} alt={appName} className="h-full w-full object-contain" />
                            ) : (
                                <Ship className="h-8 w-8 text-primary" />
                            )}
                        </div>
                        <h1 className="text-base text-white font-bold">{appName}</h1>
                    </Link>
                </SheetTitle>
             </SheetHeader>
             <AppSidebar onLinkClick={() => setIsMobileMenuOpen(false)} />
          </SheetContent>
        </Sheet>
        <div className="portal-location"><small>{area(pathname)}</small><h1>{getPageTitle()}</h1></div>
      </div>
      <div className="hidden md:flex empty:!hidden flex-1 min-w-0 h-full"><SeasonalGreeting /></div>
      <div className="flex items-center gap-2">
        <button className="portal-search" aria-label="Find a page" onClick={()=>window.dispatchEvent(new Event('aries:find-page'))}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
          <span>Find a page</span><kbd>Ctrl K</kbd>
        </button>
        <AnnouncementApprovalDialog />
        {canBroadcast && (
            <TooltipProvider>
                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label="New broadcast" onClick={() => setIsBroadcastOpen(true)}>
                            <Radio />
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent><p>New Broadcast</p></TooltipContent>
                </Tooltip>
            </TooltipProvider>
        )}
        <NewAnnouncementDialog />
        <TooltipProvider>
            {can.manage_inventory && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" asChild>
                    <Link href="/damage-reports" aria-label="Damage reports" className="relative">
                      <Hammer />
                      {pendingDamageReportCount > 0 && (
                        <Badge variant="destructive" className="absolute -top-1 -right-1 h-4 w-4 justify-center p-0 text-xs">
                          {pendingDamageReportCount}
                        </Badge>
                      )}
                    </Link>
                  </Button>
                </TooltipTrigger>
                <TooltipContent><p>Damage Reports</p></TooltipContent>
              </Tooltip>
            )}
            <Tooltip>
                <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" asChild>
                      <Link href="/incident-reporting" aria-label="Incident reporting"><ShieldAlert /></Link>
                    </Button>
                </TooltipTrigger>
                <TooltipContent><p>Incident Reporting</p></TooltipContent>
            </Tooltip>
             {user?.role === 'Admin' && (
                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button variant="ghost" size="icon" asChild>
                        <Link href="/activity-tracker" aria-label="Activity tracker"><History /></Link>
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent><p>Activity Tracker</p></TooltipContent>
                </Tooltip>
             )}
        </TooltipProvider>

        <Avatar>
            <AvatarImage src={user?.avatar} alt={user?.name} data-ai-hint="user avatar" />
            <AvatarFallback>{user?.name?.charAt(0)}</AvatarFallback>
        </Avatar>
      </div>
    </header>
    {canBroadcast && <NewBroadcastDialog isOpen={isBroadcastOpen} setIsOpen={setIsBroadcastOpen} />}
    </>
  );
}