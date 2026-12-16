import { randomUUID } from 'node:crypto';

const SORT_COLUMNS = Object.freeze({ name: 'name', city: 'city', createdAt: 'created_at' });
const COLUMNS = ['id', 'name', 'slug', 'address', 'city', 'status'];

function toDto(row) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    address: row.address,
    city: row.city,
    status: row.status,
  };
}

export function createCinemasRepository(db) {
  return {
    async list({ page, pageSize, q, city, status, sort, order }, { activeOnly = false } = {}) {
      const base = () =>
        db('cinemas').modify((query) => {
          if (activeOnly) query.where('status', 'active');
          else if (status) query.where('status', status);
          if (city) query.whereILike('city', `%${city}%`);
          if (q) {
            const pattern = `%${q}%`;
            query.where((builder) =>
              builder.whereILike('name', pattern).orWhereILike('address', pattern)
            );
          }
        });
      const [{ count }] = await base().count('* as count');
      const rows = await base()
        .select(COLUMNS)
        .orderBy(SORT_COLUMNS[sort] ?? 'name', order)
        .orderBy('id')
        .limit(pageSize)
        .offset((page - 1) * pageSize);
      return {
        items: rows.map(toDto),
        meta: {
          page,
          pageSize,
          total: Number(count),
          totalPages: Math.max(1, Math.ceil(Number(count) / pageSize)),
        },
      };
    },

    async findById(id) {
      const row = await db('cinemas').select(COLUMNS).where({ id }).first();
      return row ? toDto(row) : null;
    },

    async create(input) {
      const [row] = await db('cinemas')
        .insert({ id: randomUUID(), ...input })
        .returning(COLUMNS);
      return toDto(row);
    },

    async update(id, input) {
      const [row] = await db('cinemas')
        .where({ id })
        .update({ ...input, updated_at: db.fn.now() })
        .returning(COLUMNS);
      return row ? toDto(row) : null;
    },

    async archive(id) {
      const [row] = await db('cinemas')
        .where({ id })
        .where('status', 'active')
        .update({ status: 'inactive', updated_at: db.fn.now() })
        .returning('id');
      return Boolean(row);
    },
  };
}
