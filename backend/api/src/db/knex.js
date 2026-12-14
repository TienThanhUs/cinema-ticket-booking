import knex from 'knex';
import knexConfig from '../../knexfile.js';
import { env } from '../config/env.js';

const environment = knexConfig[env.NODE_ENV] ? env.NODE_ENV : 'development';

export const db = knex(knexConfig[environment]);

export async function checkDbHealth(connection = db) {
  await connection.raw('SELECT 1');
  return true;
}
