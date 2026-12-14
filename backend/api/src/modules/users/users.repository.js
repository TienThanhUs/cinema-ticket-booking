import crypto from 'node:crypto';
import { db as defaultDb } from '../../db/knex.js';

const SORT_COLUMN_MAP = Object.freeze({
  createdAt: 'created_at',
  fullName: 'full_name',
  email: 'email',
  role: 'role',
});

export function createUsersRepository(db = defaultDb) {
  return {
    async listUsers({ page, pageSize, q, role, isActive, cinemaId, sort, order }) {
      const sortColumn = SORT_COLUMN_MAP[sort] || 'created_at';
      const sortDirection = order === 'asc' ? 'asc' : 'desc';

      const applyFilters = (qb) => {
        if (role) qb.where('role', role);
        if (typeof isActive === 'boolean') qb.where('is_active', isActive);
        if (cinemaId) qb.where('cinema_id', cinemaId);
        if (q) {
          const pattern = `%${q}%`;
          qb.where((sub) => {
            sub
              .whereILike('full_name', pattern)
              .orWhereILike('email', pattern)
              .orWhereILike('phone', pattern);
          });
        }
      };

      const [{ count }] = await db('users').modify(applyFilters).count({ count: '*' });
      const total = Number(count) || 0;

      const rows = await db('users')
        .select('*')
        .modify(applyFilters)
        .orderBy(sortColumn, sortDirection)
        .limit(pageSize)
        .offset((page - 1) * pageSize);

      return { rows, total };
    },

    async findById(id) {
      return db('users').where({ id }).first();
    },

    async findByEmail(email) {
      return db('users').where({ email }).first();
    },

    async createUser({
      email,
      passwordHash,
      fullName,
      phone = null,
      role = 'staff',
      cinemaId = null,
      isActive = true,
      emailVerifiedAt = new Date(),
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

    async updateUser(id, updates, { revokeTokens = false } = {}) {
      return db.transaction(async (trx) => {
        const patch = { updated_at: trx.fn.now() };
        if (updates.fullName !== undefined) patch.full_name = updates.fullName;
        if (updates.phone !== undefined) patch.phone = updates.phone || null;
        if (updates.role !== undefined) patch.role = updates.role;
        if (updates.cinemaId !== undefined) patch.cinema_id = updates.cinemaId;
        if (updates.isActive !== undefined) patch.is_active = updates.isActive;

        const [updated] = await trx('users').where({ id }).update(patch).returning('*');
        if (!updated) return null;

        if (revokeTokens) {
          await trx('refresh_tokens')
            .where({ user_id: id })
            .whereNull('revoked_at')
            .update({ revoked_at: trx.fn.now() });
        }

        return updated;
      });
    },
  };
}

export function createInMemoryUsersRepository({ sharedStore } = {}) {
  const store = sharedStore || {
    users: new Map(),
    refreshTokens: new Map(),
  };

  return {
    _store: store,

    async listUsers({ page, pageSize, q, role, isActive, cinemaId, sort, order }) {
      const sortColumn = SORT_COLUMN_MAP[sort] || 'created_at';
      const direction = order === 'asc' ? 1 : -1;

      let list = Array.from(store.users.values());

      if (role) list = list.filter((u) => u.role === role);
      if (typeof isActive === 'boolean')
        list = list.filter((u) => Boolean(u.is_active) === isActive);
      if (cinemaId) list = list.filter((u) => u.cinema_id === cinemaId);
      if (q) {
        const needle = q.toLowerCase();
        list = list.filter(
          (u) =>
            (u.full_name && u.full_name.toLowerCase().includes(needle)) ||
            (u.email && u.email.toLowerCase().includes(needle)) ||
            (u.phone && u.phone.toLowerCase().includes(needle))
        );
      }

      list.sort((a, b) => {
        const valA = String(a[sortColumn] ?? '');
        const valB = String(b[sortColumn] ?? '');
        return valA.localeCompare(valB) * direction;
      });

      const total = list.length;
      const start = (page - 1) * pageSize;
      const rows = list.slice(start, start + pageSize).map((u) => ({ ...u }));
      return { rows, total };
    },

    async findById(id) {
      const user = store.users.get(id);
      return user ? { ...user } : null;
    },

    async findByEmail(email) {
      for (const user of store.users.values()) {
        if (user.email === email) return { ...user };
      }
      return null;
    },

    async createUser({
      email,
      passwordHash,
      fullName,
      phone = null,
      role = 'staff',
      cinemaId = null,
      isActive = true,
      emailVerifiedAt = new Date(),
    }) {
      for (const u of store.users.values()) {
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
        email_verified_at:
          emailVerifiedAt instanceof Date ? emailVerifiedAt.toISOString() : emailVerifiedAt,
        created_at: now,
        updated_at: now,
      };
      store.users.set(row.id, row);
      return { ...row };
    },

    async updateUser(id, updates, { revokeTokens = false } = {}) {
      const user = store.users.get(id);
      if (!user) return null;

      if (updates.fullName !== undefined) user.full_name = updates.fullName;
      if (updates.phone !== undefined) user.phone = updates.phone || null;
      if (updates.role !== undefined) user.role = updates.role;
      if (updates.cinemaId !== undefined) user.cinema_id = updates.cinemaId;
      if (updates.isActive !== undefined) user.is_active = updates.isActive;
      user.updated_at = new Date().toISOString();

      if (revokeTokens && store.refreshTokens) {
        const now = new Date().toISOString();
        for (const tokenRow of store.refreshTokens.values()) {
          if (tokenRow.user_id === id && !tokenRow.revoked_at) {
            tokenRow.revoked_at = now;
          }
        }
      }

      return { ...user };
    },
  };
}
