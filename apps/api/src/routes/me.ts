import { Router } from 'express';
import { getAuthContext } from '../lib/route-helpers.js';
import { createSupabaseUserClient } from '../lib/supabase.js';
import { requireAuth } from '../middleware/require-auth.js';

export const meRouter = Router();

meRouter.get('/', requireAuth, async (request, response, next) => {
  try {
    const { accessToken, authUser } = getAuthContext(request);
    const client = createSupabaseUserClient(accessToken);
    const { data, error } = await client
      .from('profiles')
      .select('id, display_name, avatar_url')
      .eq('id', authUser.id)
      .single();

    if (error) {
      throw error;
    }

    return response.json({
      data: { ...data, email: authUser.email ?? null },
    });
  } catch (error) {
    return next(error);
  }
});
