/**
 * Team invitations: one token, one seat, one expiry.
 *
 * The token is generated here, sent to the inviter once, and stored only as a SHA-256
 * hash. Whoever holds the link can join the company at the invited role until the token
 * is used, expires, or is revoked. Knowing an email address is not enough.
 */

import crypto from 'crypto';
import { prisma } from './prisma';

export const INVITE_TTL_DAYS = Number(process.env.INVITE_TTL_DAYS ?? 7);

export type InvitationState = 'PENDING' | 'EXPIRED' | 'ACCEPTED' | 'REVOKED';

export const createInviteToken = (): string => crypto.randomBytes(32).toString('base64url');

export const hashInviteToken = (token: string): string =>
  crypto.createHash('sha256').update(token).digest('hex');

/** The address the invite link points at. */
export const webAppUrl = (): string => {
  const configured = process.env.WEB_APP_URL || process.env.FRONTEND_URL || 'http://localhost:5173';
  return configured.replace(/\/+$/, '');
};

export const inviteUrlFor = (token: string): string => `${webAppUrl()}/invite/${token}`;

export const inviteExpiry = (now = new Date()): Date =>
  new Date(now.getTime() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000);

export const invitationState = (
  invitation: { acceptedAt: Date | null; revokedAt: Date | null; expiresAt: Date | null },
  now = new Date()
): InvitationState => {
  if (invitation.acceptedAt) return 'ACCEPTED';
  if (invitation.revokedAt) return 'REVOKED';
  if (!invitation.expiresAt || invitation.expiresAt.getTime() <= now.getTime()) return 'EXPIRED';
  return 'PENDING';
};

/** The invitation behind a link, or null when the token is unknown. */
export const invitationByToken = async (token: string) => {
  if (!token || token.length < 20) return null;
  return prisma.invitation.findUnique({
    where: { tokenHash: hashInviteToken(token) },
    include: { org: { select: { id: true, name: true } } },
  });
};
