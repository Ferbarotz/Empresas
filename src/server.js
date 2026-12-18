require('dotenv').config();
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", 'https://fonts.googleapis.com'],
      fontSrc: ['https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      frameAncestors: ["'none'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
    },
  },
}));
app.use(express.json({ limit: '50kb' }));
app.use(cookieParser());

// Defensa CSRF: cookies SameSite=Lax + comprobación de origen + cabecera personalizada.
app.use('/api', (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  if (origin) {
    try {
      if (new URL(origin).host !== req.get('host')) return res.status(403).json({ error: 'Origen no permitido.' });
    } catch { return res.status(403).json({ error: 'Origen no válido.' }); }
  }
  if (req.get('x-requested-with') !== 'fetch') return res.status(403).json({ error: 'Solicitud no válida.' });
  next();
});

app.use('/api/auth', require('./auth')(prisma));
app.use('/api', require('./catalog')(prisma));
app.use('/api', (req, res) => res.status(404).json({ error: 'No encontrado.' }));
app.use(express.static(path.join(__dirname, '..', 'public')));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Error interno. Inténtalo de nuevo en un momento.' });
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Tu Casa, Resuelta → http://localhost:${port}`));
