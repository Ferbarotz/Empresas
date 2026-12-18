// Uso: npm run approve -- <slug-de-la-empresa>   (aprueba y verifica la empresa)
require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
(async () => {
  const slug = process.argv[2];
  if (!slug) return console.log('Indica el slug: npm run approve -- mi-empresa-abc123');
  const c = await prisma.company.update({ where: { slug }, data: { status: 'APPROVED', verified: true } });
  console.log('Aprobada:', c.name);
})().catch((e) => console.error(e.message)).finally(() => prisma.$disconnect());
