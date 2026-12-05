# Graph Report - Strimo  (2026-12-04)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 270 nodes · 434 edges · 18 communities (11 shown, 7 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 8 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `98c8b887`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Configuración ESLint y DevDeps
- Componentes UI y Formularios
- Arquitectura, Cobros y Agentes
- Routing, Layout y Miembros
- Dashboard, Cobros y WhatsApp
- TypeScript App Config
- TypeScript Node Config
- Dependencias Runtime Frontend
- Gestión de Plataformas y Cupos
- Edge Function process-reminders
- Sistema de Diseño RicoUI
- Configuración Deploy Vercel
- TypeScript Root Config
- Assets e Identidad Vite
- Assets e Identidad React
- Autenticación AuthProvider

## God Nodes (most connected - your core abstractions)
1. `compilerOptions` - 20 edges
2. `compilerOptions` - 18 edges
3. `Platforms()` - 15 edges
4. `Button` - 15 edges
5. `Dashboard()` - 14 edges
6. `react` - 13 edges
7. `Members()` - 11 edges
8. `lucide-react` - 10 edges
9. `App()` - 9 edges
10. `sonner` - 9 edges

## Surprising Connections (you probably didn't know these)
- `Agente Backend (Strimo)` --conceptually_related_to--> `Supabase (PostgreSQL + Auth + Edge Functions)`  [INFERRED]
  .opencode/agents/backend.md → ARCHITECTURE.md
- `Agente Backend (Strimo)` --references--> `Edge Function: process-reminders`  [EXTRACTED]
  .opencode/agents/backend.md → ARCHITECTURE.md
- `index.html SPA Entrypoint` --implements--> `Strimo SaaS`  [INFERRED]
  index.html → ARCHITECTURE.md
- `Strimo README` --references--> `Strimo SaaS`  [INFERRED]
  README.md → ARCHITECTURE.md
- `COP Currency Format (Intl.NumberFormat es-CO)` --semantically_similar_to--> `Typography Scale & Monospace Numbers`  [INFERRED] [semantically similar]
  CLAUDE.md → DESIGN.md

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Automated AI Email Reminder Pipeline** — architecture_process_reminders_edge_function, architecture_groq_ai, architecture_resend_email, architecture_table_charges [EXTRACTED 1.00]
- **Strimo Core Relational Data Model** — architecture_table_members, architecture_table_platforms, architecture_table_member_subscriptions, architecture_table_charges, architecture_table_payment_history [EXTRACTED 1.00]
- **Strimo OpenCode Level-2 Agent Team** — _opencode_agents_backend_agent, _opencode_agents_frontend_agent, _opencode_agents_qa_agent [INFERRED 0.95]

## Communities (18 total, 7 thin omitted)

### Community 0 - "Configuración ESLint y DevDeps"
Cohesion: 0.07
Nodes (42): devDependencies, autoprefixer@^10.4.23, eslint@^9.39.1, @eslint/js@^9.39.1, eslint-plugin-react-hooks@^7.0.1, eslint-plugin-react-refresh@^0.4.24, globals@^16.5.0, postcss@^8.5.6 (+34 more)

### Community 1 - "Componentes UI y Formularios"
Cohesion: 0.12
Nodes (29): lucide-react, react, react-hook-form, sonner, @tanstack/react-query, Member, MemberForm(), MemberFormProps (+21 more)

### Community 2 - "Arquitectura, Cobros y Agentes"
Cohesion: 0.08
Nodes (22): Agente Backend (Strimo), Agente Frontend (Strimo), Agente QA (Strimo), Comando /backend, Comando /frontend, Comando /qa, Groq API (LLaMA 3.3-70B), Edge Function: process-reminders (+14 more)

### Community 3 - "Routing, Layout y Miembros"
Cohesion: 0.12
Nodes (13): react-router-dom@^7.12.0, react-router-dom, App(), queryClient, Layout(), MobileNavItem(), SidebarItem(), ProtectedRoute() (+5 more)

### Community 4 - "Dashboard, Cobros y WhatsApp"
Cohesion: 0.09
Nodes (12): date-fns@^4.1.0, date-fns, Charge, ChargeSelectionModal(), ChargeSelectionModalProps, generateWhatsAppMessage(), Dashboard(), formatCurrency() (+4 more)

### Community 5 - "TypeScript App Config"
Cohesion: 0.09
Nodes (21): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, jsx, lib, module, moduleDetection, moduleResolution (+13 more)

### Community 6 - "TypeScript Node Config"
Cohesion: 0.10
Nodes (19): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, lib, module, moduleDetection, moduleResolution, noEmit (+11 more)

### Community 7 - "Dependencias Runtime Frontend"
Cohesion: 0.11
Nodes (18): dependencies, clsx@^2.1.1, framer-motion@^12.26.2, groq-sdk@^0.37.0, lucide-react@^0.562.0, react@^19.2.0, react-dom@^19.2.0, react-hook-form@^7.71.1 (+10 more)

### Community 9 - "Edge Function process-reminders"
Cohesion: 0.22
Nodes (8): corsHeaders, formatCurrency(), generatePremiumEmail(), GROQ_API_KEY, GroupedCharges, RESEND_API_KEY, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL

### Community 10 - "Sistema de Diseño RicoUI"
Cohesion: 0.33
Nodes (6): COP Currency Format (Intl.NumberFormat es-CO), Semantic Color Tokens, UI Component Recipes (Button, Glass Card, Badge), Strimo Design System Showcase HTML, Strimo Design System (RicoUI / DTCG), Typography Scale & Monospace Numbers

### Community 11 - "Configuración Deploy Vercel"
Cohesion: 0.40
Nodes (4): buildCommand, framework, outputDirectory, rewrites

## Knowledge Gaps
- **17 isolated node(s):** `Resend Transactional Email`, `Table: payment_history`, `Vercel Static SPA Deployment`, `WhatsApp Direct Links`, `COP Currency Format (Intl.NumberFormat es-CO)` (+12 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 133 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **7 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Dashboard()` connect `Dashboard, Cobros y WhatsApp` to `Componentes UI y Formularios`, `Routing, Layout y Miembros`?**
  _High betweenness centrality (0.043) - this node is a cross-community bridge._
- **What connects `Resend Transactional Email`, `Table: payment_history`, `Vercel Static SPA Deployment` to the rest of the system?**
  _17 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Configuración ESLint y DevDeps` be split into smaller, more focused modules?**
  _Cohesion score 0.06666666666666667 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Componentes UI y Formularios` to `Configuración ESLint y DevDeps`, `Routing, Layout y Miembros`, `Dashboard, Cobros y WhatsApp`, `Dependencias Runtime Frontend`?**
  _High betweenness centrality (0.040) - this node is a cross-community bridge._
- **Should `Componentes UI y Formularios` be split into smaller, more focused modules?**
  _Cohesion score 0.12403100775193798 - nodes in this community are weakly interconnected._
- **Why does `Platforms()` connect `Gestión de Plataformas y Cupos` to `Componentes UI y Formularios`, `Routing, Layout y Miembros`?**
  _High betweenness centrality (0.038) - this node is a cross-community bridge._
- **Should `Arquitectura, Cobros y Agentes` be split into smaller, more focused modules?**
  _Cohesion score 0.07977207977207977 - nodes in this community are weakly interconnected._