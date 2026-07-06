import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { AppSidebar } from "@/components/app-sidebar";
import { AppTopbar } from "@/components/app-topbar";
import { CommandMenu } from "@/components/command-palette";
import { UserMenu } from "@/components/user-menu";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ToasterMount } from "@/components/ui/toaster-mount";

// Defense-in-depth: middleware гейтит (app)/*, но server actions/handlers оно НЕ покрывает.
// Каждый защищённый слой сам зовёт auth() — эталонный порядок, переиспользуется дальше.
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }

  // Стартовое состояние sidebar из cookie — без FOUC свёрнутого/развёрнутого на SSR.
  const cookieStore = await cookies();
  const defaultOpen = cookieStore.get("sidebar_state")?.value !== "false";
  const { name, email, image } = session.user;

  return (
    <TooltipProvider>
      <CommandMenu>
        <SidebarProvider defaultOpen={defaultOpen}>
          <AppSidebar />
          <SidebarInset>
            <AppTopbar
              userMenu={
                <UserMenu
                  name={name ?? null}
                  email={email ?? null}
                  image={image ?? null}
                />
              }
            />
            <div className="flex-1">{children}</div>
          </SidebarInset>
        </SidebarProvider>
        <ToasterMount />
      </CommandMenu>
    </TooltipProvider>
  );
}
