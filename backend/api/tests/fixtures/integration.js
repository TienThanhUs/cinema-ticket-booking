import { db } from '../../src/database.js';
import { verifyAccessToken } from '../../src/utils/jwt.js';
import { identity as fixtureIdentity, installFixtureRoutes } from './booking.js';
export { booking, prepare } from './booking.js';

export async function identity(req) {
  const fixtureUser = fixtureIdentity(req);
  if (fixtureUser) return fixtureUser;

  // The checkout stack also serves real admin pages authenticated by the normal login flow.
  const authorization = req.get('authorization');
  if (!authorization?.startsWith('Bearer ')) return null;
  try {
    return await verifyAccessToken(authorization.slice('Bearer '.length).trim());
  } catch {
    return null;
  }
}

export function installAuth(app) {
  installFixtureRoutes(app, db);
}
