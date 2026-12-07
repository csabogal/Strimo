# CLAUDE.md

Este archivo proporciona orientación a Claude Code (claude.ai/code) al trabajar con el código en este repositorio.

## Descripción del Proyecto

Strimo es un SaaS para gestionar suscripciones compartidas (Netflix, Spotify, HBO, etc.) entre grupos de personas. Permite dividir costos equitativamente o por rotación, generar cobros mensuales automáticos, rastrear pagos, y enviar recordatorios personalizados por WhatsApp y email usando IA.

**Versión actual:** v2.2.0 (ver `CHANGELOG.md`).

## Comandos de Desarrollo

```bash
npm run dev      # Servidor de desarrollo Vite con HMR (http://localhost:5173)
npm run build    # Compilación TypeScript + build producción
npm run lint     # Ejecutar ESLint
npm run test     # Ejecutar tests unitarios con Vitest
npm run preview  # Vista previa del build de producción
```

## Stack Tecnológico

| Categoría | Tecnología | Versión |
|-----------|------------|---------|
| **Frontend** | React | 19.2.0 |
| **Lenguaje** | TypeScript | 5.9.3 |
| **Bundler** | Vite | 7.2.4 |
| **Estilos** | Tailwind CSS | 4.1.18 |
| **Estado** | TanStack React Query | 5.90.17 |
| **Routing** | React Router DOM | 7.12.0 |
| **Formularios** | React Hook Form | 7.71.1 |
| **Backend** | Supabase (PostgreSQL + Auth + Edge Functions + Storage) | 2.90.1 |
| **IA** | Groq REST API en Edge Functions (LLaMA 3.3-70B) | - |
| **Testing** | Vitest | 3.2.4 |
| **Email** | Resend API (dominio: strimoapp.site) | - |
| **Animaciones** | Framer Motion | 12.26.2 |
| **Iconos** | Lucide React | 0.562.0 |
| **Notificaciones** | Sonner | 2.0.7 |
| **Fechas** | date-fns | 4.1.0 |
| **Utilidades CSS** | clsx + tailwind-merge | 2.1.1 / 3.4.0 |
| **Deployment** | Vercel | - |

## Arquitectura

### Estructura de Directorios
```
src/
├── components/
│   ├── ui/
│   │   ├── Button.tsx             # Botón con variantes (primary, secondary, danger, ghost, outline)
│   │   ├── Input.tsx              # Input con label y estados de error
│   │   ├── Modal.tsx              # Modal animado con Framer Motion (sizes md, lg, xl)
│   │   ├── BrandSplash.tsx        # Pantalla de carga con identidad Strimo
│   │   └── Skeleton.tsx           # Skeletons con shimmer índigo
│   ├── forms/
│   │   ├── MemberForm.tsx         # Formulario crear/editar miembros
│   │   └── PlatformForm.tsx       # Formulario crear/editar plataformas
│   ├── Layout.tsx                 # Sidebar desktop + bottom nav mobile + firma desarrollador
│   ├── ProtectedRoute.tsx         # Guard de autenticación
│   ├── OnboardingAIModal.tsx      # Onboarding por texto libre con Groq AI
│   ├── PaymentHistoryModal.tsx    # Historial completo filtrable por miembro/plataforma/período
│   └── PlatformMembersModal.tsx   # Modal gestión miembros por plataforma
├── pages/                         # Cargadas con React.lazy en App.tsx
│   ├── Login.tsx                  # Autenticación email/password
│   ├── Dashboard.tsx              # Métricas, ahorro grupal, pagos por verificar, cobros e historial
│   ├── Members.tsx                # CRUD miembros
│   ├── Platforms.tsx              # CRUD plataformas y turno rotativo actual/siguiente
│   ├── Settings.tsx               # Configuración Bre-B, QR Storage y prueba de correo
│   └── PayPage.tsx                # Vista pública /pagar/:token (Bre-B, QR, ahorro, "Ya pagué", historial)
├── providers/
│   └── AuthProvider.tsx           # Contexto Supabase Auth
├── lib/
│   ├── supabase.ts                # Cliente Supabase tipado
│   ├── database.types.ts          # Tipos auto-generados de Supabase
│   ├── money.ts                   # Redondeo COP múltiplo de 100, ahorro mensual y formateo
│   ├── rotation.ts                # Calendario de turnos rotativos por mes/año
│   ├── paymentLinks.ts            # Generación de enlaces /pagar/:token
│   ├── idempotency.ts             # Generación de Idempotency-Key y firma estable de payload
│   ├── billing.ts                 # Vista previa y generación idempotente de cobros
│   └── whatsappTemplate.ts        # Formato mensajes WhatsApp con llave Bre-B y QR
├── hooks/
│   ├── useAuth.ts                 # Hook de autenticación
│   ├── useTheme.ts                # Toggle Light/Dark con View Transitions (naruto4.png)
│   └── useUserSettings.ts         # Configuración de cobro Bre-B y subida de QR
├── assets/                        # Assets estáticos
├── App.tsx                        # Router principal
├── main.tsx                       # Entry point
└── index.css                      # Imports Tailwind

supabase/
├── migrations/                        # Migraciones multi-tenant, redondeo COP, comprobantes, idempotencia y hardening
└── functions/
    ├── process-reminders/             # Recordatorios automáticos + tono por historial + Bre-B/QR
    │   └── index.ts
    ├── generate-group-reminder/       # Resumen grupal e individual WhatsApp con tono adaptativo Groq
    │   └── index.ts
    ├── submit-payment-proof/          # Reporte "Ya pagué" + Idempotency-Key + aviso email al admin
    │   └── index.ts
    └── ai-onboarding/                 # Parser de texto libre con Groq para onboarding en 1 clic
        └── index.ts

Archivos raíz:
├── vercel.json                    # Configuración deployment Vercel
├── vite.config.ts                 # Configuración Vite
├── tailwind.config.js             # Configuración Tailwind
├── tsconfig.json                  # TypeScript config
└── package.json                   # Dependencias y scripts
```

