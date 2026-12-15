import { createApp } from './app';
import { env } from './config/env';
import { prisma } from './config/prisma';

async function bootstrap() {
  await prisma.$connect();
  const app = createApp();
  app.listen(env.PORT, () => {
    console.log(`BillX V3 API running on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start BillX V3 server:', err);
  process.exit(1);
});
