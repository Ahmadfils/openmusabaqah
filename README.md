# OpenMusabaqa – Quran Competition Platform

<p align="center">
  <img src="public/icons/openMusabaqa-logo.svg" alt="OpenMusabaqa Logo" width="140" height="140" />
</p>

<p align="center">
  <strong>An open-source, high-performance, real-time platform for organizing, managing, and judging Quran competitions worldwide.</strong>
</p>

<p align="center">
  <a href="#features">Features</a> •
  <a href="#architecture">Architecture</a> •
  <a href="#auth-flow--governance">Auth Flow</a> •
  <a href="#tech-stack">Tech Stack</a> •
  <a href="#getting-started">Getting Started</a> 
</p>

---

## Overview

**OpenMusabaqa** is an all-in-one ecosystem designed for Quran competition organizers, scholars, judges, contestants, and audiences. Built with a signature turquoise and gold aesthetic inspired by Islamic calligraphy and geometric art, the platform combines a public-facing discovery portal, a dynamic Content Management System (CMS), real-time synchronization between judges and participants, and high-deliverability email communication.

---

## Features

### 1. Public-Facing Web Portal (`/apps/web`)
A modern, responsive landing page offering complete public engagement:
- **Hero & Portal Accessibility**: Immediate access to the Judge, Participant, and Results portals.
- **Vision & Milestones**: Interactive timeline detailing the platform's mission and future roadmap.
- **Dynamic Statistics**: Live metrics displaying hosted competitions, reciters scored, questions generated, and partner organizations.
- **Testimonies**: Verified statements from international Quran judges, scholars, and organizers.
- **Founders & Leadership Team**: Profiles and bios for the 3 founding members.
- **Media Gallery**: High-resolution photography of ceremonies, stages, and reciters.
- **Partners & Sponsors**: Tiered showcase of supporting Islamic institutions and sponsors.
- **Call-to-Action (CTA)**: Dedicated engagement blocks for donors, sponsors, and academic partners.
- **Newsletter**: One-click subscription synced directly with Brevo contact lists.
- **Public Competitions List**: Searchable and filterable directory of active, upcoming, and past competitions.
- **Public Leaderboards**: Live or finalized verified scores with medal rankings and detailed breakdowns.
- **Organization Registration**: Self-service onboarding form for institutions requesting competition hosting.

### 2. Super-Admin Console & CMS (`/apps/admin`)
A mission control center for administrators:
- **Content Management System (CMS)**: Full CRUD management to customize and reorder all landing page sections without code changes.
- **Organization & Competition Governance**: Approve organization registrations, configure competitions, and manage access privileges.
- **Public/Private Toggle**: **Strictly restricted to Administrators** to ensure sensitive or internal rounds remain confidential until official publication.
- **User Directory**: Central management of Super-Admins, Organization Admins, and Judges.
- **Email Communication Center**: Broadcast bulk announcements with Brevo or send targeted transactional emails to specific judges or contestants.

### 3. Real-Time Competition Engine (`/judge`, `/live/[slug]`, `/results`)
- **Instant Synchronization**: database-backed polling between the internal stage, judge screens, and leaderboards (no SSE/WebSocket dependency).
- **Bilingual Surah & Ayah Engine**: pass the chosen batch's surah and ayah range to judges, with Arabic text from the Quran API and previous/next navigation across the batch.
- **Interactive Scoring**: Numeric scoring alongside freeform qualitative observations and tajweed criteria. Admins score from the same console and can close a stalled turn.
- **Per-group leaderboards**: group tabs with ranks computed inside each group.
- **PWA Ready**: Offline-capable and installable across mobile, tablet, and desktop devices.

---

## Auth Flow & Governance

The platform follows a secure role-based hierarchy to ensure organizational sovereignty:

```
[ Organization Registers ] ──> [ Email Verification (Brevo/Resend/SMTP) ]
                                          │
                                          ▼
                                [ Admin Setup Profile ]
                                          │
                                          ▼
                             [ Admin Login with Username ]
                                          │
                       ┌──────────────────┴──────────────────┐
                       ▼                                     ▼
             [ Creates Judges ]                     [ Competition Controls ]
             - Generates Username                   - Toggle Public/Private
             - Credentials emailed                    (Admin exclusive)
                       │
                       ▼
          [ Judge Login with Username ]
                       │
                       ▼
      [ Judges Score & Manage Participants ]
      - Inspect the chosen passage
      - Add/edit participants and batches
      - Independent scoring
```

