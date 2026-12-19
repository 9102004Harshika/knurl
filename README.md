# Maison Knurl

Maison Knurl is a mobile-responsive storefront for precision hardware and workspace products. It is built with Next.js App Router, React, TypeScript, Tailwind CSS, MongoDB/Mongoose, Elasticsearch, and Firebase Cloud Messaging.

The current checkout is a **demo order flow**. It reserves inventory and stores an order, but it does not collect money. Read [Current scope and production checklist](#current-scope-and-production-checklist) before presenting this as a live store.

## What is included

- Product collection with search, category, price and stock filters, sorting, product details, wishlist, and a persistent cart.
- Checkout validation, stock reservation, server-calculated subtotal/tax/total, order confirmation, and order lookup.
- Order archive with search, status filters, cancellation/restocking, reopening/re-reserving, and order highlighting from notification links.
- Downloadable branded PDF receipts and CSV/JSON exports, both for an individual order and the filtered archive.
- Elasticsearch `multi_match` search and inventory indexing, with a scored fuzzy search fallback.
- MongoDB persistence through Mongoose. If MongoDB is unavailable, the demo falls back to `data/store.runtime.json`.
- Firebase Admin FCM dispatch, browser notification permission, web token registration, service-worker notifications, and notification logs.
- Curtain-reveal page transitions, an animated Maison Knurl mark, a first-load splash, reduced-motion handling, optional sound, and supported-device haptics.

## Requirements

- Node.js 24.12 or newer is recommended. Some resolved Firebase packages declare this minimum.
- npm.
- MongoDB is optional for local demo mode; use MongoDB Atlas or a local MongoDB server for persistent database mode.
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

   Set only the services you intend to run. Keep `.env.local` out of source control. Do not paste database passwords, service-account keys, or other credentials into source files.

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

   Run the configured linter with `npm run lint`.

The seed command requires a reachable MongoDB instance to seed MongoDB. Without one, the app uses the JSON demo store. Elasticsearch reindexing also requires a reachable Elasticsearch node.

### Development server recovery

Run one development server for this checkout. If port 3000 is already occupied, Next.js may start on 3001; use the URL printed in the terminal and stop the stale project server before reopening port 3000. Development and production now use separate output directories (`.next-dev` and `.next`). Do not delete either output directory while its corresponding server/build is running.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | Mongoose connection string. The example uses a local database; replace it locally with an appropriately secured MongoDB URI for Atlas. |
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

## Pages

| Path | Purpose |
| --- | --- |
| `/` | Product collection, filters, search, product detail, wishlist, and cart. |
| `/checkout` | Customer/shipping form and demo order confirmation. |
| `/orders` | Order archive, status updates, tracking, and exports. `?highlight=<orderId>` opens the archive with an order highlighted and scrolled into view. |

## API reference

All API handlers validate request bodies with Zod where applicable. These routes currently do **not** require customer authentication.

| Method and path | Behavior |
| --- | --- |
| `GET /api/health` | Reports MongoDB, Elasticsearch, and FCM configuration/availability. |
| `GET /api/products` | Lists products. Supports `category`, `sort`, `minPrice`, `maxPrice`, and `inStock=true`. |
| `GET /api/products/[id]` | Gets a product by ID or slug. |
| `GET /api/search` | Searches products with `q`, `category`, `sort`, `minPrice`, `maxPrice`, and `inStock=true`. The response indicates `source: elasticsearch` or `source: fallback`. |
| `POST /api/search/reindex` | Rebuilds the Elasticsearch product index from the current product repository. |
| `GET /api/orders` | Lists orders. Supports optional `status` and `q` search filters. |
| `POST /api/orders` | Validates customer and item data, reserves stock, calculates totals on the server, creates an order, and attempts order-confirmation dispatch. |
| `GET /api/orders/[orderId]` | Gets one order. |
| `PATCH /api/orders/[orderId]` | Changes status. Cancelling restores inventory; reopening a cancelled order reserves inventory again. |
| `GET /api/notifications/devices` | Lists registered device tokens. |
| `POST /api/notifications/devices` | Registers a device token with `token`, `platform` (`web`, `android`, or `ios`), `deviceName`, and optional `userEmail`. |
| `DELETE /api/notifications/devices/[id]` | Removes a registered device token. |
| `GET /api/notifications/fcm` | Reports Firebase dispatch configuration. |
| `POST /api/notifications/fcm` | Sends a validated FCM message, optionally filtered by platform. |
| `GET /api/notifications/logs` | Lists notification delivery/audit records. |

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

The server ignores client-supplied prices and computes line totals from the product records. Do not use the demo checkout as a payment endpoint.

## Architecture

```text
Browser
  ├─ Next.js pages and shared React providers
  ├─ /api/search ── Elasticsearch, or local scored fuzzy search
  ├─ /api/products and /api/orders ── repository layer
  │                                  ├─ MongoDB/Mongoose when connected
  │                                  └─ local JSON demo store otherwise
  └─ Firebase Web SDK + /sw.js ── browser token and notification display

Order APIs ── Firebase Admin SDK ── FCM ── registered device tokens
```

### Source layout

- `src/app/`: storefront pages and App Router API handlers.
- `src/components/`: shared storefront shell, cart/wishlist, catalog and motion components.
- `src/lib/db/`: MongoDB connection, Mongoose models, repository operations, and JSON fallback.
- `src/lib/search/`: Elasticsearch index management and search fallback.
- `src/lib/notifications/`: Firebase Admin dispatch and Firebase Web SDK registration.
- `src/lib/format.ts`: formatting, downloads, and branded PDF receipt generation.
- `src/types/`: shared domain types.
- `src/scripts/seed.ts`: optional database seed and product reindex command.
- `public/sw.js`: background push display and notification-click navigation.

### MongoDB

Mongoose models currently persist **products, orders, device tokens, and notification logs**. The repository owns stock reservation and restocking so API routes do not directly manipulate storage. MongoDB connection failure currently switches to a local JSON store; this is useful for a demo, but it is not a safe production failover strategy for an order/payment system.

There are currently no user-registration, login, session, or payment collections/endpoints.

### Elasticsearch

The product index stores IDs, SKU, product text, category, price, rating, stock, and creation date. Search uses weighted `multi_match` fields with Elasticsearch fuzziness, plus category, price, stock, and sort filters. The reindex API and seed script rebuild the index; stock-changing order operations also request an index update.

If Elasticsearch is unreachable or the index cannot answer a query, the service searches the repository catalog with weighted local matching and edit-distance fuzzy matching. `/api/health` and the search response identify which mode is active. Search is connected in the code, but **live Elasticsearch results require a running/reachable Elasticsearch service and valid configuration**.

### Firebase notifications: web, Android, and iOS

The Web client requests notification permission only after a user action, registers a service worker, obtains an FCM Web token, and registers it through `/api/notifications/devices`. `public/sw.js` displays background pushes and opens `/orders?highlight=<orderId>` when clicked. Firebase Admin sends order/status notifications to registered tokens and prunes invalid tokens after multicast failures.

The backend token schema accepts `web`, `android`, and `ios` platforms. **This repository does not include native Android or iOS applications or their Firebase SDK code.** A native app must obtain its own FCM token with the platform SDK and call the device registration API before that platform can receive pushes. Browser notifications require HTTPS in deployment (localhost is suitable for development).

## Current scope and production checklist

### Implemented

- Product listing and product lookup.
- Cart/wishlist, client-side search controls, catalog filtering and sorting.
- Validated demo checkout, stock reservation, order archive, and order status/restock transitions.
- MongoDB repository with local JSON fallback.
- Elasticsearch search/index code and offline fallback.
- Firebase Admin dispatch code, Web FCM registration, service-worker display, and delivery logs.
- PDF receipt, CSV/JSON downloads, and health reporting.

### Not implemented / required before accepting customers

- Customer registration, secure login, password reset, account pages, or role-based access.
- A payment provider, payment authorization/capture/refund flow, or verified payment webhooks. Never store raw card numbers or CVVs in MongoDB; use a payment provider's hosted/tokenized flow.
- A production shipping/tax configuration. The demo currently uses USD and a fixed 8% tax calculation.
- Native Android/iOS applications. Only the server-side FCM token registry and dispatch accommodate those platform labels.
- Authentication/authorization and rate limits for APIs. In particular, order updates, device listing, notification dispatch, and reindex routes must be protected before public deployment.
- A deployed live demo. No public application URL is configured.
- Production monitoring, backups, privacy/terms pages, and operational incident procedures.

For production, choose and configure a payment provider and business/tax rules, implement customer authentication and authorization, require MongoDB instead of silently falling back to a local file, protect administrative APIs, configure real service credentials in the deployment secret store, and test the complete checkout/webhook path. Never commit `.env.local`, database URIs, Firebase private keys, or FCM tokens.

## Live demo and source

- **Live demo:** not deployed.
- **Source:** this repository.
- **Local storefront:** `http://localhost:3000` after `npm run dev`.

## Assessment and authorship

This README describes the implementation currently present in this repository; it does not claim that unimplemented account/payment features exist. Review and understand the code before presenting it, and disclose any assistance in accordance with the assessment's authorship and AI-use rules.
