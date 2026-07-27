import { z } from "zod";

export const NAME_MAX = 60;

export const profileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name can’t be empty.")
    .max(NAME_MAX, `Name must be ${NAME_MAX} characters or fewer.`),
});

export type ProfileInput = z.infer<typeof profileSchema>;
