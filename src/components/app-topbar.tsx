"use client";

import { usePathname } from "next/navigation";
import { SearchIcon } from "lucide-react";

import { isNavItemActive, navItems } from "@/lib/nav";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { useCommandMenu } from "@/components/command-palette";
import { ThemeToggle } from "@/components/theme-toggle";

export function AppTopbar({ userMenu }: { userMenu: React.ReactNode }) {
  const pathname = usePathname();
  const { setOpen } = useCommandMenu();
  const active = navItems.find((item) => isNavItemActive(item.href, pathname));

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur supports-backdrop-filter:bg-background/70">
      <SidebarTrigger />
      <Separator orientation="vertical" className="mr-1 h-4! self-center" />
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbPage>{active?.title ?? "Pulse"}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <div className="ml-auto flex items-center gap-1.5">
        <Button
          variant="outline"
          size="sm"
          className="text-muted-foreground gap-2"
          onClick={() => setOpen(true)}
        >
          <SearchIcon />
          {/* sr-only на mobile: кнопка-иконка сохраняет доступное имя (button-name),
              на sm+ метка становится видимой. */}
          <span className="sr-only sm:not-sr-only">Search…</span>
          <kbd className="bg-card text-muted-foreground pointer-events-none hidden h-4 items-center gap-0.5 rounded border px-1 font-sans text-[10px] font-medium select-none sm:inline-flex">
            <span className="text-xs">⌘</span>K
          </kbd>
        </Button>
        <ThemeToggle />
        {userMenu}
      </div>
    </header>
  );
}
