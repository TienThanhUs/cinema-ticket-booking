import { AppError } from '../utils/errors.js';

function formatZodIssues(issues) {
  const fieldErrors = {};
  for (const issue of issues) {
    const key = issue.path.length > 0 ? issue.path.join('.') : '_form';
    if (!fieldErrors[key]) {
      fieldErrors[key] = [];
    }
    fieldErrors[key].push(issue.message);
  }
  return fieldErrors;
}

export function validate({ body, query, params } = {}) {
  return (req, _res, next) => {
    const validated = {};

    if (params) {
      const result = params.safeParse(req.params);
      if (!result.success) {
        return next(
          new AppError({
            status: 422,
            code: 'VALIDATION_ERROR',
            title: 'Tham số đường dẫn không hợp lệ',
            detail: 'Vui lòng kiểm tra lại tham số đường dẫn.',
            errors: formatZodIssues(result.error.issues),
          })
        );
      }
      validated.params = result.data;
    }

    if (query) {
      const result = query.safeParse(req.query);
      if (!result.success) {
        return next(
          new AppError({
            status: 422,
            code: 'VALIDATION_ERROR',
            title: 'Tham số truy vấn không hợp lệ',
            detail: 'Vui lòng kiểm tra lại tham số lọc hoặc phân trang.',
            errors: formatZodIssues(result.error.issues),
          })
        );
      }
      validated.query = result.data;
    }

    if (body) {
      const result = body.safeParse(req.body);
      if (!result.success) {
        return next(
          new AppError({
            status: 422,
            code: 'VALIDATION_ERROR',
            title: 'Dữ liệu đầu vào không hợp lệ',
            detail: 'Vui lòng kiểm tra lại các trường thông tin đã nhập.',
            errors: formatZodIssues(result.error.issues),
          })
        );
      }
      validated.body = result.data;
      req.body = result.data;
    }

    req.validated = validated;
    return next();
  };
}
