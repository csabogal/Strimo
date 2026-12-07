# Registro de Cambios (Changelog) - Strimo

Todas las modificaciones notables de este proyecto estarán documentadas en este archivo.

El formato está basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.0.0/).

## [2.2.0] - 2026-12-05

### Añadido (Added)
- **Seguridad Multi-Tenant (RLS):** Aislamiento estricto por usuario (`auth.uid() = user_id`) en tablas y almacenamiento de Supabase.
- **Onboarding rápido con IA (`ai-onboarding`):** Edge Function con Groq (`openai/gpt-oss-20b`) que convierte texto libre en miembros, plataformas y cuotas en un clic.
- **Página pública de pago (`/pagar/:token`) y comprobantes (`submit-payment-proof`):** Desglose en COP, ahorro mensual del miembro, copia en un toque de llave Bre-B y monto exacto, código QR, historial de pagos y confirmación "Ya pagué" con aviso automático por correo al administrador.
- **Idempotencia en cobros y reportes (`idempotency_keys`):** Control con `Idempotency-Key` y firma `SHA-256` (`request_hash`) para evitar duplicados ante reintentos de red.
- **Correos transaccionales estilo recibo (Resend):** Recordatorios `pre`, `due`, `overdue` y `rotation_day7` desde `recordatorios@strimoapp.site` con Bre-B y QR integrados.
- **Diseño y UX (`DESIGN.md` + Theme Toggle API):** Tema dual Light/Dark con View Transitions API, `Plus Jakarta Sans` + `JetBrains Mono` (`tabular-nums`) y firma de desarrollador.
- **Pruebas unitarias con Vitest:** Suite automatizada cubriendo `money`, `rotation` e `idempotency`.

### Optimizado (Performance & SEO)
- Ajustes de rendimiento, metadatos SEO y estructura de despliegue en Vercel (`vercel.json`).

### Seguridad (Security — 2026-12-07)
- **Hardening de Storage y DB (`20261207_01_security_hardening.sql`):** Restricción del bucket `payment-qr` a `2 MB` y tipos MIME `image/jpeg`, `image/png`, `image/webp`; índice único parcial `uniq_pending_proof_per_link` en `payment_proofs` para impedir comprobantes duplicados en estado `pending_review`.
- **Edge Functions endurecidas:**
  - `submit-payment-proof` (v4): valida `payment_links` antes de consultar idempotencia, acota `idempotency_keys` por enlace (`submit-payment-proof:${link.id}`) y responde `409` ante conflicto `23505`.
  - `process-reminders` (v33): respuesta fail-closed `404` cuando `manualChargeId` no corresponde a ningún cobro accesible.
  - `ai-onboarding` (v2): regla anti-prompt-injection y límites de salida (`50` miembros, `20` plataformas).
- **Cliente, dependencias y cabeceras HTTP:** Validación previa de MIME y `2 MB` en `useUserSettings.ts`, actualización de `react-router-dom` y cabecera `Content-Security-Policy` en `vercel.json`.

## [2.1.0] - 2026-09-03

### Añadido (Added)
- **Recordatorios adaptativos con Groq AI:** Mensajes personalizados por WhatsApp y correo según la puntualidad histórica de cada miembro.
- **Modales de gestión:** Selección de plataformas pagadas, historial completo filtrable y recordatorios grupales/individuales por WhatsApp.
- **Dominio y despliegue en producción:** Envío de correos con `strimoapp.site` y configuración de despliegue en Vercel.

### Optimizado (UI/UX)
- Rediseño **Mobile-First** del layout (sidebar en escritorio y barra de navegación inferior en móvil).

## [2.0.0] - 2026-01-14

### Añadido (Added)
- **Versión base de Strimo 2.0:** Aplicación SPA en React 19, TypeScript, Vite y Tailwind CSS 4 con Supabase y TanStack React Query.
- **Estrategias de cobro:** División equitativa (redondeo a múltiplos de `$100` COP) y rotación mensual configurable.
- **Gestión integral:** CRUD de miembros, plataformas, cobros mensuales e historial de pagos.
