import { db } from '../../src/database.js';
import { installFixtureRoutes } from './booking.js';
export { booking, identity, prepare } from './booking.js';

export function installAuth(app) {
  installFixtureRoutes(app, db);
}
