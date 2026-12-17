import { PrismaClient } from '@prisma/client';

// Single Prisma client for the whole API process.
export const prisma = new PrismaClient();
