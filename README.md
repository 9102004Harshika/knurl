# Maison Knurl:-https://knurl-twdb.vercel.app/

Maison Knurl is a mobile-responsive storefront for precision hardware and workspace products. It is built with Next.js App Router, React, TypeScript, Tailwind CSS, MongoDB/Mongoose, Elasticsearch, and Firebase Cloud Messaging.

The current checkout is a **demo order flow**. It reserves inventory and stores an order, but it does not collect money. Read [Current scope and production checklist](#current-scope-and-production-checklist) before presenting this as a live store.

## What is included

- Product collection with search, category, price and stock filters, sorting, product details, wishlist, and a persistent cart.
- Checkout validation, stock reservation, server-calculated subtotal/tax/total, order confirmation, and order lookup.
- Email/password customer accounts with salted scrypt password hashes, signed HttpOnly sessions, and account-scoped order history.
- Order archive with search, status filters, customer cancellation/restocking, admin status controls, and order highlighting from notification links.
- Downloadable branded PDF receipts and CSV/JSON exports, both for an individual order and the filtered archive.
- Elasticsearch `multi_match` search and inventory indexing, with a scored fuzzy search fallback.
- MongoDB persistence through Mongoose for users, products, orders, device tokens, and notification logs. Product browsing can fall back to `data/store.runtime.json`; accounts and orders require MongoDB.
- Firebase Admin FCM dispatch, browser notification permission, web token registration, service-worker notifications, and notification logs.
- A custom in-app order chime, played after order confirmation and for foreground order-received pushes when the Sound preference is enabled.
- Curtain-reveal page transitions, an animated Maison Knurl mark, a first-load splash, reduced-motion handling, optional sound, and supported-device haptics.

## Requirements

- Node.js 24.12 or newer is recommended. Some resolved Firebase packages declare this minimum.
- npm.
- MongoDB is required for customer registration, login, and placing or viewing orders. Catalog browsing can run in local JSON demo mode.
- Elasticsearch 8.x is optional for local demo mode; without a reachable node, product search uses the local fuzzy scorer.
- Firebase credentials and Web Push configuration are optional for local demo mode.

## Install and run locally

1. Install packages:

   ```powershell
   npm install
   ```

2. Create a private environment file:

   ```powershell
   Copy-Item .env.example .env.local
   ```

   Generate an authentication signing key and place it in `AUTH_SECRET`:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
   ```

   Set `MONGODB_URI` and `AUTH_SECRET` for accounts and orders. Configure other services only if needed. Keep `.env.local` out of source control. Do not paste database passwords, service-account keys, or other credentials into source files.

3. Optional: seed MongoDB and build the Elasticsearch product index:

   ```powershell
   npm run seed
   ```

4. Start the development server:

   ```powershell
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000). The dev server uses `.next-dev`; production builds use `.next`, so running a build does not replace the development server's chunks.

5. Validate or run a production server:

   ```powershell
   npm run build
   npm run start
   ```

   `npm run build` also checks TypeScript. `npm run lint` currently opens Next.js's first-time ESLint configuration prompt; configure ESLint before relying on lint checks.

The seed command requires a reachable MongoDB instance to seed MongoDB. Without one, the app uses the JSON demo store. Elasticsearch reindexing also requires a reachable Elasticsearch node.

### Development server recovery

