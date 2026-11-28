import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

// .env lives at the repository root, three levels above src/ or dist/.
const envFile = fileURLToPath(new URL('../../../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

const schema = z.object({
  DB_HOST: z.string().default('localhost'),
  DB_PORT: z.coerce.number().default(5432),
  DB_USER: z.string().default('postgres'),
  DB_PASSWORD: z.string().min(1, 'Set DB_PASSWORD in .env'),
  DB_NAME: z.string().default('job_copilot'),
  OLLAMA_BASE_URL: z.string().default('http://localhost:11434'),
  CHAT_MODEL: z.string().default('qwen3.5:9b'),
  EMBED_MODEL: z.string().default('nomic-embed-text'),
  API_PORT: z.coerce.number().default(3000),
  WEB_ORIGIN: z.string().default('http://localhost:5173'),
});

export const config = schema.parse(process.env);
