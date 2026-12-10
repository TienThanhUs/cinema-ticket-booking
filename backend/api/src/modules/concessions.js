import { randomUUID } from 'node:crypto';
import { concessionInput, pagination, uuid } from '@cinema/shared';
import { HttpError, validated } from '@cinema/shared/server/http';

const columns = ['id', 'name', 'description', 'price', 'active'];

export function mountConcessions(app, { db, identity }) {
  const base = '/api/v1/admin/concessions';
  const admin = async (req, _res, next) => {
    const user = await identity(req);
    if (!user) throw new HttpError(401, 'Vui lòng đăng nhập');
    if (user.role !== 'admin') throw new HttpError(403, 'Bạn không có quyền quản lý bắp nước');
    next();
  };
  const list = (activeOnly) => async (req, res) => {
    const { page, pageSize, sort } = validated(pagination, req.query);
    const query = db('concessions').modify((builder) => {
      if (activeOnly) builder.where('active', true);
    });
    const [data, count] = await Promise.all([
      query
        .clone()
        .select(columns)
        .orderBy(sort)
        .orderBy('id')
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      query.clone().count('* as total').first(),
    ]);
    res.json({ data, meta: { page, pageSize, total: Number(count.total) } });
  };
  app.get('/api/v1/concessions', list(true));
  app.get(base, admin, list(false));
  app.post(base, admin, async (req, res) => {
    const [data] = await db('concessions')
      .insert({
        ...validated(concessionInput, req.body),
        id: randomUUID(),
      })
      .returning(columns);
    res.status(201).json({ data });
  });
  app.get(base + '/:id', admin, async (req, res) => {
    const data = await db('concessions')
      .select(columns)
      .where('id', validated(uuid, req.params.id))
      .first();
    if (!data) throw new HttpError(404, 'Không tìm thấy món');
    res.json({ data });
  });
  app.put(base + '/:id', admin, async (req, res) => {
    const [data] = await db('concessions')
      .where('id', validated(uuid, req.params.id))
      .update(validated(concessionInput, req.body))
      .returning(columns);
    if (!data) throw new HttpError(404, 'Không tìm thấy món');
    res.json({ data });
  });
  app.delete(base + '/:id', admin, async (req, res) => {
    const count = await db('concessions')
      .where('id', validated(uuid, req.params.id))
      .update({ active: false });
    if (!count) throw new HttpError(404, 'Không tìm thấy món');
    res.status(204).end();
  });
}
