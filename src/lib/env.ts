import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  AUTH_SECRET: z.string().min(1),
  RESEND_API_KEY: z.string().min(1),
  EMAIL_FROM: z.string().min(1),
  NANGO_SECRET_KEY: z.string().min(1),
  NEXT_PUBLIC_NANGO_CONNECT_URL: z.string().url(),
  INNGEST_EVENT_KEY: z.string().min(1),
  INNGEST_SIGNING_KEY: z.string().min(1),
  NPM_PACKAGE: z.string().min(1).optional().default("@sergeyhorse/forge"),
  ENABLE_DEMO_LOGIN: z
    .string()
    .optional()
    .default("false")
    .transform((v) => v === "true"),
  ALLOW_PUBLIC_DEMO: z
    .string()
    .optional()
    .default("false")
    .transform((v) => v === "true"),
});

function createEnv() {
  const parsed = envSchema.safeParse(process.env);

  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `  ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");

    throw new Error(`❌ Invalid environment variables:\n${formatted}`);
  }

  return parsed.data;
}

export const env = createEnv();