Run one development server for this checkout. If port 3000 is already occupied, Next.js may start on 3001; use the URL printed in the terminal and stop the stale project server before reopening port 3000. Development and production now use separate output directories (`.next-dev` and `.next`). Do not delete either output directory while its corresponding server/build is running.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | Mongoose connection string. The example uses a local database; replace it locally with an appropriately secured MongoDB URI for Atlas. |
| `AUTH_SECRET` | Private session-signing secret, at least 32 bytes. Keep it stable across app instances. |
| `ELASTICSEARCH_NODE` | Elasticsearch URL, such as a local Elasticsearch 8.x node. |
| `ELASTICSEARCH_INDEX` | Product index name; defaults to `knurl_products` if omitted. |
| `ELASTICSEARCH_API_KEY` | Optional Elasticsearch API key. |
| `FIREBASE_PROJECT_ID` | Firebase project for the Admin SDK. |
| `FIREBASE_USE_ADC` | Set to `true` to force Application Default Credentials in supported deployed environments. |
| `FIREBASE_CLIENT_EMAIL` | Service-account email when using service-account authentication. |
| `FIREBASE_PRIVATE_KEY` | Service-account private key; store only in a local secret manager/environment, never commit it. |
| `GOOGLE_APPLICATION_CREDENTIALS` | Optional path to local Google Application Default Credentials. |
| `GCP_PROJECT_ID`, `GCP_PROJECT_NUMBER`, `GCP_SERVICE_ACCOUNT_EMAIL`, `GCP_WORKLOAD_IDENTITY_POOL_ID`, `GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID`, `GCP_AUDIENCE` | Optional Vercel Workload Identity Federation configuration for Firebase Admin dispatch without a downloaded private key. See `.env.example` for the setup steps. |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Firebase Web app configuration. |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Firebase Web app authentication domain. |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Firebase project identifier exposed to the Web SDK. |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Firebase Web app storage bucket. |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Firebase Cloud Messaging sender ID. |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Firebase Web app ID. |
| `NEXT_PUBLIC_FIREBASE_VAPID_KEY` | Web Push certificate key used to obtain browser FCM tokens. |
| `NEXT_PUBLIC_APP_NAME` | Optional public app-name setting in `.env.example`; it is not currently read by the UI. |
| `NEXT_PUBLIC_APP_URL` | Optional public HTTPS URL used for notification links. |

`NEXT_PUBLIC_*` values are sent to browsers; never put private keys or database credentials in them.

For Vercel, add `AUTH_SECRET` under **Project Settings → Environment Variables** for Production (and Preview if needed). Generate a value with the command above, keep it stable across deployments, then redeploy. If it is missing or shorter than 32 bytes, account authentication intentionally returns a configuration error. Keep this secret in Vercel, not in GitHub.

## Pages

| Path | Purpose |
| --- | --- |
| `/` | Product collection, filters, search, product detail, wishlist, and cart. |
| `/account` | Customer registration, sign-in, and sign-out. |
| `/checkout` | Signed-in customer shipping form and demo order confirmation. |
| `/orders` | Signed-in customer's order history, tracking, and exports. Admin accounts can view all orders and update fulfillment status. `?highlight=<orderId>` opens the archive with an order highlighted and scrolled into view. |

## API reference

API handlers validate request bodies with Zod where applicable. Account mutations and order changes require same-origin requests. Customer order data is scoped to the signed-in account; maintenance and dispatch routes require an admin account.

| Method and path | Behavior |
| --- | --- |
| `GET /api/health` | Reports MongoDB, Elasticsearch, and FCM configuration/availability. |
| `POST /api/auth/register` | Creates a customer account in MongoDB and sets a signed session cookie. Requires name, email, and a password of at least 12 characters. |
| `POST /api/auth/login` | Verifies the stored password hash and sets the session cookie. Invalid email/password responses are intentionally generic. |
| `GET /api/auth/session` | Returns the current account summary or `user: null`. |
| `POST /api/auth/logout` | Clears the signed session cookie. |
| `GET /api/products` | Lists products. Supports `category`, `sort`, `minPrice`, `maxPrice`, and `inStock=true`. |
| `GET /api/products/[id]` | Gets a product by ID or slug. |
| `GET /api/search` | Searches products with `q`, `category`, `sort`, `minPrice`, `maxPrice`, and `inStock=true`. The response indicates `source: elasticsearch` or `source: fallback`. |
| `POST /api/search/reindex` | Rebuilds the Elasticsearch product index; admin only. |
| `GET /api/orders` | Lists the signed-in customer's orders; admin accounts can list all. Supports optional `status` and `q` filters. |
| `POST /api/orders` | Requires sign-in and same-origin request; validates shipping and items, reserves stock, calculates totals on the server, creates an owner-linked demo order, and attempts notification dispatch. |
| `GET /api/orders/[orderId]` | Gets an order only for its owner or an admin. |
| `PATCH /api/orders/[orderId]` | Customers may cancel their own eligible orders; admins may update fulfillment status. Cancellation restores inventory. Reopening a cancelled order is admin-only and reserves inventory again. |
| `GET /api/notifications/devices` | Lists registered device tokens; admin only. |
| `POST /api/notifications/devices` | Requires sign-in. Registers a device token with `token`, `platform` (`web`, `android`, or `ios`), and `deviceName`; the server associates it with the signed-in account. |
| `DELETE /api/notifications/devices/[id]` | Removes a registered device token; admin only. |
| `GET /api/notifications/fcm` | Reports Firebase dispatch configuration; admin only. |
| `POST /api/notifications/fcm` | Sends a validated FCM message, optionally filtered by platform; admin only. |
| `GET /api/notifications/logs` | Lists notification delivery/audit records; admin only. |

