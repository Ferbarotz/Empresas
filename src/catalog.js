const { Router } = require('express');
const jwt = require('jsonwebtoken');
const { z } = require('zod');

module.exports = (prisma) => {
  const r = Router();
  const SECRET = process.env.JWT_SECRET;

  const isLoggedIn = (req) => {
    try { jwt.verify(req.cookies.access, SECRET, { algorithms: ['HS256'] }); return true; } catch { return false; }
  };

  r.get('/categories', async (req, res, next) => {
    try {
      const cats = await prisma.category.findMany({ orderBy: { name: 'asc' }, include: { services: { select: { name: true, slug: true }, orderBy: { name: 'asc' } } } });
      res.json({ categories: cats.map(({ keywords, ...c }) => c) });
    } catch (e) { next(e); }
  });

  r.get('/municipalities', async (req, res, next) => {
    try {
      res.json({ municipalities: await prisma.municipality.findMany({ orderBy: { name: 'asc' }, select: { name: true, slug: true } }) });
    } catch (e) { next(e); }
  });

  const listSchema = z.object({
    q: z.string().trim().max(60).optional(),
    category: z.string().max(60).optional(),
    municipality: z.string().max(60).optional(),
    minRating: z.coerce.number().min(0).max(5).optional(),
    sort: z.enum(['rating', 'new']).default('rating'),
    page: z.coerce.number().int().min(1).max(500).default(1),
  });
  const PAGE = 9;

  r.get('/companies', async (req, res, next) => {
    try {
      const p = listSchema.safeParse(req.query);
      if (!p.success) return res.status(400).json({ error: 'Filtros no válidos.' });
      const { q, category, municipality, minRating, sort, page } = p.data;
      const where = { status: 'APPROVED' };
      if (category) where.services = { some: { category: { slug: category } } };
      if (municipality) where.municipality = { slug: municipality };
      if (minRating) where.ratingAvg = { gte: minRating };
      if (q) {
        const c = { contains: q, mode: 'insensitive' };
        where.OR = [
          { name: c }, { description: c },
          { services: { some: { OR: [{ name: c }, { keywords: c }, { category: { OR: [{ name: c }, { keywords: c }] } }] } } },
        ];
      }
      const orderBy = sort === 'new' ? [{ createdAt: 'desc' }] : [{ ratingAvg: 'desc' }, { ratingCount: 'desc' }];
      const [total, items] = await Promise.all([
        prisma.company.count({ where }),
        prisma.company.findMany({
          where, orderBy, skip: (page - 1) * PAGE, take: PAGE,
          select: { slug: true, name: true, description: true, verified: true, ratingAvg: true, ratingCount: true,
            municipality: { select: { name: true } }, services: { select: { name: true }, take: 4 } },
        }),
      ]);
      res.json({ total, page, pages: Math.max(1, Math.ceil(total / PAGE)), items });
    } catch (e) { next(e); }
  });

  r.get('/companies/:slug', async (req, res, next) => {
    try {
      const c = await prisma.company.findFirst({
        where: { slug: String(req.params.slug).slice(0, 120), status: 'APPROVED' },
        include: {
          municipality: { select: { name: true } },
          services: { select: { name: true, category: { select: { name: true } } } },
          reviews: { orderBy: { createdAt: 'desc' }, take: 10, select: { rating: true, comment: true, reply: true, createdAt: true, client: { select: { name: true } } } },
        },
      });
      if (!c) return res.status(404).json({ error: 'No encontramos esta empresa.' });
      const logged = isLoggedIn(req);
      const { userId, phone, whatsapp, status, ...pub } = c;
      // El contacto directo solo se muestra a usuarios con sesión iniciada.
      res.json({ company: { ...pub, reviews: c.reviews.map((v) => ({ ...v, client: v.client.name.split(' ')[0] })),
        contact: logged ? { phone, whatsapp } : null } });
    } catch (e) { next(e); }
  });

  return r;
};
