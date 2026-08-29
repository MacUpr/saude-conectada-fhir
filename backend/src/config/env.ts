import { z } from 'zod';

/**
 * Carrega o `.env` local, quando existe. Em contêiner as variáveis vêm do
 * ambiente (docker compose) e não há arquivo — por isso a falha é ignorada.
 * `process.loadEnvFile` é nativo do Node 20.12+/22, sem dependência externa.
 */
try {
  process.loadEnvFile();
} catch {
  // Sem .env: as variáveis devem vir do ambiente.
}

const isProduction = process.env.NODE_ENV === 'production';

/**
 * Um segredo não tem default. Fora de produção aceitamos um valor de
 * desenvolvimento explícito para que `npm test` e o seed rodem sem cerimônia,
 * mas em produção a ausência derruba a aplicação no boot — alto e cedo — em
 * vez de deixá-la subir com `'super-secret-jwt-key'`.
 */
const secret = (nomeDev: string) =>
  isProduction
    ? z.string().min(16, 'segredo obrigatório em produção (mínimo 16 caracteres)')
    : z.string().min(1).default(`dev-inseguro-${nomeDev}`);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(3000),
  HOST: z.string().default('0.0.0.0'),

  DATABASE_URL: z
    .string()
    .default('postgresql://admin:password@localhost:5432/saude_conectada?schema=public'),

  JWT_SECRET: secret('jwt-secret'),

  KEYCLOAK_URL: z.string().default('http://localhost:8080'),
  KEYCLOAK_REALM: z.string().default('saude-conectada'),
  KEYCLOAK_CLIENT_ID: z.string().default('saude-backend'),

  S3_ENDPOINT: z.string().default('http://localhost:9000'),
  S3_REGION: z.string().default('us-east-1'),
  S3_BUCKET: z.string().default('saude-conectada-storage'),
  S3_ACCESS_KEY: z.string().default('admin'),
  S3_SECRET_KEY: secret('s3-secret'),

  REDIS_URL: z.string().default('redis://localhost:6379'),

  /**
   * Origens autorizadas do navegador, separadas por vírgula.
   * O padrão cobre o app do cidadão em desenvolvimento.
   */
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:5175,http://localhost:5173')
    .transform((v) => v.split(',').map((o) => o.trim()).filter(Boolean)),

  GOV_BR_OIDC_ISSUER: z.string().default('https://sso.acesso.gov.br'),
  GOV_BR_CLIENT_ID: z.string().default(''),
  GOV_BR_CLIENT_SECRET: secret('gov-br-secret'),
});

const _env = envSchema.safeParse(process.env);

if (!_env.success) {
  console.error('❌ Variáveis de ambiente inválidas', _env.error.format());
  process.exit(1);
}

export const env = _env.data;
export default env;
