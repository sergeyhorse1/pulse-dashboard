import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { AppTopbar } from "@/components/layout/app-topbar";
import { CommandMenu } from "@/components/layout/command-palette";
import { UserMenu } from "@/features/auth/user-menu";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ToasterMount } from "@/components/ui/toaster-mount";

// middleware гейтит (app)/*, но server actions и handlers идут мимо него, поэтому auth() зовёт каждый защищённый слой сам.
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }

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
