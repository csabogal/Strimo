# Graph Report - Strimo  (2026-12-04)

## Corpus Check
- Corpus is ~17,176 words - fits in a single context window. You may not need a graph.

## Summary
- 237 nodes · 399 edges · 17 communities (11 shown, 6 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 8 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Componentes UI y Modales
- Configuración ESLint y DevDeps
- Arquitectura, Cobros y Agentes
- TypeScript App Config
- TypeScript Node Config
- Dependencias Runtime Frontend
- Routing y Layout Principal
- Edge Function process-reminders
- Sistema de Diseño RicoUI
- Scripts NPM del Proyecto
- Configuración Deploy Vercel
- TypeScript Root Config
- Assets e Identidad Vite
- Assets e Identidad React
- Autenticación AuthProvider

## God Nodes (most connected - your core abstractions)
1. `compilerOptions` - 20 edges
2. `compilerOptions` - 18 edges
3. `Button` - 15 edges
4. `react` - 13 edges
5. `lucide-react` - 10 edges
6. `sonner` - 9 edges
7. `App()` - 9 edges
8. `supabase` - 8 edges
9. `@tanstack/react-query` - 7 edges
10. `Input` - 7 edges

## Surprising Connections (you probably didn't know these)
- `Agente Backend (Strimo)` --conceptually_related_to--> `Supabase (PostgreSQL + Auth + Edge Functions)`  [INFERRED]
  .opencode/agents/backend.md → ARCHITECTURE.md
- `Agente Backend (Strimo)` --references--> `Edge Function: process-reminders`  [EXTRACTED]
  .opencode/agents/backend.md → ARCHITECTURE.md
- `Agente Backend (Strimo)` --references--> `CLAUDE.md Repository Guide`  [EXTRACTED]
  .opencode/agents/backend.md → CLAUDE.md
- `Agente Frontend (Strimo)` --references--> `CLAUDE.md Repository Guide`  [EXTRACTED]
  .opencode/agents/frontend.md → CLAUDE.md
- `Agente QA (Strimo)` --references--> `CLAUDE.md Repository Guide`  [EXTRACTED]
  .opencode/agents/qa.md → CLAUDE.md

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Strimo Core Relational Data Model** — architecture_table_members, architecture_table_platforms, architecture_table_member_subscriptions, architecture_table_charges, architecture_table_payment_history [EXTRACTED 1.00]
- **Automated AI Email Reminder Pipeline** — architecture_process_reminders_edge_function, architecture_groq_ai, architecture_resend_email, architecture_table_charges [EXTRACTED 1.00]
- **Strimo OpenCode Level-2 Agent Team** — _opencode_agents_backend_agent, _opencode_agents_frontend_agent, _opencode_agents_qa_agent [INFERRED 0.95]

## Communities (17 total, 6 thin omitted)

### Community 0 - "Componentes UI y Modales"
Cohesion: 0.10
Nodes (37): @tanstack/react-query@^5.90.17, lucide-react, react, sonner, tailwind-merge, @tanstack/react-query, Charge, ChargeSelectionModal() (+29 more)

### Community 1 - "Configuración ESLint y DevDeps"
Cohesion: 0.08
Nodes (37): devDependencies, autoprefixer@^10.4.23, eslint@^9.39.1, @eslint/js@^9.39.1, eslint-plugin-react-hooks@^7.0.1, eslint-plugin-react-refresh@^0.4.24, globals@^16.5.0, postcss@^8.5.6 (+29 more)

### Community 2 - "Arquitectura, Cobros y Agentes"
Cohesion: 0.08
Nodes (22): Agente Backend (Strimo), Agente Frontend (Strimo), Agente QA (Strimo), Comando /backend, Comando /frontend, Comando /qa, Groq API (LLaMA 3.3-70B), Edge Function: process-reminders (+14 more)

### Community 3 - "TypeScript App Config"
Cohesion: 0.09
Nodes (21): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, jsx, lib, module, moduleDetection, moduleResolution (+13 more)

### Community 4 - "TypeScript Node Config"
Cohesion: 0.10
Nodes (19): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, lib, module, moduleDetection, moduleResolution, noEmit (+11 more)

### Community 5 - "Dependencias Runtime Frontend"
Cohesion: 0.11
Nodes (19): dependencies, clsx@^2.1.1, date-fns@^4.1.0, framer-motion@^12.26.2, groq-sdk@^0.37.0, lucide-react@^0.562.0, react@^19.2.0, react-dom@^19.2.0 (+11 more)

### Community 6 - "Routing y Layout Principal"
Cohesion: 0.19
Nodes (13): react-router-dom@^7.12.0, react-router-dom, App(), queryClient, Layout(), MobileNavItem(), SidebarItem(), ProtectedRoute() (+5 more)

### Community 7 - "Edge Function process-reminders"
Cohesion: 0.22
Nodes (8): corsHeaders, formatCurrency(), generatePremiumEmail(), GROQ_API_KEY, GroupedCharges, RESEND_API_KEY, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL

### Community 8 - "Sistema de Diseño RicoUI"
Cohesion: 0.33
Nodes (6): COP Currency Format (Intl.NumberFormat es-CO), Semantic Color Tokens, UI Component Recipes (Button, Glass Card, Badge), Strimo Design System Showcase HTML, Strimo Design System (RicoUI / DTCG), Typography Scale & Monospace Numbers

### Community 9 - "Scripts NPM del Proyecto"
Cohesion: 0.40
Nodes (5): scripts, build, dev, lint, preview

### Community 10 - "Configuración Deploy Vercel"
Cohesion: 0.40
Nodes (4): buildCommand, framework, outputDirectory, rewrites

## Knowledge Gaps
- **17 isolated node(s):** `Comando /backend`, `Comando /frontend`, `Comando /qa`, `Table: payment_history`, `Resend Transactional Email` (+12 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 106 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **6 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `Componentes UI y Modales` to `Configuración ESLint y DevDeps`, `Dependencias Runtime Frontend`, `Routing y Layout Principal`?**
  _High betweenness centrality (0.038) - this node is a cross-community bridge._
- **What connects `Comando /backend`, `Comando /frontend`, `Comando /qa` to the rest of the system?**
  _17 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Componentes UI y Modales` be split into smaller, more focused modules?**
  _Cohesion score 0.10256410256410256 - nodes in this community are weakly interconnected._
- **Why does `lucide-react` connect `Componentes UI y Modales` to `Configuración ESLint y DevDeps`, `Dependencias Runtime Frontend`, `Routing y Layout Principal`?**
  _High betweenness centrality (0.024) - this node is a cross-community bridge._
- **Should `Configuración ESLint y DevDeps` be split into smaller, more focused modules?**
  _Cohesion score 0.0782051282051282 - nodes in this community are weakly interconnected._
- **Should `Arquitectura, Cobros y Agentes` be split into smaller, more focused modules?**
  _Cohesion score 0.07977207977207977 - nodes in this community are weakly interconnected._
- **Should `TypeScript App Config` be split into smaller, more focused modules?**
  _Cohesion score 0.09090909090909091 - nodes in this community are weakly interconnected._