# Tu Casa, Resuelta

Marketplace de servicios locales (fontanería, electricidad, pintura…) que arranca en **Cantabria** y está preparado para crecer a más regiones y países.

## Estado: Fase 1
- Registro e inicio de sesión (clientes y empresas)
- Categorías, buscador con filtros, listado y perfil de empresa
- Contacto visible solo con sesión iniciada
- Modelo de datos ya preparado para las fases siguientes (solicitudes, reseñas y valoración de clientes)

## Puesta en marcha
Requisitos: Node 20+ y Docker (para PostgreSQL).

```bash
cp .env.example .env        # y cambia JWT_SECRET (instrucciones dentro)
docker compose up -d        # base de datos
npm install
npm run setup               # genera cliente, crea tablas y carga datos de ejemplo
npm run dev                 # http://localhost:3000
```

Las empresas nuevas quedan **pendientes**. Para publicarlas (hasta que exista el panel de administración):
`npm run approve -- <slug-de-la-empresa>`

## Seguridad incluida
- Contraseñas con **Argon2id**; mínimo 10 caracteres con mayúscula, minúscula y número
- Sesión: token de acceso de 15 min + refresh token rotativo (guardado como hash) en cookies HttpOnly/SameSite; detección de reutilización
- Límite de intentos por IP y bloqueo temporal de cuenta tras 5 fallos; mensajes de error genéricos
- Cabeceras Helmet con CSP estricta, comprobación de origen y cabecera anti-CSRF
- Validación con Zod y consultas parametrizadas (Prisma); el teléfono solo se envía a usuarios con sesión
- Secretos solo en `.env` (no se sube al repositorio)

## Pendiente antes de lanzar
Verificación de email y recuperación de contraseña (requieren un servicio de correo), CAPTCHA, HTTPS, textos legales (RGPD/LSSI/cookies) y fotos propias.

## Hoja de ruta
2. Solicitudes de presupuesto y bandejas · 3. Reseñas bidireccionales · 4. Paneles de empresa y administración · 5. SEO, imágenes y pulido
