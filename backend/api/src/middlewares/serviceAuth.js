import { apiKeyMatches } from '@cinema/shared/server/service-auth';
import { HttpError } from '@cinema/shared/server/http';

/**
 * Dedicated service-to-service authentication middleware.
 * Isolated so it can be replaced by HMAC-signed webhook verification
 * (timestamp + eventId) without modifying booking business logic.
 */
export function requireServiceApiKey(expectedApiKey) {
  return (req, _res, next) => {
    const provided = req.get('x-service-api-key');
    if (!apiKeyMatches(provided, expectedApiKey)) {
      return next(new HttpError(401, 'Xác thực dịch vụ nội bộ thất bại'));
    }
    return next();
  };
}
