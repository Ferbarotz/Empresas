// Datos de EJEMPLO. Todas las empresas son ficticias.
require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const slugify = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

const MUNIS = ['Santander', 'Torrelavega', 'Castro Urdiales', 'Laredo', 'Camargo', 'Piélagos', 'Santoña', 'Reinosa'];
const CATS = {
  'Fontanería': ['fontanero fontanera tuberías grifo agua', ['Fugas y averías', 'Instalación de grifería', 'Calentadores y termos', 'Desatascos']],
  'Electricidad': ['electricista luz enchufe cuadro eléctrico', ['Averías eléctricas', 'Instalaciones nuevas', 'Iluminación', 'Boletines y certificados']],
  'Pintura': ['pintor pintar paredes', ['Pintura de interiores', 'Pintura de fachadas', 'Gotelé y alisado']],
  'Limpieza': ['limpiar limpiadora hogar', ['Limpieza del hogar', 'Fin de obra', 'Comunidades y portales']],
  'Cerrajería': ['cerrajero llaves cerradura puerta', ['Apertura de puertas', 'Cambio de cerraduras', 'Puertas blindadas']],
  'Jardinería': ['jardinero jardín césped poda', ['Mantenimiento de jardines', 'Poda y tala', 'Riego automático']],
  'Reformas': ['obras albañil reforma cocina baño', ['Reforma de baños', 'Reforma de cocinas', 'Reforma integral']],
  'Carpintería': ['carpintero madera muebles ventanas', ['Muebles a medida', 'Puertas y ventanas', 'Reparaciones']],
};
const DEMO = [
  ['Fontanería Mar y Valle', 'Fontanería', 'Santander', 4.8, 126, 'Urgencias 24 h y reparaciones en Santander y alrededores. Presupuesto claro antes de empezar.'],
  ['Hermanos Besaya Fontaneros', 'Fontanería', 'Torrelavega', 4.6, 84, 'Más de 20 años resolviendo averías de agua y calefacción en el Besaya.'],
  ['Electro Cantábrico', 'Electricidad', 'Santander', 4.9, 203, 'Instalaciones, averías y certificados eléctricos con técnicos autorizados.'],
  ['Luz Costa Oriental', 'Electricidad', 'Castro Urdiales', 4.5, 57, 'Electricistas para viviendas y locales en la costa oriental.'],
  ['Pinturas La Brocha', 'Pintura', 'Camargo', 4.4, 41, 'Pintura de interiores y fachadas, con acabados cuidados y plazos cumplidos.'],
  ['Brillo Hogar', 'Limpieza', 'Piélagos', 4.7, 96, 'Limpieza del hogar, fin de obra y comunidades con personal fijo y de confianza.'],
  ['Cerrajeros Bahía', 'Cerrajería', 'Santander', 4.3, 72, 'Apertura de puertas sin romper, cambio de cerraduras y blindados.'],
  ['Verde Pas Jardines', 'Jardinería', 'Piélagos', 4.8, 38, 'Diseño y mantenimiento de jardines, poda y riego automático.'],
  ['Reformas Peña Cabarga', 'Reformas', 'Santoña', 4.6, 64, 'Reformas de baños, cocinas e integrales llave en mano.'],
  ['Carpintería El Hórreo', 'Carpintería', 'Reinosa', 4.9, 29, 'Muebles a medida, puertas y ventanas de madera hechos en taller propio.'],
  ['Desatascos Laredo Express', 'Fontanería', 'Laredo', 4.2, 51, 'Desatascos y reparaciones urgentes en Laredo y la zona de Colindres.'],
  ['Instalaciones Campoo', 'Electricidad', 'Reinosa', 4.5, 33, 'Electricidad y domótica para hogares y pequeños negocios en Campoo.'],
];

(async () => {
  const region = await prisma.region.upsert({ where: { slug: 'cantabria' }, update: {}, create: { name: 'Cantabria', slug: 'cantabria', country: 'ES' } });
  const muni = {};
  for (const n of MUNIS) muni[n] = await prisma.municipality.upsert({ where: { slug: slugify(n) }, update: {}, create: { name: n, slug: slugify(n), regionId: region.id } });
  const cat = {};
  for (const [name, [keywords, services]] of Object.entries(CATS)) {
    cat[name] = await prisma.category.upsert({ where: { slug: slugify(name) }, update: { keywords }, create: { name, slug: slugify(name), keywords } });
    for (const s of services) await prisma.service.upsert({ where: { slug: slugify(`${name}-${s}`) }, update: {}, create: { name: s, slug: slugify(`${name}-${s}`), categoryId: cat[name].id } });
  }
  for (const [name, c, m, avg, count, description] of DEMO) {
    const services = await prisma.service.findMany({ where: { categoryId: cat[c].id }, select: { id: true } });
    const data = { name, description, municipalityId: muni[m].id, status: 'APPROVED', verified: avg >= 4.5, ratingAvg: avg, ratingCount: count,
      phone: '942 00 00 00', whatsapp: '+34600000000', services: { set: services } };
    await prisma.company.upsert({ where: { slug: slugify(name) }, update: data, create: { ...data, slug: slugify(name) } });
  }
  console.log('Seed completado: 8 categorías y', DEMO.length, 'empresas de ejemplo.');
})().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
