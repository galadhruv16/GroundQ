# GroundQ

GroundQ is a role-neutral platform for generating configurable, higher-order questions grounded in user-provided digital study resources (PDF, DOCX, PPTX).

## Architecture

- **Frontend (`apps/web`)**: React 18, TypeScript, Vite, Tailwind CSS, React Router, custom SVG icon library
- **Backend (`apps/api`)**: Node.js 22+, TypeScript (ESM), Express modular monolith under `/api/v1`
- **Shared Contracts (`packages/contracts`)**: Shared Zod schemas and TypeScript DTOs (`@groundq/contracts`)
- **Database & Auth (`supabase/`)**: Supabase PostgreSQL, Auth, Storage, and `pgvector` (768-dim HNSW index + `match_resource_chunks` RPC across 8 versioned migrations)
- **AI Inference & Embeddings**:
  - **Local Ollama (Default)**: `mistral:latest` / `phi3:latest` for generation and `nomic-embed-text:latest` (768-dim) for all chunk & duplicate embeddings
  - **Optional Cloud Providers**: Google Gemini (`gemini-flash-lite-latest`, `gemini-flash-latest`) and Groq (`llama-3.3-70b-versatile`), selectable per topic-inference or generation run
- **Monorepo**: `pnpm` workspaces

### Implemented Workflows

- Project workspace management (create, rename, archive-first soft delete)
- Digital document ingestion (selectable PDF, DOCX, PPTX), chunking, local Ollama vector embedding, and Previous Year Question (PYQ) pattern analysis
- Two-level curriculum topic hierarchy (modules & subtopics), LLM topic inference, reordering, and chunk evidence inspection
- Controllable generation studio (presets, blueprints, Bloom L1–L6, difficulty, format, style distributions, proportional stratum + `pgvector` RAG retrieval, and LCG-balanced MCQ shuffling)
- Multi-gate question validation (`GROUNDING`, `BLOOM_ALIGNMENT`, `STYLE_ALIGNMENT`, `STRUCTURAL`, `MCQ_VALIDITY`, `DUPLICATE`), immutable question versioning, manual editing, targeted/bulk regeneration, and revalidation
- Export Studio (Print/PDF, Word `.doc`, IMS QTI 1.2 XML, JSON, Variant B shuffle) and Practice Studio (interactive timed/study mock sessions)

> Note: Image files and scanned/non-selectable PDFs are explicitly rejected because GroundQ does not run OCR.

## Setup

Prerequisites: **Node.js >= 22**, **pnpm 9.x** (via Corepack), **Ollama** (`ollama pull mistral:latest` and `ollama pull nomic-embed-text:latest`), and a **Supabase** project with migrations from `supabase/migrations/` applied.

```bash
corepack enable
pnpm install
copy .env.example .env
copy apps\api\.env.example apps\api\.env
copy apps\web\.env.example apps\web\.env.local
```

Fill in `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and backend-only `SUPABASE_SERVICE_ROLE_KEY` (required for background ingestion and generation persistence), plus optional `GEMINI_API_KEY` / `GROQ_API_KEY`. Never expose `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_SECRET_KEY` to `apps/web`.

The Stitch MCP integration reads `STITCH_API_KEY` from the local `.env` file through `.vscode/mcp.json`. Keep the real value only in `.env`; commit only `.env.example` and the key-free MCP configuration.

## Run locally (Single Command)

From the root directory (`QuestionGeneration`):

```bash
npm start
```

This single command checks ports `3001` and `5173` (IPv4 & IPv6), verifies/starts local Ollama on `11434`, compiles `@groundq/contracts`, and starts both the Express API (`http://localhost:3001`) and Vite frontend (`http://localhost:5173`) together with clean `Ctrl+C` shutdown. Pass `-- --open` (`npm start -- --open`) to also launch your default browser automatically.

You can also run:

```bash
corepack pnpm dev
```

If Corepack is unavailable in your shell, use the pinned package manager through npm:

```bash
npx --yes pnpm@9.15.5 dev
```

Database schema and RLS policies are managed through versioned SQL migrations under `supabase/migrations/`.

## Verification

```bash
corepack pnpm lint
corepack pnpm format:check
corepack pnpm typecheck
corepack pnpm test
corepack pnpm build
corepack pnpm test:e2e
```

## Documentation

The specifications, ADRs, and implementation history are in `docs/` (local/gitignored). Start with `docs/index.md` and read `docs/LOG.md` before making changes.
