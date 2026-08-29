import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Os testes de integração falam com Postgres; rodam em série para não
    // disputarem o mesmo banco.
    fileParallelism: false,
  },
});
