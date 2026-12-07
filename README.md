<p align="center">
  <img src="public/img/strimo-wordmark-light.png" alt="Strimo" height="56" />
</p>

# Strimo (`v2.2.0`)

SaaS multi-tenant para gestionar suscripciones compartidas (Netflix, Spotify, HBO MAX, Prime Video, etc.) con división equitativa o por rotación, cobros automáticos en COP, pagos inmediatos con **Bre-B + QR**, recordatorios adaptativos con **IA (Groq)** y notificaciones por **Resend** y **WhatsApp**.

> [!NOTE]
> Diseñado con enfoque **Mobile-First**, tema dual **Light / Dark** (View Transitions API), PWA instalable en móvil y aislamiento estricto multi-tenant (`auth.uid() = user_id`) en Supabase. Consulta el historial de cambios en [CHANGELOG.md](CHANGELOG.md).

---

## Características Principales

- **Onboarding rápido con IA (`Configurar con IA`):** Describe tus plataformas y amigos en texto libre y Strimo crea miembros, plataformas y cuotas en 1 clic.
- **Estrategias de cobro en COP:**
  - **Equitativa:** divide el costo redondeando hacia arriba al múltiplo de `$100` COP más cercano.
  - **Rotativa:** asigna el cobro total a un miembro por mes según `rotation_order` (con reordenamiento en UI).
- **Cobros y recordatorios automáticos:**
  - Generación mensual idempotente desde el Dashboard o vía cron (`rotation` el día 7 y `equal` 5 días antes de activar recordatorios).
  - **Tono inteligente con IA (`openai/gpt-oss-20b` vía Groq):** adapta la redacción en correos y WhatsApp según la puntualidad histórica de cada miembro.
  - Correos transaccionales estilo recibo vía **Resend** (`recordatorios@strimoapp.site`) y mensajes formateados para **WhatsApp** (individual y grupal).
- **Página pública de pago (`/pagar/:token`):**
  - Muestra desglose, **ahorro mensual** del miembro, copia en 1 toque de llave **Bre-B** y monto exacto, **código QR**, e historial de **pagos anteriores**.
  - Confirmación en 1 toque (**"Ya pagué"**) con chips de medio (`Nequi`, `Bancolombia`, `Daviplata`, `Nu`, `Otro`), captura opcional y aviso automático por correo al administrador.
- **Conciliación, historial e idempotencia:**
  - Bandeja **"Pagos por verificar"** en el Dashboard para aprobar o rechazar reportes en 1 clic.
  - Historial completo filtrable por miembro, plataforma y período.
  - Protección con **`Idempotency-Key` + SHA-256 `request_hash`** contra clics duplicados o reintentos de red.

---

## Capturas de Pantalla

### Dashboard principal (KPIs, cobros y recaudo)
![Dashboard principal](docs/screenshots/dashboard-desktop.png)

### Onboarding rápido con IA
![Onboarding rápido con IA](docs/screenshots/onboarding-ia.png)

### Página pública de pago móvil (`/pagar/:token`)
![Página pública de pago móvil](docs/screenshots/paypage-mobile.jpeg)

### Correo transaccional con Bre-B y QR
![Correo transaccional con Bre-B y QR](docs/screenshots/email-recibo.png)

### Resumen grupal e individual por WhatsApp
![Resumen grupal e individual por WhatsApp](docs/screenshots/whatsapp-cobros.png)

---

## Stack Tecnológico

| Categoría | Tecnología | Versión | Uso |
|-----------|------------|---------|-----|
| **Frontend** | React + TypeScript | `19.2.0` / `5.9.3` | UI tipada con strict mode |
| **Bundler** | Vite | `7.2.4` | Dev server, preview y code splitting |
| **Estilos** | Tailwind CSS | `4.1.18` | Diseño responsive + Dark/Light |
| **Estado** | TanStack React Query | `5.90.17` | Caché y sincronización de servidor |
| **Animaciones** | Framer Motion | `12.26.2` | Transiciones suaves y modales |
| **Backend / DB** | Supabase | `2.90.1` | PostgreSQL, RLS, Auth, Storage y Edge Functions |
| **IA** | Groq REST API | `openai/gpt-oss-20b` | Onboarding, tono adaptativo y copy |
| **Email** | Resend API | - | Recordatorios y alertas de pago reportado |
| **Testing** | Vitest | `3.2.4` | Pruebas unitarias (`money`, `rotation`, `idempotency`) |

