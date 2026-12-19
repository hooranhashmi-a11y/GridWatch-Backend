# GridWatch GH – Backend (API)

## Project overview
REST API for GridWatch GH, a community platform where people in Ghana log power status (Power On, Outage, Low Voltage), confirm each other's reports, read safety and energy-saving tips, and follow official advisories. Admins verify or remove reports, publish advisories and see platform metrics.

Built with Node.js, Express and PostgreSQL. Passwords are hashed with bcrypt; logins use JWT; admin routes check the `admin` role.

## Deployment links
- Backend (Render): https://YOUR-BACKEND-NAME.onrender.com
- Frontend (GitHub Pages): https://YOUR-USERNAME.github.io/gridwatch-frontend/
- Frontend repo: https://github.com/YOUR-USERNAME/gridwatch-frontend

## Login details
| Role | Email | Password |
|---|---|---|
| User | testuser@example.com | password123 |
| Admin | admin@gridwatch.com | Admin@123 |

## Feature checklist
| Requirement | Done |
|---|---|
| Registration and login | ✅ |
| Set city/suburb and backup setup; edit profile | ✅ |
| Post power status reports (area, status, duration/notes, timestamp) | ✅ |
| Search and filter by area, status, recency | ✅ |
| Confirm/upvote recent reports | ✅ |
| Safety & Energy-Saving Tips with filter and bookmarks | ✅ |
| Summary of recent reports for a chosen area | ✅ |
| Admin-only actions (role check) | ✅ |
| Admin verify/remove reports; publish/edit advisories | ✅ |
| Admin metrics (total reports, active outage areas, users) | ✅ |

## Installation (run locally)
1. Install Node.js (LTS) and PostgreSQL. Create an empty database called `gridwatch` (pgAdmin or `createdb gridwatch`).
2. `npm install`
3. Copy `.env.example` to `.env` and fill in `DATABASE_URL` (your Postgres password) and a long random `JWT_SECRET`.
4. `npm run seed` – creates the tables, test accounts, tips and sample reports.
5. `npm run dev` – API runs at http://localhost:5000

## API summary
`POST /api/auth/register`, `POST /api/auth/login`, `GET/PUT /api/me`, `GET/POST /api/reports`, `POST /api/reports/:id/confirm`, `PATCH /api/reports/:id/verify` (admin), `DELETE /api/reports/:id`, `GET /api/summary?area=`, `GET /api/tips`, `POST /api/tips/:id/bookmark`, `GET/POST/PUT/DELETE /api/advisories` (writes are admin only), `GET /api/admin/stats` (admin).

## AI Accountability & Attribution Log
| AI tool | Used for | What I modified or verified myself |
|---|---|---|
| (fill in honestly) | (e.g. scaffolding Express routes) | (e.g. tested every route in Postman, changed X, fixed Y) |

**Personal reflection (2–3 sentences):** (write this yourself about a real bug or design choice you resolved).
