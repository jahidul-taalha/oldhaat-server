# OldHaat Server

Backend API for **OldHaat**, a community marketplace for buying and selling pre-owned goods.

- Live Server: https://oldhaat-server.onrender.com
- Live Client: https://oldhaat-client.vercel.app
- Client Repository: https://github.com/jahidul-taalha/oldhaat-client
- Server Repository: https://github.com/jahidul-taalha/oldhaat-server

## Overview

The OldHaat server provides REST APIs for authentication, role-based access control, seller applications, listing moderation, marketplace browsing, orders, Stripe checkout/webhook payment verification, reviews, wishlist support (via user endpoints), admin management, dashboards, and the Gemini-powered shopping assistant.

## Tech Stack

- Node.js + Express (ES modules)
- MongoDB (native MongoDB driver)
- JWT authentication (`jsonwebtoken`)
- Password hashing (`bcryptjs`)
- Stripe (`stripe`) for Checkout Sessions and webhook verification
- Google ID token verification for Google sign-in (`google-auth-library` / token verification flow)
- Gemini API for AI shopping assistant
- ImgBB upload integration (server-side)
- Validation/middleware-based modular architecture

## Folder Structure (relevant)

```text
server/
  src/
    app/            # Express app setup
    config/         # env and database config
    middlewares/    # auth, role, validation, error handlers
    modules/
      auth/
      user/
      seller/
      category/
      listing/
      order/
      payment/
      review/
      ai/
      dashboard/
    routes/         # API route mounting
    scripts/        # utility scripts (e.g. demo seed)
    utils/
  index.js          # server entry
```

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create `server/.env` with the required variables (names below).
3. Start development server:
   ```bash
   npm run dev
   ```
4. Production start:
   ```bash
   npm start
   ```

The API base path is `/api` (health check: `GET /api/health`).

## Environment Variables (names only)

### Required
- `MONGODB_URI` — MongoDB connection string
- `DB_NAME` — MongoDB database name
- `JWT_SECRET` — secret used to sign/verify JWTs
- `CLIENT_URL` — frontend origin (used for CORS and Stripe success/cancel URLs; required in production)

### Required for specific features
- `STRIPE_SECRET_KEY` — Stripe secret key (checkout)
- `STRIPE_WEBHOOK_SECRET` — Stripe webhook signing secret (webhook verification)
- `IMGBB_API_KEY` — image uploads
- `GEMINI_API_KEY` — AI shopping assistant
- `GOOGLE_CLIENT_ID` — Google sign-in verification

### Optional
- `NODE_ENV` — `development` or `production`
- `PORT` — server port (default 5000)
- `JWT_EXPIRES_IN` — JWT expiry (default `7d`)
- `GEMINI_MODEL` — Gemini model name (default configured in code)

## API Routes (implemented)

Base URL: `/api`

### Health
- `GET /health`

### Auth
- `POST /auth/register`
- `POST /auth/login`
- `POST /auth/google`
- `GET /auth/me` (auth)
- `POST /auth/logout` (auth)

### Users
- `GET /users/me` (auth)
- `PATCH /users/me` (auth)
- `GET /users/me/wishlist` (auth, buyer)
- `POST /users/me/wishlist/:listingId` (auth, buyer)
- `DELETE /users/me/wishlist/:listingId` (auth, buyer)
- `GET /users/admin` (admin)
- `PATCH /users/admin/:id/block` (admin)

### Sellers
- `POST /sellers/apply` (auth)
- `GET /sellers/me` (auth)
- `PATCH /sellers/me` (auth)
- `GET /sellers/applications` (admin)
- `PATCH /sellers/applications/:id/decision` (admin)

### Categories
- `GET /categories`
- `POST /categories` (admin)

### Listings
- `GET /listings` (public, supports search/filter/sort/pagination)
- `GET /listings/mine` (auth)
- `GET /listings/admin` (admin)
- `POST /listings/upload-image` (auth)
- `POST /listings` (auth, approved seller)
- `GET /listings/:id` (public for approved listings; owner/admin access rules apply)
- `PATCH /listings/:id` (auth, owner/admin)
- `DELETE /listings/:id` (auth, owner/admin)
- `PATCH /listings/:id/moderation` (admin)

### Orders
- `POST /orders` (auth, buyer)
- `GET /orders/mine` (auth)
- `GET /orders/seller` (auth, seller/admin)
- `GET /orders/admin` (admin)
- `GET /orders/:id` (auth, owner buyer/seller/admin)
- `PATCH /orders/:id/status` (seller/admin fulfillment update)
- `PATCH /orders/:id/confirm-delivery` (buyer owner)

### Payments (Stripe)
- `POST /payments/checkout-session` (auth, buyer)
- `GET /payments/status/:orderId` (auth)
- `POST /payments/webhook` (Stripe webhook; raw body + signature verification)

### Reviews
- `GET /reviews/listing/:listingId`
- `POST /reviews` (auth, buyer)
- `GET /reviews/admin` (admin)
- `DELETE /reviews/:id` (admin)

### AI Assistant
- `POST /ai/chat` (Gemini-backed; uses real DB listings)

### Dashboards
- `GET /dashboard/admin` (admin)
- `GET /dashboard/seller` (seller)
- `GET /dashboard/buyer` (buyer)

## Stripe Setup (Test Mode)

1. Set `STRIPE_SECRET_KEY` (test key) in `server/.env`.
2. Set `CLIENT_URL` to your frontend URL (local: `http://localhost:3000`).
3. For local webhook forwarding, run:
   ```bash
   stripe listen --forward-to localhost:5000/api/payments/webhook
   ```
4. Copy the CLI webhook signing secret into `STRIPE_WEBHOOK_SECRET` and restart the server.
5. Use Stripe test cards for checkout.

Payment status is updated only by verified Stripe webhook events. Do not mark orders paid manually.

## Deployment

- Deployed backend: https://oldhaat-server.onrender.com
- Configure all required environment variables in Render.
- Set Stripe Dashboard webhook endpoint to:
  `https://oldhaat-server.onrender.com/api/payments/webhook`
- Use the production webhook signing secret as `STRIPE_WEBHOOK_SECRET`.

## Notes

- Do not commit `.env` or secrets.
- Backend enforces RBAC, ownership checks, and Stripe webhook verification.
- Production behavior (live Stripe/Google/role flows) should be verified in the deployed environment.
