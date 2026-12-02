import { extendSession, requireDevice, route } from '../../../../../lib/session';

type Ctx = { params: Promise<{ code: string }> };

export const POST = route(async (req: Request, ctx: Ctx) => {
  const { session } = await requireDevice(req, (await ctx.params).code);
  return Response.json({ expiresAt: await extendSession(session) });
});
