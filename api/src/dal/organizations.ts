type SqlParams = any[] | readonly any[];

export type SqlHelpers = {
  wrapAll: <T = any>(sql: string, params?: SqlParams) => Promise<T[]>;
  wrapGet: <T = any>(sql: string, params?: SqlParams) => Promise<T | undefined>;
};

export type OrganizationRecord = {
  id: string;
  slug: string;
  name: string;
  status: string;
  plan_slug?: string | null;
  planSlug?: string | null;
  trial_ends_at?: string | null;
  trialEndsAt?: string | null;
  created_at?: string;
  createdAt?: string;
  updated_at?: string;
  updatedAt?: string;
};

export type OrganizationMembershipRow = {
  id: string;
  slug: string;
  name: string;
  status: string;
  planSlug: string | null;
  trialEndsAt: string | null;
  membershipRole: string | null;
  joinedAt: string | null;
};

function normalizeOrganizationRow(row?: OrganizationRecord | null) {
  if (!row) {
    return null;
  }

  const planSlug = row.planSlug ?? row.plan_slug ?? null;
  const trialEndsAt = row.trialEndsAt ?? row.trial_ends_at ?? null;
  const createdAt = row.createdAt ?? row.created_at ?? null;
  const updatedAt = row.updatedAt ?? row.updated_at ?? null;

  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    status: row.status,
    planSlug,
    plan_slug: planSlug,
    trialEndsAt,
    trial_ends_at: trialEndsAt,
    createdAt,
    created_at: createdAt,
    updatedAt,
    updated_at: updatedAt
  };
}

export function createOrganizationQueries({ wrapAll, wrapGet }: SqlHelpers) {
  const getOrganizationById = async (id: string) => {
    if (!id) {
      return null;
    }
    const row = await wrapGet<OrganizationRecord>(
      `SELECT id,
              slug,
              name,
              status,
              plan_slug AS plan_slug,
              trial_ends_at AS trial_ends_at,
              created_at AS created_at,
              updated_at AS updated_at
         FROM organizations
        WHERE id = ?`,
      [id]
    );
    return normalizeOrganizationRow(row ?? null);
  };

  const listOrganizationsForUser = async (userId: number) => {
    if (!Number.isFinite(userId)) {
      return [];
    }
    const rows = await wrapAll<OrganizationMembershipRow>(
      `SELECT o.id,
              o.slug,
              o.name,
              o.status,
              o.plan_slug AS planSlug,
              o.trial_ends_at AS trialEndsAt,
              ou.role AS membershipRole,
              ou.created_at AS joinedAt
         FROM organization_users ou
         JOIN organizations o ON o.id = ou.organization_id
        WHERE ou.user_id = ?
        ORDER BY o.name ASC`,
      [userId]
    );
    return rows.map((row) => {
      const planSlug = row.planSlug ?? null;
      const trialEndsAt = row.trialEndsAt ?? null;
      const membershipRole = row.membershipRole ?? null;
      const joinedAt = row.joinedAt ?? null;
      return {
        ...row,
        planSlug,
        plan_slug: planSlug,
        trialEndsAt,
        trial_ends_at: trialEndsAt,
        membershipRole,
        joinedAt
      };
    });
  };

  return {
    getOrganizationById,
    listOrganizationsForUser
  };
}
