import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { OpenAPIRegistry, OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import YAML from 'yaml';

const registry = new OpenAPIRegistry();

const generator = new OpenApiGeneratorV31(registry.definitions);
const document = generator.generateDocument({
  openapi: '3.1.0',
  info: {
    title: 'Cinema Ticket Booking API',
    version: '0.1.0',
    description: 'OpenAPI 3.1 skeleton generated from zod-to-openapi registry.',
  },
  servers: [
    { url: 'http://localhost:4000', description: 'API service' },
    { url: 'http://localhost:4001', description: 'Payment service' },
    { url: 'http://localhost:4002', description: 'Notification service' },
  ],
});

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.resolve(__dirname, '../../../../docs/openapi.yaml');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, YAML.stringify(document));
console.log(`Generated ${outPath}`);
