# AttendEase

College attendance monitoring and early-warning system built as a monorepo with a NestJS + Prisma backend and a Nuxt 4 frontend.

## Monorepo Layout

```text
AttendEase/
├── attendease-backend/     # NestJS 12 REST API + Prisma + PostgreSQL (port 3001)
├── AttendEaseFrontEnd/     # Nuxt 4 + Vue 3 Student & Teacher portals (port 3000)
├── .gitignore
├── AGENTS.md
└── README.md
```

## Prerequisites

- **Node.js** 20+ and **npm**
- **PostgreSQL** 15+ running locally (or reachable via `DATABASE_URL`)

## 1. Environment Setup

Copy the example environment files in both projects and fill in your local values:

```powershell
Copy-Item attendease-backend/.env.example attendease-backend/.env
Copy-Item AttendEaseFrontEnd/.env.example AttendEaseFrontEnd/.env
```

- **`attendease-backend/.env`:** Set `DATABASE_URL` to your PostgreSQL instance and `JWT_SECRET` to a random secret string.
- **`AttendEaseFrontEnd/.env`:** Keep `NUXT_PUBLIC_API_BASE=http://localhost:3001/api`. After running the backend seed below, paste the printed dev tokens into `NUXT_PUBLIC_DEV_STUDENT_TOKEN` and `NUXT_PUBLIC_DEV_TEACHER_TOKEN`.

## 2. Database Migration & Seed (`attendease-backend`)

```powershell
cd attendease-backend
npm install
npx prisma migrate dev
npx prisma generate
npx tsx prisma/seed.ts
```

> The seed script creates sample faculty (`Prof. Elena Cruz`), students (`Maria Santos`, `Joshua Reyes`, `Carlo Mendoza`), BSIT 2A subjects, September 2026 class sessions, and prints ready-to-use Teacher and Student Bearer JWT tokens for local testing.

## 3. Running Both Servers

**Backend (port `3001`):**

```powershell
cd attendease-backend
npm run start:dev
```

API base URL: `http://localhost:3001/api`

**Frontend (port `3000`):**

```powershell
cd AttendEaseFrontEnd
npm install
npm run dev
```

App URL: `http://localhost:3000` (Student Portal at `/student`, Teacher Portal at `/teacher`).
