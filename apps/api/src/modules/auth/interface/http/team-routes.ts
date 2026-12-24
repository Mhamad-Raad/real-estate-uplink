import { createRoute, z } from '@hono/zod-openapi';
import {
  acceptedResponseSchema,
  idSchema,
  inviteStaffRequestSchema,
  staffMemberSchema,
  updateStaffRequestSchema,
} from '@uplink/contracts';
import { createStaffRouter, jsonBody } from '../../../../shared/http/router.ts';
import type { AuthUseCases } from '../../application/use-cases.ts';
import { presentStaffMember } from './presenters.ts';
import { ACCEPTED, answer } from './route-helpers.ts';
import type { SessionGuard, SignedInEnv } from './session-middleware.ts';

const tags = ['team'];

const invite = createRoute({
  method: 'post',
  path: '/',
  tags,
  summary: 'Adds a member; they get an email to choose their password',
  request: { body: jsonBody(inviteStaffRequestSchema) },
  responses: { 201: answer('Added', staffMemberSchema) },
});

const update = createRoute({
  method: 'patch',
  path: '/{id}',
  tags,
  summary: "Changes a member's role, or turns them off (their sessions end)",
  request: { params: z.object({ id: idSchema }), body: jsonBody(updateStaffRequestSchema) },
  responses: { 200: answer('Changed', staffMemberSchema) },
});

const passwordLink = createRoute({
  method: 'post',
  path: '/{id}/password-link',
  tags,
  summary: 'Emails the member a link to set a new password (owner only, outside the reset cap)',
  request: { params: z.object({ id: idSchema }) },
  responses: { 200: answer('Sent', acceptedResponseSchema) },
});

/** Team management, owner only (checked in the use cases). Mounted at `/v1/staff/team`. */
export const createTeamRoutes = (useCases: AuthUseCases, guard: SessionGuard) => {
  const router = createStaffRouter<SignedInEnv>();
  router.use('*', guard());
  return router
    .openapi(invite, async (c) => {
      const staff = await useCases.inviteStaff(c.var.staffContext, c.req.valid('json'));
      return c.json(presentStaffMember(staff), 201);
    })
    .openapi(update, async (c) => {
      const { id } = c.req.valid('param');
      const staff = await useCases.updateStaff(c.var.staffContext, id, c.req.valid('json'));
      return c.json(presentStaffMember(staff), 200);
    })
    .openapi(passwordLink, async (c) => {
      await useCases.sendPasswordLink(c.var.staffContext, c.req.valid('param').id);
      return c.json(ACCEPTED, 200);
    });
};
