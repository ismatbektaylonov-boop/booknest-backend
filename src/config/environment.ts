import { z } from 'zod';
import { mediaBaseUrl } from '../media/media-path.js';

const jwtSecret = z
  .string()
  .refine(
    (value) =>
      value === '' ||
      (/^[!-~]+$/.test(value) &&
        value.length >= 43 &&
        new Set(value).size >= 16),
  );

const environmentSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(7005),
    MEDIA_STORAGE_ROOT: z
      .string()
      .trim()
      .min(1)
      .refine((value) => !value.includes('\0'))
      .default('./uploads'),
    MEDIA_PUBLIC_BASE_URL: z.string().trim().optional(),
    CORS_ORIGIN: z.url().default('http://localhost:7006'),
    MAX_STAY_NIGHTS: z.coerce.number().int().min(1).max(365).default(30),
    BOOKING_HOLD_MINUTES: z.coerce.number().int().min(1).max(60).default(15),
    MONGODB_URI: z
      .union([z.literal(''), z.string().regex(/^mongodb(?:\+srv)?:\/\//)])
      .default(''),
    JWT_ACCESS_SECRET: jwtSecret.default(''),
    JWT_REFRESH_SECRET: jwtSecret.default(''),
    JWT_ACCESS_EXPIRES_IN: z.literal('15m').default('15m'),
    JWT_REFRESH_EXPIRES_IN: z.literal('7d').default('7d'),
    ADMIN_EMAIL: z.string().default(''),
    ADMIN_PASSWORD: z.string().default(''),
    ADMIN_NICK: z.string().default(''),
  })
  .superRefine((env, context) => {
    if (
      (!env.MEDIA_PUBLIC_BASE_URL && env.NODE_ENV === 'production') ||
      (env.MEDIA_PUBLIC_BASE_URL !== undefined &&
        !mediaBaseUrl(env.MEDIA_PUBLIC_BASE_URL, env.NODE_ENV))
    ) {
      context.addIssue({
        code: 'custom',
        path: ['MEDIA_PUBLIC_BASE_URL'],
        message:
          'Expected an HTTPS origin or a trusted development loopback origin',
      });
    }
    const { JWT_ACCESS_SECRET: access, JWT_REFRESH_SECRET: refresh } = env;
    if (!(
      access ||
      refresh ||
      env.MONGODB_URI ||
      env.NODE_ENV === 'production'
    ))
      return;
    if (!access || !refresh || access === refresh) {
      context.addIssue({
        code: 'custom',
        path: ['JWT_ACCESS_SECRET / JWT_REFRESH_SECRET'],
        message: 'Independent secrets are required',
      });
    }
  })
  .transform((env) => ({
    ...env,
    MEDIA_PUBLIC_BASE_URL: env.MEDIA_PUBLIC_BASE_URL
      ? mediaBaseUrl(env.MEDIA_PUBLIC_BASE_URL, env.NODE_ENV)!
      : `http://localhost:${env.PORT}`,
  }));

export type Environment = z.infer<typeof environmentSchema>;

export function validateEnvironment(
  config: Record<string, unknown>,
): Environment {
  const result = environmentSchema.safeParse(config);
  if (!result.success) {
    throw new Error(
      `Invalid environment configuration: ${result.error.issues.map((issue) => issue.path.join('.')).join(', ')}`,
    );
  }
  return result.data;
}
