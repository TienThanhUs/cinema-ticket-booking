import { randomUUID } from 'node:crypto';

const sorts = {
  cinemaName: 'c.name',
  format: 'pr.format',
  seatType: 'pr.seat_type',
  unitPrice: 'pr.unit_price',
};
function queryBase(db) {
  return db('pricing_rules as pr').join('cinemas as c', 'c.id', 'pr.cinema_id');
}
function applyFilters(query, filters) {
  if (filters.cinemaId) query.where('pr.cinema_id', filters.cinemaId);
  if (filters.format) query.where('pr.format', filters.format);
  if (filters.seatType) query.where('pr.seat_type', filters.seatType);
  return query;
}
const columns = [
  'pr.id',
  'pr.cinema_id',
  'c.name as cinema_name',
  'pr.format',
  'pr.seat_type',
  'pr.unit_price',
];
function dto(row) {
  return {
    id: row.id,
    cinemaId: row.cinema_id,
    cinemaName: row.cinema_name,
    format: row.format,
    seatType: row.seat_type,
    unitPrice: Number(row.unit_price),
  };
}

export function createPricingRepository(db) {
  return {
    async list(filters, { cinemaId } = {}) {
      const query = () =>
        applyFilters(queryBase(db), { ...filters, cinemaId: cinemaId ?? filters.cinemaId });
      const [{ count }] = await query().countDistinct({ count: 'pr.id' });
      const rows = await query()
        .select(...columns)
        .orderBy(sorts[filters.sort] ?? sorts.cinemaName, filters.order)
        .orderBy('pr.id')
        .limit(filters.pageSize)
        .offset((filters.page - 1) * filters.pageSize);
      const total = Number(count);
      return {
        items: rows.map(dto),
        meta: {
          page: filters.page,
          pageSize: filters.pageSize,
          total,
          totalPages: Math.max(1, Math.ceil(total / filters.pageSize)),
        },
      };
    },
    async findById(id) {
      const row = await queryBase(db)
        .where('pr.id', id)
        .select(...columns)
        .first();
      return row ? dto(row) : null;
    },
    async cinemaExists(id) {
      return Boolean(await db('cinemas').where({ id, status: 'active' }).first('id'));
    },
    async cinemaIdForRule(id) {
      const rule = await db('pricing_rules').where({ id }).first('cinema_id');
      return rule?.cinema_id ?? null;
    },
    async create(input) {
      const id = randomUUID();
      await db('pricing_rules').insert({
        id,
        cinema_id: input.cinemaId,
        format: input.format,
        seat_type: input.seatType,
        unit_price: input.unitPrice,
      });
      return this.findById(id);
    },
    async update(id, input) {
      const [updated] = await db('pricing_rules')
        .where({ id })
        .update({
          cinema_id: input.cinemaId,
          format: input.format,
          seat_type: input.seatType,
          unit_price: input.unitPrice,
          updated_at: db.fn.now(),
        })
        .returning('id');
      return updated ? this.findById(id) : null;
    },
    async delete(id) {
      const deleted = await db('pricing_rules').where({ id }).del();
      return deleted > 0;
    },
  };
}
