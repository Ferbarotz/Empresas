const { Router } = require('express');
const argon2 = require('argon2');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { z } = require('zod');
const rateLimit = require('express-rate-limit');

const slugify = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

module.exports = (prisma) => {
  const r = Router();
  const SECRET = process.env.JWT_SECRET;
  if (!SECRET || SECRET.length < 32) throw new Error('JWT_SECRET debe tener al menos 32 caracteres (ver .env.example).');
  const secure = process.env.NODE_ENV === 'production';
  const cookie = (path, maxAge) => ({ httpOnly: true, secure, sameSite: 'lax', path, maxAge });
  const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
  const ARGON = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 };
  let dummyHash; // para igualar tiempos cuando el email no existe
  const getDummy = async () => (dummyHash ||= await argon2.hash('no-existe-' + crypto.randomUUID(), ARGON));

  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, limit: 15, standardHeaders: true, legacyHeaders: false,
    message: { error: 'Demasiados intentos. Prueba de nuevo en unos minutos.' },
  });

  const registerSchema = z.object({
    name: z.string().trim().min(2, 'Escribe tu nombre.').max(80),
    email: z.string().trim().toLowerCase().email('Introduce un email válido.').max(120),
    password: z.string().min(10, 'La contraseña necesita al menos 10 caracteres.').max(128)
      .regex(/[a-z]/, 'Incluye al menos una minúscula.')
      .regex(/[A-Z]/, 'Incluye al menos una mayúscula.')
      .regex(/\d/, 'Incluye al menos un número.'),
    role: z.enum(['CLIENT', 'COMPANY']),
    companyName: z.string().trim().min(2).max(100).optional(),
  });
  const loginSchema = z.object({ email: z.string().trim().toLowerCase().email().max(120), password: z.string().min(1).max(128) });

  const bad = (res, e) => res.status(400).json({ error: e.issues?.[0]?.message || 'Datos no válidos.' });

  async function issue(res, user) {
    const access = jwt.sign({ sub: user.id, role: user.role }, SECRET, { expiresIn: '15m' });
    const raw = crypto.randomBytes(48).toString('hex');
    await prisma.refreshToken.create({ data: { userId: user.id, tokenHash: sha(raw), expiresAt: new Date(Date.now() + 30 * 864e5) } });
    res.cookie('access', access, cookie('/', 15 * 60 * 1000));
    res.cookie('refresh', raw, cookie('/api/auth', 30 * 864e5));
  }
  const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role });

  r.post('/register', limiter, async (req, res, next) => {
    try {
      const p = registerSchema.safeParse(req.body);
      if (!p.success) return bad(res, p.error);
      const d = p.data;
      if (d.role === 'COMPANY' && !d.companyName) return res.status(400).json({ error: 'Escribe el nombre de tu empresa.' });
      if (await prisma.user.findUnique({ where: { email: d.email } }))
        return res.status(409).json({ error: 'No hemos podido crear la cuenta con esos datos. Prueba a iniciar sesión.' });
      const passwordHash = await argon2.hash(d.password, ARGON);
      const user = await prisma.user.create({ data: { email: d.email, name: d.name, role: d.role, passwordHash } });
      let pending = false;
      if (d.role === 'COMPANY') {
        await prisma.company.create({ data: {
          userId: user.id, name: d.companyName,
          slug: `${slugify(d.companyName)}-${crypto.randomBytes(3).toString('hex')}`,
        } });
        pending = true; // no se lista hasta que un administrador la apruebe
      }
      await issue(res, user);
      res.status(201).json({ user: publicUser(user), pending });
    } catch (e) { next(e); }
  });

  r.post('/login', limiter, async (req, res, next) => {
    try {
      const p = loginSchema.safeParse(req.body);
      const generic = { error: 'Email o contraseña incorrectos.' };
      if (!p.success) return res.status(401).json(generic);
      const user = await prisma.user.findUnique({ where: { email: p.data.email } });
      if (user?.lockedUntil && user.lockedUntil > new Date())
        return res.status(429).json({ error: 'Cuenta bloqueada temporalmente por intentos fallidos. Inténtalo más tarde.' });
      const ok = await argon2.verify(user ? user.passwordHash : await getDummy(), p.data.password).catch(() => false);
      if (!user || !ok) {
        if (user) {
          const n = user.failedLogins + 1;
          await prisma.user.update({ where: { id: user.id }, data: n >= 5
            ? { failedLogins: 0, lockedUntil: new Date(Date.now() + 15 * 60 * 1000) } : { failedLogins: n } });
        }
        return res.status(401).json(generic);
      }
      await prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
      await issue(res, user);
      res.json({ user: publicUser(user) });
    } catch (e) { next(e); }
  });

  // Rotación de refresh token con detección de reutilización.
  r.post('/refresh', async (req, res, next) => {
    try {
      const raw = req.cookies.refresh;
      if (!raw) return res.status(401).json({ error: 'Sesión caducada.' });
      const t = await prisma.refreshToken.findUnique({ where: { tokenHash: sha(raw) }, include: { user: true } });
      if (!t) return res.status(401).json({ error: 'Sesión caducada.' });
      if (t.revoked || t.expiresAt < new Date()) {
        if (t.revoked) await prisma.refreshToken.updateMany({ where: { userId: t.userId }, data: { revoked: true } });
        return res.status(401).json({ error: 'Sesión caducada.' });
      }
      await prisma.refreshToken.update({ where: { id: t.id }, data: { revoked: true } });
      await issue(res, t.user);
      res.json({ user: publicUser(t.user) });
    } catch (e) { next(e); }
  });

  r.post('/logout', async (req, res, next) => {
    try {
      if (req.cookies.refresh) await prisma.refreshToken.updateMany({ where: { tokenHash: sha(req.cookies.refresh) }, data: { revoked: true } });
      res.clearCookie('access', cookie('/')).clearCookie('refresh', cookie('/api/auth'));
      res.json({ ok: true });
    } catch (e) { next(e); }
  });

  r.get('/me', async (req, res, next) => {
    try {
      const token = req.cookies.access;
      if (!token) return res.status(401).json({ error: 'No has iniciado sesión.' });
      let payload;
      try { payload = jwt.verify(token, SECRET, { algorithms: ['HS256'] }); }
      catch { return res.status(401).json({ error: 'Sesión caducada.' }); }
      const user = await prisma.user.findUnique({ where: { id: payload.sub } });
      if (!user) return res.status(401).json({ error: 'No has iniciado sesión.' });
      res.json({ user: publicUser(user) });
    } catch (e) { next(e); }
  });

  return r;
};
