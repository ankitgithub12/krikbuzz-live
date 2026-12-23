import { PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient({
  // Wait out short bursts, such as many predictions just before an over starts.
  transactionOptions: { maxWait: 5_000, timeout: 10_000 },
});