1. **Organization Registration**: Institutions register on the public portal.
2. **Email Verification**: A one-time verification link is dispatched via Brevo, Resend or SMTP.
3. **Admin Setup**: Upon email confirmation, the Organization Admin configures their profile and username.
4. **Admin Login**: Admins authenticate using their chosen username and secure password.
5. **Judge Provisioning**: Admins generate judge profiles with assigned usernames and secure credentials.
6. **Judge Login & Operation**: Judges authenticate with their username to review the chosen passage, manage participants/batches, and record independent scores. Admins use the same console to score and close stalled turns.
7. **Privacy Enforcement**: **Only Admins** hold the authority to toggle a competition between Public and Private status.

---

## Email Infrastructure

OpenMusabaqa supports Brevo, Resend and SMTP with a console fallback for local development:
- **Transactional (Brevo / Resend / SMTP)**: Organization email verification, verification resends, password resets and judge credential invitations.
- **Newsletter (Brevo)**: Contacts are created or updated in a Brevo list immediately on consent, with unsubscribe state stored in Supabase.

See [docs/BREVO_CONFIGURATION.md](./docs/BREVO_CONFIGURATION.md) for domain verification, SPF/DKIM/DMARC and Vercel setup.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | [Next.js 15+ / 16 (App Router)](https://nextjs.org/) & React 19 |
| **Database & ORM** | PostgreSQL with [Prisma ORM](https://www.prisma.io/) |
| **Styling** | Tailwind CSS with custom Islamic gold & turquoise design system |
| **Icons** | Lucide React & Custom SVG Calligraphy |
| **Transactional Email**| Brevo / Resend / Nodemailer SMTP |
| **Newsletter & Contacts**| Brevo (Sendinblue API) |
| **Quran Content API** | Dynamic integration with [Quran API](https://quranapi.pages.dev/) |
| **App Delivery** | Progressive Web App (PWA) with installable service workers |

---

## Getting Started

### Prerequisites
- **Node.js** 18.x or 20.x+
- **PostgreSQL** database instance (local or hosted e.g., Supabase / Neon)
- Resend / Brevo API credentials (for email features)

### 1. Clone & Install
```bash
git clone https://github.com/your-org/openmusabaqa.git
cd openmusabaqa
npm install
```

### 2. Environment Configuration
Create a `.env` file in the root directory:
```env
# Database Connections
DATABASE_URL="postgresql://postgres:password@localhost:5432/openmusabaqa?schema=public"
DIRECT_URL="postgresql://postgres:password@localhost:5432/openmusabaqa?schema=public"

# Application URL & Security
NEXT_PUBLIC_APP_URL="http://localhost:3000"
APP_URL="http://localhost:3000"
AUTH_SECRET="your-super-secret-jwt-key"

# Transactional Email (Brevo, Resend or SMTP)
EMAIL_PROVIDER="brevo"
EMAIL_FROM="OpenMusabaqa <no-reply@openmusabaqa.org>"
RESEND_API_KEY="re_123456789"

# Brevo (transactional + newsletter contacts)
BREVO_API_KEY="xkeysib-123456789"
BREVO_SENDER_EMAIL="no-reply@openmusabaqa.org"
BREVO_SENDER_NAME="OpenMusabaqa"
BREVO_NEWSLETTER_LIST_ID="2"
```

### 3. Database Synchronization
Run Prisma migrations to generate the database schema and client:
```bash
npx prisma db push
npx prisma generate
```

### 4. Run Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) to view the portal.

---

## Project Structure

```
.
├── CHANGES_PLAN.md       # Comprehensive transformation and implementation plan
├── prisma/               # Prisma schema and migrations
├── public/               # Static assets, branding, and PWA icons
├── src/
│   ├── app/
│   │   ├── admin/        # Admin portal & CMS views
│   │   ├── api/          # REST endpoints (judging, live state, questions, emails)
│   │   ├── judge/        # Judge/admin scoring console
│   │   ├── live/         # Internal staff-only stage (participant number pick)
│   │   └── results/      # Public competition directory & leaderboards
│   └── lib/              # Prisma client, live transitions, scoring, list helpers
└── README.md
```

---

## License

This project is licensed under the **MIT License**.
