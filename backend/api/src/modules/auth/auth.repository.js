import crypto from 'node:crypto';
import { db as defaultDb } from '../../db/knex.js';

export function createAuthRepository(db = defaultDb) {
  return {
    async findUserByEmail(email) {
      return db('users').where({ email }).first();
    },

    async findUserById(id) {
      return db('users').where({ id }).first();
    },

    async createUser({
      email,
      passwordHash,
      fullName,
      phone = null,
      role = 'customer',
      cinemaId = null,
      isActive = true,
      emailVerifiedAt = null,
    }) {
      const [created] = await db('users')
        .insert({
          id: crypto.randomUUID(),
          email,
          password_hash: passwordHash,
          full_name: fullName,
          phone: phone || null,
          role,
          cinema_id: cinemaId,
          is_active: isActive,
          email_verified_at: emailVerifiedAt,
        })
        .returning('*');
      return created;
    },

    async updateUserProfile(id, { fullName, phone }) {
      const updates = { updated_at: db.fn.now() };
      if (fullName !== undefined) updates.full_name = fullName;
      if (phone !== undefined) updates.phone = phone || null;

      const [updated] = await db('users').where({ id }).update(updates).returning('*');
      return updated || null;
    },

    async markEmailVerified(id) {
      const [updated] = await db('users')
        .where({ id })
        .update({
          email_verified_at: db.fn.now(),
          updated_at: db.fn.now(),
        })
        .returning('*');
      return updated || null;
    },

    async updateUserPassword(id, passwordHash) {
      const [updated] = await db('users')
        .where({ id })
        .update({
          password_hash: passwordHash,
          updated_at: db.fn.now(),
        })
        .returning('*');
      return updated || null;
    },

    async createRefreshToken({ userId, familyId, tokenHash, expiresAt }) {
      const [created] = await db('refresh_tokens')
        .insert({
          id: crypto.randomUUID(),
          user_id: userId,
          family_id: familyId,
          token_hash: tokenHash,
          expires_at: expiresAt,
        })
        .returning('*');
      return created;
    },

    async findRefreshTokenByHash(tokenHash) {
      return db('refresh_tokens').where({ token_hash: tokenHash }).first();
    },

    async rotateRefreshToken({ currentTokenId, nextToken }) {
      return db.transaction(async (trx) => {
        const nextId = crypto.randomUUID();
        const [inserted] = await trx('refresh_tokens')
          .insert({
            id: nextId,
            user_id: nextToken.userId,
            family_id: nextToken.familyId,
            token_hash: nextToken.tokenHash,
            expires_at: nextToken.expiresAt,
          })
          .returning('*');

        await trx('refresh_tokens').where({ id: currentTokenId }).update({
          revoked_at: trx.fn.now(),
          replaced_by_id: nextId,
        });

        return inserted;
      });
    },

    async revokeTokenFamily(familyId) {
      await db('refresh_tokens')
        .where({ family_id: familyId })
        .whereNull('revoked_at')
        .update({ revoked_at: db.fn.now() });
    },

    async revokeAllUserRefreshTokens(userId) {
      await db('refresh_tokens')
        .where({ user_id: userId })
        .whereNull('revoked_at')
        .update({ revoked_at: db.fn.now() });
    },

    async createAuthToken({ userId, type, tokenHash, expiresAt }) {
      const [created] = await db('auth_tokens')
        .insert({
          id: crypto.randomUUID(),
          user_id: userId,
          type,
          token_hash: tokenHash,
          expires_at: expiresAt,
        })
        .returning('*');
      return created;
    },

    async consumeAuthToken({ type, tokenHash }) {
      return db.transaction(async (trx) => {
        const tokenRow = await trx('auth_tokens')
          .where({ type, token_hash: tokenHash })
          .whereNull('used_at')
          .andWhere('expires_at', '>', trx.fn.now())
          .forUpdate()
          .first();

        if (!tokenRow) return null;

        const [updated] = await trx('auth_tokens')
          .where({ id: tokenRow.id })
          .update({ used_at: trx.fn.now() })
          .returning('*');
        return updated;
      });
    },
  };
}

