import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { users } from "@/db/schema";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { ACCENT_COOKIE, parseAccent } from "@/lib/settings/appearance";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ProfileForm } from "@/components/settings/profile-form";
import { AppearanceForm } from "@/components/settings/appearance-form";

export default async function SettingsPage() {
  // middleware не покрывает server-страницы гарантированно на action-слое —
  // страница сама зовёт auth() и скоупит выборку по своему userId.
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    redirect("/login");
  }

  const rows = await db
    .select({ name: users.name, email: users.email })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  const user = rows[0];

  const accent = parseAccent((await cookies()).get(ACCENT_COOKIE)?.value);

  return (
    <div className="mx-auto max-w-2xl p-6">
      <h1 className="font-heading text-2xl font-semibold tracking-tight">
        Settings
      </h1>
      <p className="text-muted-foreground mt-2 mb-6 text-sm">
        Manage your profile and how Pulse looks.
      </p>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Profile</CardTitle>
            <CardDescription>
              Your display name across Pulse.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ProfileForm
              defaultName={user?.name ?? ""}
              email={user?.email ?? ""}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Appearance</CardTitle>
            <CardDescription>
              Choose a theme and accent color.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <AppearanceForm activeAccent={accent} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
