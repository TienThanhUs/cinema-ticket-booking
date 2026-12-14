import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  extendZodWithOpenApi,
  OpenAPIRegistry,
  OpenApiGeneratorV31,
} from '@asteasolutions/zod-to-openapi';
import YAML from 'yaml';
import { z } from 'zod';

extendZodWithOpenApi(z);
const { registerCheckoutOpenApi } = await import('./checkout-openapi.js');
const { registerSeatBookingOpenApi } = await import('../modules/seat-booking/openapi.js');
const registry = new OpenAPIRegistry();
registerCheckoutOpenApi(registry);
registerSeatBookingOpenApi(registry);

const generator = new OpenApiGeneratorV31(registry.definitions);
const document = generator.generateDocument({
  openapi: '3.1.0',
  info: {
    title: 'Cinema Ticket Booking API',
    version: '0.1.0',
    description: 'Cinema booking, concessions, checkout, and internal service contracts.',
  },
  servers: [{ url: '/', description: 'API service' }],
});

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.resolve(__dirname, '../../../../docs/openapi.yaml');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, YAML.stringify(document));
console.log(`Generated ${outPath}`);