---

## Instalación y Puesta en Marcha

### 1. Requisitos previos
- **Node.js** 18+ y **npm** 9+
- Proyecto en [Supabase](https://supabase.com)
- API Key de [Groq](https://console.groq.com/keys) y de [Resend](https://resend.com/api-keys)

### 2. Clonar e instalar dependencias

```bash
git clone https://github.com/tu-usuario/strimo.git
cd Strimo
npm install
```

### 3. Base de datos y Edge Functions (Supabase)
1. Aplica en orden las migraciones SQL ubicadas en `supabase/migrations/`:
   - `20261204_01_multi_tenant_rls_settings_payment_links.sql`
   - `20261204_02_round_cop_amounts_to_100.sql`
   - `20261205_01_public_payment_history.sql`
   - `20261205_02_payment_proofs_and_savings.sql`
   - `20261205_03_idempotency_keys.sql`
   - `20261207_01_security_hardening.sql`
2. Despliega las 4 Edge Functions de `supabase/functions/`:
   - `process-reminders`
   - `generate-group-reminder`
   - `submit-payment-proof`
   - `ai-onboarding`
3. Configura los Secrets en **Supabase Dashboard > Edge Functions > Secrets**:
   - `GROQ_API_KEY`
   - `RESEND_API_KEY`
   - `CRON_SECRET`
   - `APP_BASE_URL` (por ejemplo `https://strimoapp.site`)

> [!IMPORTANT]
> Nunca expongas `GROQ_API_KEY`, `RESEND_API_KEY`, `CRON_SECRET` ni `SUPABASE_SERVICE_ROLE_KEY` en el archivo `.env.local` del frontend.

### 4. Variables de entorno locales (`.env.local`)

```env
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

### 5. Comandos disponibles

| Comando | Descripción |
|---------|-------------|
| `npm run dev` | Servidor de desarrollo Vite (`http://localhost:5173`, accesible en red local) |
| `npm run test` | Ejecuta la suite de pruebas unitarias con Vitest |
| `npm run lint` | Ejecuta ESLint sobre todo el proyecto |
| `npm run build` | Compila TypeScript y genera el bundle de producción en `dist/` |
| `npm run preview` | Sirve localmente el build compilado |

---

## Estructura del Proyecto

```text
Strimo/
├── public/
│   ├── img/                       # Logos (isotipo, wordmarks) y máscara naruto4.png
│   └── manifest.webmanifest       # Configuración PWA instalable
├── src/
│   ├── components/
│   │   ├── ui/                    # Button, Input, Modal, ConfirmDialog, BrandSplash, Skeleton, ThemeToggle
│   │   ├── forms/                 # MemberForm, PlatformForm
│   │   ├── OnboardingAIModal.tsx  # Configuración rápida por texto con IA
│   │   ├── PaymentHistoryModal.tsx# Historial completo con búsqueda y filtro por período
│   │   ├── ChargeSelectionModal.tsx
│   │   ├── GenerateChargesModal.tsx
│   │   ├── PlatformMembersModal.tsx
│   │   ├── ProtectedRoute.tsx
│   │   └── Layout.tsx
│   ├── pages/                     # Login, Dashboard, Members, Platforms, Settings, PayPage (lazy)
│   ├── lib/                       # supabase, money, rotation, billing, paymentLinks, idempotency, whatsappTemplate
│   ├── hooks/                     # useAuth, useTheme, useUserSettings
│   └── providers/                 # AuthProvider
├── supabase/
│   ├── migrations/                # Esquema multi-tenant, pagos públicos, comprobantes e idempotencia
│   └── functions/                 # process-reminders, generate-group-reminder, submit-payment-proof, ai-onboarding
├── docs/                          # Brand kit, manuales y capturas (docs/screenshots/)
├── CLAUDE.md                      # Guía técnica para agentes y desarrolladores
└── vercel.json                    # Rewrites SPA y cabeceras de seguridad (CSP) para Vercel
```

---

## Autor

Desarrollado por **csabogal**
