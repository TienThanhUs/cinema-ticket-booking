export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function validated(schema, input) {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new HttpError(
      422,
      'Dữ liệu không hợp lệ',
      result.error.issues.map(({ path, message }) => ({
        field: path.join('.'),
        message,
      }))
    );
  }
  return result.data;
}

const databaseStatus = { 23505: 409, 23503: 409, 23514: 422, 23502: 422 };

export function problem(err, req, res, _next) {
  const status =
    databaseStatus[err.code] ??
    (Number.isInteger(err.status) && err.status >= 400 && err.status < 600 ? err.status : 500);
  if (status >= 500) req.log?.error({ status, requestId: req.id }, 'Request failed');
  const title =
    err instanceof HttpError && status < 500
      ? err.message
      : ({
          403: 'Không có quyền truy cập',
          409: 'Dữ liệu bị xung đột',
          413: 'Dữ liệu gửi lên quá lớn',
          422: 'Dữ liệu không hợp lệ',
        }[status] ?? (status >= 500 ? 'Dịch vụ tạm thời không khả dụng' : 'Yêu cầu không hợp lệ'));
  res
    .status(status)
    .type('application/problem+json')
    .json({
      type: 'about:blank',
      title,
      status,
      ...(err.details && { errors: err.details }),
    });
}

export function installReadiness(app, service, db) {
  app.get('/healthz', (_req, res) => res.json({ status: 'ok', service }));
  app.get('/readyz', async (_req, res) => {
    try {
      await db.raw('SELECT 1');
      res.json({ status: 'ok', service });
    } catch {
      res.status(503).json({ status: 'unavailable', service });
    }
  });
}
