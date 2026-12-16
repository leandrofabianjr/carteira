"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  LayoutDashboard,
  LogOut,
  Plug,
  Upload,
  Wallet,
} from "lucide-react";
import { authClient } from "@/lib/auth/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

const navItems = [
  {
    href: "/",
    label: "Visão geral",
    icon: LayoutDashboard,
  },
  {
    href: "/transacoes",
    label: "Transações",
    icon: ArrowLeftRight,
  },
  {
    href: "/importar",
    label: "Importar",
    icon: Upload,
  },
  {
    href: "/conexoes",
    label: "Conexões",
    icon: Plug,
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const session = authClient.useSession();

  if (pathname.startsWith("/auth/")) {
    return <>{children}</>;
  }

  async function handleSignOut() {
    await authClient.signOut();
    router.push("/auth/sign-in");
    router.refresh();
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-background text-foreground">
      <aside className="flex w-full md:w-60 shrink-0 flex-col border-b md:border-b-0 md:border-r border-border bg-sidebar text-sidebar-foreground">
        <div className="flex h-14 items-center gap-2.5 px-4">
          <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Wallet className="size-4" />
          </div>
          <span className="font-semibold tracking-tight">Carteira</span>
        </div>

        <Separator className="hidden md:block" />

        <nav className="flex md:flex-1 md:flex-col gap-1 p-2 overflow-x-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors",
                  isActive
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
                )}
              >
                <Icon className="size-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden md:flex flex-col gap-2 border-t border-border p-3">
          {session.data?.user && (
            <div className="px-1">
              <p className="truncate text-xs font-medium">
                {session.data.user.name || session.data.user.email}
              </p>
              {session.data.user.name && (
                <p className="truncate text-[11px] text-muted-foreground">
                  {session.data.user.email}
                </p>
              )}
            </div>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start"
            onClick={handleSignOut}
          >
            <LogOut className="size-4" />
            Sair
          </Button>
        </div>
      </aside>

      <main className="flex-1 min-w-0">
        <div className="mx-auto max-w-5xl px-4 py-6 md:px-8 md:py-8">
          {children}
        </div>
      </main>
    </div>
  );
}
