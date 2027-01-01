
'use client';

import { usePathname } from 'next/navigation';
import { AuthProvider } from './auth-provider';
import { AppProvider } from './app-provider';

export function ClientProvider({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  if (path === '/vendor' || path?.startsWith('/vendor/')) return <>{children}</>;
  if (path === '/' || path === '/login' || path === '/status') return <AuthProvider>{children}</AuthProvider>;
  return (
    <AppProvider>
        {children}
    </AppProvider>
  );
}