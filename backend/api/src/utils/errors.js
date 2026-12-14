import { HttpError } from '@cinema/shared/server/http';

export class AppError extends Error {
  constructor({
    status = 500,
    code = 'INTERNAL_ERROR',
    title = 'Đã xảy ra lỗi hệ thống',
    detail = '',
    errors = undefined,
  }) {
    super(detail || title);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.title = title;
    this.detail = detail || title;
    this.errors = errors;
  }
}

export function mapPgError(err) {
  if (!err || typeof err.code !== 'string') {
    return null;
  }

  switch (err.code) {
    case '23505':
      return new AppError({
        status: 409,
        code: 'CONFLICT',
        title: 'Dữ liệu đã tồn tại',
        detail: 'Tài nguyên hoặc giá trị duy nhất đã tồn tại trong hệ thống.',
      });
    case '23503':
      return new AppError({
        status: 409,
        code: 'REFERENCE_CONFLICT',
        title: 'Xung đột tham chiếu dữ liệu',
        detail: 'Dữ liệu liên kết không hợp lệ hoặc đang được sử dụng.',
      });
    case '23514':
    case '23502':
      return new AppError({
        status: 422,
        code: 'CONSTRAINT_VIOLATION',
        title: 'Dữ liệu không hợp lệ',
        detail: 'Dữ liệu vi phạm ràng buộc hệ thống.',
      });
    default:
      return null;
  }
}

export function toProblemDetails(err, req) {
  const mappedPg = mapPgError(err);
  const effectiveErr = mappedPg || err;

  let status = 500;
  let code = 'INTERNAL_ERROR';
  let title = 'Lỗi máy chủ nội bộ';
  let detail = 'Đã xảy ra lỗi không mong muốn. Vui lòng thử lại sau.';
  let errors;

  if (effectiveErr instanceof AppError) {
    status = effectiveErr.status;
    code = effectiveErr.code;
    title = effectiveErr.title;
    detail = effectiveErr.detail;
    errors = effectiveErr.errors;
  } else if (effectiveErr instanceof HttpError) {
    status = effectiveErr.status;
    code = `HTTP_${effectiveErr.status}`;
    title = effectiveErr.message || 'Yêu cầu không hợp lệ';
    detail = effectiveErr.message || title;
    errors = effectiveErr.details;
  } else if (effectiveErr?.type === 'entity.too.large' || effectiveErr?.status === 413) {
    status = 413;
    code = 'PAYLOAD_TOO_LARGE';
    title = 'Dữ liệu gửi lên quá lớn';
    detail = 'Kích thước nội dung yêu cầu vượt quá giới hạn cho phép.';
  } else if (effectiveErr?.type === 'entity.parse.failed') {
    status = 400;
    code = 'INVALID_JSON';
    title = 'Định dạng JSON không hợp lệ';
    detail = 'Nội dung JSON gửi lên không đúng cú pháp.';
  } else if (
    typeof effectiveErr?.status === 'number' &&
    effectiveErr.status >= 400 &&
    effectiveErr.status < 500
  ) {
    status = effectiveErr.status;
    code = effectiveErr.code || 'BAD_REQUEST';
    title = effectiveErr.title || 'Yêu cầu không hợp lệ';
    detail = effectiveErr.message || title;
  }

  const problem = {
    type: `https://cinema.local/problems/${code.toLowerCase()}`,
    title,
    status,
    detail,
    code,
    instance: req?.originalUrl || req?.url,
    requestId: req?.id,
  };

  if (errors) {
    problem.errors = errors;
  }

  return problem;
}
