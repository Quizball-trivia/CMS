'use client';

import { Suspense, useEffect } from 'react';
import { notFound, usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/providers';
import { Sidebar, Header, EnvironmentBanner } from '@/components/layout';
import { guardRedirect, LOCAL_EDITOR_ROLE } from '@/lib/freecroco/access';
import { Loader2 } from 'lucide-react';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // A Table Derby build still compiles this route group but must never render it. The literal
  // comparison is folded at build time, so a Quizball build compiles to exactly what it was.
  if (process.env.NEXT_PUBLIC_CMS_WORKSPACE === 'table-derby') notFound();
  const { user, isAuthenticated, isLoading, refreshEditor } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  // Partner staff may only see the Freecroco section; the server enforces it too.
  const redirectTo = isAuthenticated ? guardRedirect(user?.role, pathname, user?.editor) : null;

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    } else if (redirectTo) {
      router.replace(redirectTo);
    }
  }, [isAuthenticated, isLoading, redirectTo, router]);

  // An editor's pages can be given and taken while they work: asked again with every page they open.
  const isEditor = user?.role === LOCAL_EDITOR_ROLE;
  useEffect(() => {
    if (isEditor) void refreshEditor?.();
  }, [isEditor, pathname, refreshEditor]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50/50">
        <Loader2 className="h-10 w-10 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground animate-pulse font-medium">Loading your dashboard...</p>
      </div>
    );
  }

  // Render nothing while redirecting so a forbidden page never mounts or fires its queries.
  if (!isAuthenticated || redirectTo) {
    return null;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f5f7] selection:bg-brand/25">
      <EnvironmentBanner />

      <div className="flex flex-1 min-h-0">
        <Sidebar />
        <div className="flex-1 flex flex-col min-w-0 transition-all duration-300 ease-in-out">
          <Header />
          {/* A page with parts that stay on screen (`data-stays`) scrolls with the window: inside a scroll box of its own nothing sticks. */}
          <main className="flex-1 overflow-y-auto has-[[data-stays]]:overflow-visible p-4 md:p-6 lg:p-8">
            <div className="max-w-[1800px] mx-auto space-y-6">
              {children}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