export function createInMemoryAuthRepository({ initialUsers = [] } = {}) {
  const users = new Map();
  const refreshTokens = new Map();
  const authTokens = new Map();

  for (const user of initialUsers) {
    const now = new Date().toISOString();
    const row = {
      id: user.id || crypto.randomUUID(),
      email: user.email.toLowerCase(),
      password_hash: user.password_hash,
      full_name: user.full_name,
      phone: user.phone ?? null,
      role: user.role || 'customer',
      cinema_id: user.cinema_id ?? null,
      email_verified_at: user.email_verified_at ?? null,
      is_active: user.is_active ?? true,
      created_at: user.created_at || now,
      updated_at: user.updated_at || now,
    };
    users.set(row.id, row);
  }

  return {
    _store: { users, refreshTokens, authTokens },

    async findUserByEmail(email) {
      for (const user of users.values()) {
        if (user.email === email) return { ...user };
      }
      return null;
    },

    async findUserById(id) {
      const user = users.get(id);
      return user ? { ...user } : null;
    },

    async createUser({
      email,
      passwordHash,
      fullName,
      phone = null,
      role = 'customer',
      cinemaId = null,
      isActive = true,
      emailVerifiedAt = null,
    }) {
      for (const u of users.values()) {
        if (u.email === email) {
          const err = new Error('duplicate key value violates unique constraint');
          err.code = '23505';
          throw err;
        }
      }
      const now = new Date().toISOString();
      const row = {
        id: crypto.randomUUID(),
        email,
        password_hash: passwordHash,
        full_name: fullName,
        phone: phone || null,
        role,
        cinema_id: cinemaId,
        is_active: isActive,
        email_verified_at: emailVerifiedAt,
        created_at: now,
        updated_at: now,
      };
      users.set(row.id, row);
      return { ...row };
    },

    async updateUserProfile(id, { fullName, phone }) {
      const user = users.get(id);
      if (!user) return null;
      if (fullName !== undefined) user.full_name = fullName;
      if (phone !== undefined) user.phone = phone || null;
      user.updated_at = new Date().toISOString();
      return { ...user };
    },

    async markEmailVerified(id) {
      const user = users.get(id);
      if (!user) return null;
      const now = new Date().toISOString();
      user.email_verified_at = now;
      user.updated_at = now;
      return { ...user };
    },

    async updateUserPassword(id, passwordHash) {
      const user = users.get(id);
      if (!user) return null;
      user.password_hash = passwordHash;
      user.updated_at = new Date().toISOString();
      return { ...user };
    },

    async createRefreshToken({ userId, familyId, tokenHash, expiresAt }) {
      const row = {
        id: crypto.randomUUID(),
        user_id: userId,
        family_id: familyId,
        token_hash: tokenHash,
        expires_at: expiresAt instanceof Date ? expiresAt.toISOString() : expiresAt,
        revoked_at: null,
        replaced_by_id: null,
        created_at: new Date().toISOString(),
      };
      refreshTokens.set(row.id, row);
      return { ...row };
    },

    async findRefreshTokenByHash(tokenHash) {
      for (const row of refreshTokens.values()) {
        if (row.token_hash === tokenHash) return { ...row };
      }
      return null;
    },

    async rotateRefreshToken({ currentTokenId, nextToken }) {
      const current = refreshTokens.get(currentTokenId);
      const nextId = crypto.randomUUID();
      const inserted = {
        id: nextId,
        user_id: nextToken.userId,
        family_id: nextToken.familyId,
        token_hash: nextToken.tokenHash,
        expires_at:
          nextToken.expiresAt instanceof Date
            ? nextToken.expiresAt.toISOString()
            : nextToken.expiresAt,
        revoked_at: null,
        replaced_by_id: null,
        created_at: new Date().toISOString(),
      };
      refreshTokens.set(nextId, inserted);
      if (current) {
        current.revoked_at = new Date().toISOString();
        current.replaced_by_id = nextId;
      }
      return { ...inserted };
    },

    async revokeTokenFamily(familyId) {
      const now = new Date().toISOString();
      for (const row of refreshTokens.values()) {
        if (row.family_id === familyId && !row.revoked_at) {
          row.revoked_at = now;
        }
      }
    },

    async revokeAllUserRefreshTokens(userId) {
      const now = new Date().toISOString();
      for (const row of refreshTokens.values()) {
        if (row.user_id === userId && !row.revoked_at) {
          row.revoked_at = now;
        }
      }
    },

    async createAuthToken({ userId, type, tokenHash, expiresAt }) {
      const row = {
        id: crypto.randomUUID(),
        user_id: userId,
        type,
        token_hash: tokenHash,
        expires_at: expiresAt instanceof Date ? expiresAt.toISOString() : expiresAt,
        used_at: null,
        created_at: new Date().toISOString(),
      };
      authTokens.set(row.id, row);
      return { ...row };
    },

    async consumeAuthToken({ type, tokenHash }) {
      const now = Date.now();
      for (const row of authTokens.values()) {
        if (
          row.type === type &&
          row.token_hash === tokenHash &&
          !row.used_at &&
          new Date(row.expires_at).getTime() > now
        ) {
          row.used_at = new Date().toISOString();
          return { ...row };
        }
      }
      return null;
    },
  };
}
