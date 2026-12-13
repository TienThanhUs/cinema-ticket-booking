import knex from 'knex';
import configurations from '../knexfile.js';
import { env } from './config/env.js';
export const db = knex(configurations[env.NODE_ENV]);
