# AGENTS.md

Guidelines for AI agents and contributors working in the AttendEase monorepo.

## Monorepo Structure

- `attendease-backend/` — NestJS 12 REST API (ESM, TypeScript, Prisma ORM, PostgreSQL)
  - `prisma/schema.prisma` — 14-table database schema
  - `prisma/seed.ts` — Development seed data + JWT token generator
  - `src/auth/` — JWT Passport strategy, `JwtAuthGuard`, `RolesGuard`
  - `src/modules/student-backend/` — Student dashboard, attendance, calendar, early warnings
  - `src/modules/teacher-backend/` — Teacher dashboard, subjects, attendance, calendar, early warnings
- `AttendEaseFrontEnd/` — Nuxt 4 + Vue 3 frontend
  - `app/composables/useApi.ts` — `$fetch` wrapper using `runtimeConfig.public.apiBase` and role-scoped Bearer tokens
  - `app/types/` — TypeScript interfaces mirroring backend response payloads (`student.ts`, `teacher.ts`)
  - `app/layouts/` — `student.vue` and `teacher.vue` portal shells
  - `app/pages/student/` & `app/pages/teacher/` — Portal views

## API Base & Port Conventions

- **Backend server:** `http://localhost:3001` with global prefix `/api` → **`http://localhost:3001/api`**
- **Frontend server:** `http://localhost:3000` (configured via `FRONTEND_URL` for backend CORS)
- **Authentication:** All `/student/*` and `/teacher/*` routes require `Authorization: Bearer <token>`. During dev (before login UI is built), `useApi.ts` attaches `NUXT_PUBLIC_DEV_STUDENT_TOKEN` for `/student/*` and `NUXT_PUBLIC_DEV_TEACHER_TOKEN` for `/teacher/*`.
- **Payload shapes:** Always inspect actual NestJS controller/service return statements (not only `*.interface.ts` files). For example, teacher subject/student list endpoints return `{ assignedSubjects: [...] }` and `{ students: [...] }`, while student subject endpoints return bare arrays.

## Strict Database Schema Rule

- **Do NOT modify the 14-table Prisma schema (`attendease-backend/prisma/schema.prisma`) or create/alter migrations without explicitly asking the user first.**

## Secrets & Repo Hygiene

- Never commit `.env` files, real database credentials, `JWT_SECRET`, or live Bearer tokens. Only update `.env.example` templates with placeholder values.

## Build & Typecheck Verification Commands

Run these after making changes in the corresponding workspace:

- **NestJS backend (`attendease-backend/`):**
  ```powershell
  npm run build
  ```
- **Nuxt frontend (`AttendEaseFrontEnd/`):**
  ```powershell
  npx nuxt prepare
  tsc --noEmit -p .nuxt/tsconfig.app.json
  npm run build
  ```
  *(If `typescript` is not installed globally or in `AttendEaseFrontEnd`, invoke `..\attendease-backend\node_modules\.bin\tsc.cmd --noEmit -p .nuxt/tsconfig.app.json`.)*