### Esquema de Base de Datos

| Tabla | Campos Principales | Descripción |
|-------|-------------------|-------------|
| **members** | id, user_id, name, email, phone, avatar_url, active, created_at | Perfiles de personas del grupo |
| **platforms** | id, user_id, name, cost, billing_cycle, payment_strategy, icon_url, total_slots, active_slots, created_at | Servicios de streaming |
| **member_subscriptions** | id, user_id, member_id, platform_id, rotation_order, share_cost, created_at | Relación N:N miembro-plataforma |
| **charges** | id, user_id, member_id, platform_id, amount, month, year, due_date, status, last_reminder_at, last_reminder_type, created_at | Cobros mensuales |
| **payment_history** | id, user_id, charge_id, amount_paid, payment_date, method, notes, created_at | Historial de pagos completados |
| **user_settings** | user_id, display_name, breb_key, qr_image_url, updated_at | Llave Bre-B y QR de cada usuario |
| **payment_links** | id, token, user_id, member_id, charge_ids, expires_at, created_at | Enlaces públicos temporales `/pagar/:token` |
| **payment_proofs** | id, user_id, member_id, payment_link_id, charge_ids, expected_amount, reference_text, proof_image_path, status | Reportes de pago enviados desde `/pagar/:token` |
| **idempotency_keys** | scope, idempotency_key, user_id, request_hash, response_status, response_body | Control de idempotencia SHA-256 para pagos y reportes |

Todas las tablas operan bajo **RLS estricto multi-tenant** (`auth.uid() = user_id`).

### Estrategias de Cobro

**Equal (Equitativo):**
```typescript
share = Math.ceil((platform.cost / subscribers.length) / 100) * 100
// Cada miembro paga su cuota entera redondeada hacia arriba por múltiplo de $100 COP
```

**Rotation (Rotación):**
```typescript
globalMonthIndex = (year * 12) + (month - 1)
payerIndex = globalMonthIndex % subscribers.length
// Un miembro paga el total, rota mensualmente según rotation_order
// UI permite reordenar con flechas up/down
```

### Query Keys (React Query)

```typescript
['members']                         // Todos los miembros
['platforms']                       // Todas las plataformas
['charges', 'pending']              // Cobros pendientes
['subscriptions', platformId]       // Suscripciones de una plataforma
['payment_history']                 // Historial reciente (últimos 6)
['payment_history', 'full']         // Historial completo (PaymentHistoryModal)
['payment_proofs', 'pending_review']// Reportes de pago por verificar
['public-payment', token]           // Detalle público /pagar/:token
```

### Integraciones API

| Servicio | Uso | Endpoint |
|----------|-----|----------|
| **Supabase** | DB + Auth + Edge Functions | Configurado en `lib/supabase.ts` |
| **Groq** | IA (`openai/gpt-oss-20b`) para onboarding, tono adaptativo y copy | `https://api.groq.com/openai/v1/chat/completions` |
| **Resend** | Envío de emails desde `recordatorios@strimoapp.site` | `https://api.resend.com/emails` |
| **WhatsApp** | Links directos (sin API key) | `https://api.whatsapp.com/send?phone={}&text={}` |

### Patrones de Código

**Formato de moneda (COP):**
```typescript
new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0
}).format(amount)  // Resultado: $ 50.000
```