Example order body:

```json
{
  "items": [{ "productId": "prod-example", "quantity": 1 }],
  "customer": {
    "name": "Sample Customer",
    "email": "customer@example.com",
    "phone": "+1 555 0100",
    "address": "10 Workshop Lane",
    "city": "Portland",
    "postalCode": "97201"
  },
  "webNotificationStatus": "pending"
}
```

The server ignores client-supplied prices and computes line totals from product records. Customer identity comes from the signed-in account, not the submitted body. Do not use the demo checkout as a payment endpoint.

## Architecture

```text
Browser
  ├─ Next.js pages and shared React providers
  ├─ /api/auth ── MongoDB users + signed HttpOnly session cookie
  ├─ /api/search ── Elasticsearch, or local scored fuzzy search
  ├─ /api/products and /api/orders ── repository layer
  │                                  ├─ MongoDB/Mongoose when connected
  │                                  └─ local JSON catalog/demo store otherwise
  └─ Firebase Web SDK + /sw.js ── browser token and notification display

Order APIs ── Firebase Admin SDK ── FCM ── registered device tokens
```

### Source layout

- `src/app/`: storefront pages and App Router API handlers.
- `src/components/`: shared storefront shell, cart/wishlist, catalog and motion components.
- `src/lib/db/`: MongoDB connection, Mongoose models, repository operations, and JSON fallback.
- `src/lib/auth.ts`: password hashing, signed session cookies, and request-origin checks.
- `src/app/api/auth/`: registration, sign-in, session, and sign-out handlers.
- `src/lib/search/`: Elasticsearch index management and search fallback.
- `src/lib/notifications/`: Firebase Admin dispatch and Firebase Web SDK registration.
- `src/lib/format.ts`: formatting, downloads, and branded PDF receipt generation.
- `src/types/`: shared domain types.
- `src/scripts/seed.ts`: optional database seed and product reindex command.
- `public/sw.js`: background push display and notification-click navigation.

### MongoDB

Mongoose models currently persist **users, products, orders, device tokens, and notification logs**. Passwords are stored as salted scrypt hashes; the browser receives a signed, seven-day HttpOnly/SameSite=Lax cookie. Order records carry an owner ID, and customer queries are scoped to that ID. Admin-only operations check the role stored in MongoDB. The repository owns stock reservation and restocking so API routes do not directly manipulate storage. MongoDB connection failure can switch catalog/demo data to a local JSON store; authentication and order operations fail closed instead of storing credentials or customer orders in that file.

Public registration always creates a customer account; it never accepts a role. To promote a trusted account after verifying its owner, update it directly in MongoDB: `db.users.updateOne({ email: "owner@example.com" }, { $set: { role: "admin" } })`.

Email verification, password reset, and login rate limiting are not implemented yet.

### Elasticsearch

The product index stores IDs, SKU, product text, category, price, rating, stock, and creation date. Search uses weighted `multi_match` fields with Elasticsearch fuzziness, plus category, price, stock, and sort filters. The reindex API and seed script rebuild the index; stock-changing order operations also request an index update.

