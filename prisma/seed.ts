import "./load-env";
import { ensureDemoData } from "../src/lib/demo/ensure";
import { prisma } from "../src/lib/db";

ensureDemoData()
  .then(async ({ tenantId }) => {
    console.log(`Demo data ready for tenant ${tenantId}.`);
    await prisma.$disconnect();
  })
  .catch(async (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    await prisma.$disconnect();
    process.exit(1);
  });
