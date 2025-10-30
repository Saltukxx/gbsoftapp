import type { SqlHelpers } from './organizations';

type SqlParams = any[] | readonly any[];

export type InvitationRow = {
  id: string;
  organizationId: string;
  email: string;
  role: string;
  expiresAt: string | null;
  acceptedAt: string | null;
  createdAt: string;
};

export type CreateInvitationInput = {
  organizationId: string;
  email: string;
  role: string;
  createdBy?: string | null;
  expiresInDays?: number;
};

type Dependencies = SqlHelpers & {
  run: (sql: string, params?: SqlParams) => Promise<unknown>;
  normalizeEmail: (value: string) => string;
  hashToken: (token: string) => string;
  randomUUID: () => string;
  randomBytes: (size: number) => Buffer;
  defaultExpirationDays: number;
};

export function createInvitationQueries({
  wrapAll,
  wrapGet,
  run,
  normalizeEmail,
  hashToken,
  randomUUID,
  randomBytes,
  defaultExpirationDays
}: Dependencies) {
  const listInvitations = async (organizationId: string) =>
    wrapAll<InvitationRow>(
      `SELECT id,
              organization_id AS organizationId,
              email,
              role,
              expires_at AS expiresAt,
              accepted_at AS acceptedAt,
              created_at AS createdAt
         FROM invitations
        WHERE organization_id = ?
        ORDER BY created_at DESC`,
      [organizationId]
    );

  const createInvitation = async ({
    organizationId,
    email,
    role,
    createdBy = null,
    expiresInDays = defaultExpirationDays
  }: CreateInvitationInput) => {
    if (!organizationId) {
      throw new Error('organizationId is required.');
    }

    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail) {
      throw new Error('A valid email is required.');
    }

    const normalizedRole = String(role || '').trim().toLowerCase();
    if (!['admin', 'supervisor'].includes(normalizedRole)) {
      throw new Error('Role must be admin or supervisor.');
    }

    const existing = await wrapGet<{ id: string }>(
      `SELECT id FROM invitations WHERE organization_id = ? AND email = ? AND accepted_at IS NULL`,
      [organizationId, normalizedEmail]
    );

    if (existing) {
      const error = new Error('Invitation already pending for this email.');
      (error as Error & { code?: string }).code = 'INVITE_EXISTS';
      throw error;
    }

    const id = randomUUID();
    const token = randomBytes(32).toString('base64url');
    const tokenHash = hashToken(token);
    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + (expiresInDays || defaultExpirationDays) * 24 * 60 * 60 * 1000).toISOString();

    await run(
      `INSERT INTO invitations (
        id, organization_id, email, role, token_hash, expires_at, created_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, organizationId, normalizedEmail, normalizedRole, tokenHash, expiresAt, createdBy || null, now]
    );

    return { id, token, expiresAt, email: normalizedEmail, role: normalizedRole };
  };

  const deleteInvitation = async (organizationId: string, invitationId: string) => {
    await run('DELETE FROM invitations WHERE organization_id = ? AND id = ?', [organizationId, invitationId]);
  };

  const getInvitationByTokenHash = async (tokenHash: string) =>
    wrapGet(
      'SELECT * FROM invitations WHERE token_hash = ?',
      [tokenHash]
    );

  return {
    listInvitations,
    createInvitation,
    deleteInvitation,
    getInvitationByTokenHash
  };
}