If Elasticsearch is unreachable or the index cannot answer a query, the service searches the repository catalog with weighted local matching and edit-distance fuzzy matching. `/api/health` and the search response identify which mode is active. Search is connected in the code, but **live Elasticsearch results require a running/reachable Elasticsearch service and valid configuration**.

### Firebase notifications: web, Android, and iOS

The Web client requests notification permission only after a user action, registers a service worker, obtains an FCM Web token, and registers it through `/api/notifications/devices`. `public/sw.js` displays background pushes and opens `/orders?highlight=<orderId>` when clicked. Firebase Admin sends order/status notifications to registered tokens and prunes invalid tokens after multicast failures.

For production FCM sending, the Vercel OIDC setting is only the token issuer. Google Cloud must also have a Workload Identity Pool/provider trusting the Team issuer, a service account with Firebase Cloud Messaging permission, and a `roles/iam.workloadIdentityUser` binding for the Vercel production subject. Set all six `GCP_*` variables in Vercel and redeploy; `.env.example` lists them. `/api/health` reports `fcm.authMode` and `fcm.webConfigured`: `webConfigured: true` only confirms browser Firebase settings, not Admin send authorization. A signed-in browser must grant notification permission to register its FCM token.

The custom order chime is generated in-page and follows the footer Sound setting. Browsers do not provide a supported way for a service worker to play a custom audio file for a background Web Push notification. Native Android/iOS custom notification sounds require native app code and bundled sound files; this repository is a web app.

The backend token schema accepts `web`, `android`, and `ios` platforms. **This repository does not include native Android or iOS applications or their Firebase SDK code.** A native app must obtain its own FCM token with the platform SDK and call the device registration API before that platform can receive pushes. Browser notifications require HTTPS in deployment (localhost is suitable for development).

## Current scope and production checklist

### Implemented

- Product listing and product lookup.
- Cart/wishlist, client-side search controls, catalog filtering and sorting.
- Validated demo checkout, stock reservation, order archive, and order status/restock transitions.
- MongoDB persistence for customer accounts, products, and orders, with local JSON fallback for catalog/demo data.
- Email/password registration and login, signed sessions, account-owned orders, and admin-only maintenance endpoints.
- Elasticsearch search/index code and offline fallback.
- Firebase Admin dispatch code, Web FCM registration, service-worker display, and delivery logs.
- Optional custom in-app order-received sound and haptic feedback.
- PDF receipt, CSV/JSON downloads, and health reporting.

### Not implemented / required before accepting customers

- Email verification, password reset/recovery, and login throttling.
- A payment provider, payment authorization/capture/refund flow, or verified payment webhooks. Never store raw card numbers or CVVs in MongoDB; use a payment provider's hosted/tokenized flow.
- A production shipping/tax configuration. The demo currently formats prices in INR and applies a fixed 8% estimated tax; confirm applicable GST and business rules before taking orders.
- Native Android/iOS applications. Only the server-side FCM token registry and dispatch accommodate those platform labels.
- Distributed rate limiting, audit/operations tooling, and a dedicated admin interface.
- A deployed live demo. No public application URL is configured.
- Production monitoring, backups, privacy/terms pages, and operational incident procedures.

For production, choose and configure a payment provider and business/tax rules, add email verification/password recovery and rate limiting, require MongoDB instead of silently falling back to a local file, configure real service credentials in the deployment secret store, and test the complete checkout/webhook path. The current demo records an order but charges nothing. Never commit `.env.local`, database URIs, `AUTH_SECRET`, Firebase private keys, or FCM tokens.

## Live demo and source

- **Live demo:** not deployed.
- **Source:** this repository.
- **Local storefront:** `http://localhost:3000` after `npm run dev`.

## Assessment and authorship

This README distinguishes the implemented customer accounts from payment processing and account-recovery features that are not implemented. Review and understand the code before presenting it, and disclose any assistance in accordance with the assessment's authorship and AI-use rules.
