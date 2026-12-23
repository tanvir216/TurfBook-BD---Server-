# TurfBook BD — Server (API)

Backend API for **TurfBook BD**, a turf/court booking platform for Dhaka. Players find turfs by area, sport and price, book an hourly slot, and pay online. Turf owners list their turfs and approve booking requests. An admin manages users, bookings and payments.

- **Live API:** https://turf-book-bd-server.vercel.app
- **Live client:** https://turf-book-bd-client.vercel.app
- **Client repo:** https://github.com/tanvir216/TurfBook-BD---Client-

## Roles

| Role       | What they can do                                                                                                         |
| ---------- | ------------------------------------------------------------------------------------------------------------------------ |
| **Player** | Browse/search turfs, book hourly slots, pay online, view booking history with payment status, cancel/delete own bookings |
| **Owner**  | Create/edit/delete own turfs, approve/decline/complete booking requests for own turfs, see earnings                      |
| **Admin**  | View all users, change user roles, block/unblock users, view all bookings and all payments, manage any turf              |

## Features

- Email/password registration & login (bcrypt-hashed passwords) + Google login (verified server-side with `google-auth-library`)
- Server-issued JWT with `verifyToken` (authentication) and `verifyRole` (authorization) middleware on every private API
- Full CRUD on **turfs** and **bookings** with server-side ownership checks
- Server-side search, filter (area, sport type, price), sort (price, newest, rating) and pagination on the turf listing
- Booking flow with Stripe Checkout (sandbox); payment is verified on the server before a booking is marked Paid
- Status flow: `Pending → Approved → Completed`, or `Cancelled`; payment status tracked separately (`Unpaid` / `Paid`)
- **No double booking:** overlapping time ranges on the same turf and date are rejected with `409`
- Role-based dashboard stats (counts, totals, bookings-by-status chart data) from real database queries
- Input validation on the server for every write endpoint

## Tech stack

Node.js, Express 5, MongoDB with Mongoose, JSON Web Token, bcryptjs, Stripe, Google Auth Library. Deployed on Vercel as a serverless function (`api/index.js` + `vercel.json`) with a cached Mongoose connection.

## Where the token is stored, and why

The JWT is stored in an **httpOnly cookie**. JavaScript running on the page cannot read an httpOnly cookie, so even if a malicious script were injected into the page (XSS), it could not steal the token — unlike `localStorage`, which any script on the page can read. In production the client and server live on different Vercel domains, so the cookie is set with `SameSite=None; Secure` and CORS allows only the exact client origin with `credentials: true`. Locally it uses `SameSite=Lax` because Secure cookies do not work over plain `http://localhost`. The middleware also accepts an `Authorization: Bearer <token>` header for API testing tools.

## Design decision: preventing double bookings

A booking stores `date`, `startHour` and `endHour`. Two ranges overlap when `newStart < existingEnd && newEnd > existingStart` — for example, an existing 18:00–20:00 booking blocks 19:00–21:00 but allows 20:00–22:00. Before creating a booking, the server queries for any overlapping booking on the same turf and date that is Paid, Approved or Completed, or a fresh Unpaid booking less than 15 minutes old (the player is probably on the payment page). If one exists, the API returns `409` with a clear message. The 15-minute hold means an abandoned checkout does not block a slot forever. I chose this over locking because it is simple, explainable, and correct for hourly slots.

## Test logins (after running the seed)

| Role   | Email                  | Password     |
| ------ | ---------------------- | ------------ |
| Admin  | `admin@turfbook.test`  | `Admin@123`  |
| Owner  | `owner@turfbook.test`  | `Owner@123`  |
| Player | `player@turfbook.test` | `Player@123` |

## Environment variables

Copy `.env.example` to `.env` and fill in your own values. Never commit `.env`.

| Variable            | Purpose                                                                                |
| ------------------- | -------------------------------------------------------------------------------------- |
| `PORT`              | Local server port (default 5000)                                                       |
| `NODE_ENV`          | `development` locally, `production` on Vercel                                          |
| `MONGODB_URI`       | MongoDB Atlas connection string                                                        |
| `JWT_SECRET`        | Long random secret used to sign JWTs                                                   |
| `JWT_EXPIRES_IN`    | Token lifetime (default `7d`)                                                          |
| `CLIENT_URL`        | Allowed CORS origin(s), comma-separated (e.g. `http://localhost:3000`)                 |
| `GOOGLE_CLIENT_ID`  | Google OAuth Web client ID (same value as the client's `NEXT_PUBLIC_GOOGLE_CLIENT_ID`) |
| `STRIPE_SECRET_KEY` | Stripe **sandbox** secret key (`sk_test_...`)                                          |

## Run locally

```bash
npm install
cp .env.example .env   # then fill in your values
npm run seed           # demo users, 9 turfs, sample bookings/payments
npm run dev            # http://localhost:5000
```

Health check: `GET /api/health`

## API overview

| Area      | Endpoints                                                                                                                                                                                                                                                                                              |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Auth      | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/google`, `GET /api/auth/me`, `POST /api/auth/logout`                                                                                                                                                                                |
| Turfs     | `GET /api/turfs` (search/filter/sort/pagination), `GET /api/turfs/saved`, `POST /api/turfs/:id/save` (toggle saved turf), `GET /api/turfs/areas`, `GET /api/turfs/my`, `GET /api/turfs/:id`, `GET /api/turfs/:id/availability?date=`, `POST /api/turfs`, `PUT /api/turfs/:id`, `DELETE /api/turfs/:id` |
| Bookings  | `POST /api/bookings`, `GET /api/bookings/my`, `GET /api/bookings/requests`, `GET /api/bookings` (admin), `PATCH /api/bookings/:id/status`, `PATCH /api/bookings/:id/cancel`, `DELETE /api/bookings/:id`                                                                                                |
| Payments  | `POST /api/payments/checkout`, `POST /api/payments/verify`, `GET /api/payments` (admin)                                                                                                                                                                                                                |
| Admin     | `GET /api/admin/users`, `PATCH /api/admin/users/:id/role`, `PATCH /api/admin/users/:id/block`                                                                                                                                                                                                          |
| Dashboard | `GET /api/dashboard/stats` (role-aware)                                                                                                                                                                                                                                                                |
