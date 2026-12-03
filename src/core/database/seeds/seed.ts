import '../../crypto-global';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../../app.module';

/** Entry point `npm run seed`: bootstrap module (seed berjalan idempoten) lalu keluar. */
async function run() {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });
  await app.close();
}

run().catch((error) => {
  console.error('Seed gagal:', error);
  process.exit(1);
});