**WhatsApp Links:**
```typescript
`https://api.whatsapp.com/send?phone=${phone.replace(/\D/g, '')}&text=${encodeURIComponent(message)}`
```

**Autenticación:**
```typescript
const { session, user, loading, signOut } = useAuth()
```

**Framer Motion (animaciones de página):**
```typescript
<motion.div
  initial={{ opacity: 0, y: 20 }}
  animate={{ opacity: 1, y: 0 }}
  transition={{ duration: 0.5, ease: 'easeOut' }}
/>
```

## Variables de Entorno

Crear archivo `.env.local`:
```env
# Requeridas en el cliente (NO exponer API keys de IA en el frontend)
VITE_SUPABASE_URL=https://[proyecto].supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...
```

**Edge Function Secrets (configurar en Supabase Dashboard):**
```
GROQ_API_KEY
RESEND_API_KEY
SUPABASE_SERVICE_ROLE_KEY
CRON_SECRET
```

## Rutas de la Aplicación

| Ruta | Página | Acceso |
|------|--------|--------|
| `/login` | Login/Registro | Público |
| `/pagar/:token` | Página pública de pago Bre-B y QR | Público |
| `/` | Dashboard | Protegido |
| `/members` | Gestión de miembros | Protegido |
| `/platforms` | Gestión de plataformas | Protegido |
| `/settings` | Configuración de llave Bre-B y QR | Protegido |
| `*` | Redirect a `/` | Protegido |

## Diseño y Estilos

- **Tema:** Dual Light (`#f6f7fb`) / Dark (`#0a0b10`) con **Theme Toggle API** (View Transitions + máscara `public/img/naruto4.png`)
- **Tipografía:** `Plus Jakarta Sans` (UI) + `JetBrains Mono` (`tabular-nums` en montos y fechas)
- **Colores primarios:** Índigo financiero (`#4f46e5` / `#6366f1`)
- **Colores de estado:** Emerald (success), Red (error), Amber (warning)
- **Mobile-first:** Breakpoints `sm:` (640px), `md:` (768px), `lg:` (1024px)
- **Touch targets:** Mínimo 44x44px en botones

## Edge Function: process-reminders

**Lógica de recordatorios (zona horaria `America/Bogota`):**
1. Autenticación estricta vía `x-cron-secret` (modo cron) o JWT de usuario (modo manual / `test_self`).
2. En modo cron los días **7 y 8**, genera automáticamente el cobro mensual de plataformas `rotation` si no existe y envía aviso `rotation_day7`.
3. En modo cron, auto-crea los cobros mensuales de plataformas `equal` cuando faltan entre `0` y `10` días para su fecha de corte (5 días antes de activar `pre` en T-5), sin duplicar cobros existentes.
4. Para `equal` y `rotation`, envía recordatorios `pre` (4-5 días antes, solo `equal`), `due` (día de corte) y `overdue` (5+ días vencido).
5. Genera mensaje natural con Groq (`openai/gpt-oss-20b`, con fallback determinístico si Groq falla), adjunta enlace `/pagar/:token`, llave Bre-B y QR de `user_settings`.
6. Envía via Resend desde `recordatorios@strimoapp.site` validando respuesta HTTP y actualizando `last_reminder_at` / `last_reminder_type`.

**Endpoint:** POST con body `{ member_id?, charge_id? }`

## Funcionalidades Principales

1. **Dashboard:** Generar cobros mensuales, ver pendientes agrupados por miembro, marcar pagos
2. **Recordatorios IA:** Mensajes personalizados con Groq para WhatsApp individual o grupal
3. **Email automático:** Edge Function envía recordatorios T-5, T0, T+5 días
4. **Gestión de slots:** Control de cuántos miembros puede tener cada plataforma
5. **Reordenamiento de rotación:** UI con flechas para cambiar orden de pago
6. **Historial de pagos:** Registro completo con método y notas

## Deployment

El proyecto está configurado para deployment en **Vercel**:
- Archivo `vercel.json` con rewrites para SPA y cabeceras de seguridad (`Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`)
- Build command: `npm run build`
- Output directory: `dist`

## Endurecimiento de Seguridad

- **Storage (`payment-qr`):** Bucket restringido a `2 MB` y MIME `image/jpeg`, `image/png`, `image/webp`; validación previa en `src/hooks/useUserSettings.ts`.
- **Idempotencia y concurrencia (`payment_proofs`):** Índice único parcial `uniq_pending_proof_per_link`; `submit-payment-proof` valida `payment_links` primero, acota `idempotency_keys` a `submit-payment-proof:${link.id}` y mapea `23505` a HTTP `409`.
- **Fail-closed y límites en Edge Functions:** `process-reminders` responde `404` ante `manualChargeId` inválido; `ai-onboarding` incluye regla anti-prompt-injection y límites de salida (`50` miembros, `20` plataformas).

## Idioma

La UI está completamente en español. Mantener todos los textos, toasts y mensajes en español.

## Autor

Desarrollado por **csabogal**
