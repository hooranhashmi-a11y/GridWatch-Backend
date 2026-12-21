# GridWatch GH – Backend (API)

This repository is the **backend**: a REST API built with **Node.js, Express and PostgreSQL**. It handles accounts, power status reports, confirmations, comments, followed areas, tips, bookmarks, advisories and admin tools. Passwords are hashed with bcrypt, logins use JSON Web Tokens (JWT), and admin routes are restricted by role.

The frontend lives in a separate repository (see below).

## Deployment links
| Backend API (Render) | https://gridwatch-backend-szzf.onrender.com
| Frontend (GitHub Pages) | https://hooranhashmi-a11y.github.io/GridWatch-Frontend/
| Backend repository | https://github.com/hooranhashmi-a11y/GridWatch-Backend
| Frontend repository | https://github.com/hooranhashmi-a11y/GridWatch-Frontend

NB: The backend runs on Render's free plan, so it sleeps when idle. The first request after a break can take about a minute to respond. Please wait and refresh.

## Login details
| Normal user | testuser@example.com | password123
| Admin | admin@gridwatch.com | Admin@123

You can also register a new account from the website.

## Technology
- Node.js, Express
- PostgreSQL (`pg`)
- bcrypt for password hashing, jsonwebtoken for login tokens
- cors, dotenv
- Deployed on Render (web service and PostgreSQL database)

## Installation (run locally)
1. Install **Node.js (LTS)** and **PostgreSQL**. Create an empty database called `gridwatch` (for example in pgAdmin).
2. Clone this repository and open a terminal in its folder.
3. Install packages:
   ```
   npm install
   ```
4. Copy `.env.example` to a new file named `.env` and fill in your values:
   ```
   PORT=5000
   DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/gridwatch
   DB_SSL=false
   JWT_SECRET=a-long-random-string
   FRONTEND_URL=http://127.0.0.1:5500
   ```
5. Create the tables and sample data (safe to run more than once):
   ```
   npm run seed
   ```
6. Start the server:
   ```
   npm run dev
   ```
   The API runs at http://localhost:5000.
7. Run the frontend (see the frontend repository's README) and open it with Live Server.

### Environment variables on Render

| Variable | Value |
|---|---|
| `DATABASE_URL` | Internal database URL from Render |
| `DB_SSL` | `true` |
| `JWT_SECRET` | A long random string |
| `FRONTEND_URL` | `https://hooranhashmi-a11y.github.io` |

## Database tables
`users`, `reports`, `confirmations`, `tips`, `bookmarks`, `advisories`, `follows`, `comments` (created by `schema.sql`).

## API summary

| Method and route | Access | Purpose |
|---|---|---|
| `POST /api/auth/register`, `POST /api/auth/login` | Public | Create account, log in |
| `GET /api/me`, `PUT /api/me` | Logged in | View and edit profile |
| `GET /api/reports` | Public | List reports (filters: `area`, `status`, `hours`, `following`) |
| `POST /api/reports` | Logged in | Post a power status report |
| `POST /api/reports/:id/confirm` | Logged in | Confirm / un-confirm a report |
| `PATCH /api/reports/:id/resolve` | Poster or admin | Mark resolved / reopen |
| `PATCH /api/reports/:id/verify` | Admin | Verify a report |
| `DELETE /api/reports/:id` | Poster or admin | Remove a report |
| `GET /api/summary?area=` | Public | Last 24 hours summary for an area |
| `GET /api/tips`, `POST /api/tips/:id/bookmark` | Public / logged in | Tips and bookmarks |
| `GET /api/reports/:id/comments`, `POST /api/reports/:id/comments`, `DELETE /api/comments/:id` | Public / logged in | Comments |
| `GET /api/follows`, `POST /api/follows`, `DELETE /api/follows/:area` | Logged in | Followed areas |
| `GET /api/advisories` | Public | Official advisories |
| `POST`, `PUT`, `DELETE /api/advisories` | Admin | Manage advisories |
| `GET /api/admin/stats` | Admin | Platform metrics |

**Personal reflection:** While deploying the frontend, the live site showed an "API is not defined" error. I found that I had pasted my Render address into `config.js` without quotation marks, which stopped the whole file from running, so the `API` constant was never created. Adding the quotes fixed it, and it taught me to read the first error in the browser console and to check small syntax details in configuration files.
