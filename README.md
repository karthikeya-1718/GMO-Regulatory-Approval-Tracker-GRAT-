# BioTrack - GMO Regulatory Compliance Platform

BioTrack is a full-stack regulatory operations dashboard for GMO approval workflows in India. It models the lifecycle from Draft to RCGM, GEAC, FSSAI, and final approval, with role-aware views for companies, regulatory officers, and admins.

## Stack

- Frontend: React, Vite, Tailwind CSS, Recharts
- Backend: Node.js, Express
- Database/Auth/Storage target: Supabase
- AI/OCR target: Claude API
- PDF target: jsPDF

## Quick Start

```bash
npm install
npm run dev
```

Frontend: http://localhost:5173  
Backend API: http://localhost:8090

The app ships with mock data so the dashboard, role switcher, approval actions, compliance scoring, document OCR panels, and analytics work without external keys.

## Environment

Copy `.env.example` to `.env` and fill in values when connecting real services.

## Project Layout

```text
client/       React app
server/       Express API and mock compliance services
supabase/     PostgreSQL schema for Supabase
```

## Demo Roles

- Company User: tracks submissions, uploads documents, downloads audit reports
- Regulatory Officer: reviews queue for RCGM, GEAC, or FSSAI
- Admin: manages rules, users, and system analytics
