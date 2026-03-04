import { z } from 'zod';

export const supabaseJwtSchema = z.object({
  sub: z.uuid(),
  email: z.email(),
  role: z.string().optional(),
});

export type TSupabaseJwtPayload = z.infer<typeof supabaseJwtSchema>;

export type TAuthUser = {
  userId: string;
  email: string;
};
