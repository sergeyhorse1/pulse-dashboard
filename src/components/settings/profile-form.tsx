"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateProfile } from "@/lib/actions/settings";
import { profileSchema, type ProfileInput } from "@/lib/settings/profile";

type Props = {
  defaultName: string;
  email: string;
};

export function ProfileForm({ defaultName, email }: Props) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();

  const form = useForm<ProfileInput>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: defaultName },
  });

  const onSubmit = form.handleSubmit((values) => {
    startTransition(async () => {
      const res = await updateProfile(values);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      // Сброс dirty к сохранённому значению — форма перестаёт считаться изменённой.
      form.reset(values);
      toast.success("Profile saved");
      router.refresh();
    });
  });

  const nameError = form.formState.errors.name?.message;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="profile-name">Name</Label>
        <Input
          id="profile-name"
          autoComplete="name"
          aria-invalid={nameError ? true : undefined}
          aria-describedby={nameError ? "profile-name-error" : undefined}
          {...form.register("name")}
        />
        {nameError ? (
          <p
            id="profile-name-error"
            role="alert"
            className="text-destructive-emphasis text-sm"
          >
            {nameError}
          </p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="profile-email">Email</Label>
        <Input id="profile-email" type="email" value={email} readOnly disabled />
        <p className="text-muted-foreground text-xs">
          Email is tied to your sign-in link and can’t be changed here.
        </p>
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
