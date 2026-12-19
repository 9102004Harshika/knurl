# SPEC — VersionNext Commerce

## Goals
- Deliver a responsive, full-stack E-commerce web app demonstrating REST API architecture, MongoDB persistence, Elasticsearch product search, Browser Notification API alerts, and FCM mobile push notification backend service (Android & iOS).
- Maintain clean separation across UI components, API routes, and service layers (`db`, `search`, `notifications`).
- Clearly distinguish live integrations from fallback/mock modes when external credentials or services are unavailable.

## Users
- **Shopper**: browses catalog, searches/filters products, places quick orders, receives web push confirmations, views order history.
- **Mobile Reviewer / Engineer**: inspects FCM device token registration, push payload dispatch logs, live/mock service health, and Android/iOS integration architecture docs.

## Core Requirements (from PDF)
| Module | Requirements |
|---|---|
| 1. Product Listing | Fetch products from MongoDB via REST API; display image, name, description, price, category; responsive grid; loading & error states |
| 2. Product Search (ES) | Search bar on listing page; search by name & category via Elasticsearch; dynamic results; empty/no-results state |
| 3. Order Management | Buy Now button per product; customer details form; order processing API; persist order in MongoDB; generate unique Order ID; order confirmation UI |
| 4. Web Push Notification | Request browser Notification permission; trigger browser notification on order success with Order ID + message; handle denied/unavailable states gracefully |
| 5. FCM Push (Android/iOS) | Configure FCM service; backend notification API; payload with `title`, `message`, `orderId`; document token generation/storage, foreground/background handling, Android & iOS setup; mock clearly labeled if credentials absent |

## Data Models
- **Product**: `id`, `sku`, `name`, `slug`, `description`, `price`, `compareAtPrice?`, `category`, `imageUrl`, `rating`, `reviewCount`, `stock`, `tags[]`, `specs` (Record<string,string>), `createdAt`
- **Order**: `orderId` (unique `ORD-YYYYMMDD-XXXX`), `items[]` (`productId`, `name`, `price`, `quantity`, `imageUrl`), `subtotal`, `tax`, `total`, `customer` (`name`, `email`, `phone`, `address`, `city`, `postalCode`), `status` (`confirmed` | `processing` | `shipped` | `delivered` | `cancelled`), `notifications` (`web`, `fcm` status/mode/timestamp), `createdAt`
- **DeviceToken**: `id`, `token`, `platform` (`android` | `ios` | `web`), `deviceName`, `userEmail?`, `active`, `createdAt`, `lastSeenAt`
- **NotificationLog**: `id`, `orderId`, `channel` (`web` | `fcm`), `mode` (`live` | `mock`), `title`, `message`, `payload`, `targetsCount`, `status` (`sent` | `denied` | `failed` | `skipped`), `createdAt`

## REST APIs
- `GET /api/health` — live/fallback status for MongoDB, Elasticsearch, and FCM
- `GET /api/products` — paginated listing with `?category=&sort=&minPrice=&maxPrice=`
- `GET /api/products/[id]` — single product detail
- `GET /api/search?q=&category=&sort=&minPrice=&maxPrice=` — Elasticsearch `multi_match` query (with clear fallback header/field)
- `POST /api/search/reindex` — re-index MongoDB products into Elasticsearch
- `POST /api/orders` — validate input (Zod), persist order, trigger FCM push service, return order + notification dispatch result
- `GET /api/orders` — list orders (optional `?orderId=&email=` filter)
- `GET /api/orders/[orderId]` — single order details
- `PATCH /api/orders/[orderId]` — update status / cancel order
- `POST /api/notifications/devices` — register FCM device token
- `GET /api/notifications/devices` — list registered device tokens
- `DELETE /api/notifications/devices/[id]` — remove device token
- `POST /api/notifications/fcm` — manually trigger FCM notification payload (`title`, `message`, `orderId`)
- `GET /api/notifications/logs` — notification dispatch audit log

## Core Flows
1. Splash logo (animated SVG draw-in → scale/fade) → Catalog landing.
2. Fetch catalog via `/api/products` → render responsive grid with skeletons/errors.
3. Search bar (debounced) → `/api/search` → highlight matches, category facets, empty state with clear button.
4. Click product → Quick-view / detail drawer or page with specs, stock, quantity.
5. Click Buy Now → Checkout drawer/modal with customer details form, validation, live summary, notification permission prompt.
6. Submit order → `POST /api/orders` → unique Order ID generated → saved → Web Notification triggered (or denied/unsupported banner) → FCM backend service dispatched → Confirmation view with Order ID + live notification receipt.
7. Mobile Push Console (`/notifications`) → view/register FCM tokens, send test push payload, inspect logs, read Android/iOS foreground/background integration guide.

## Constraints
- Use env vars (`MONGODB_URI`, `ELASTICSEARCH_NODE`, `ELASTICSEARCH_INDEX`, `ELASTICSEARCH_API_KEY`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`); never hardcode secrets.
- Proper HTTP status codes (`200`, `201`, `400`, `404`, `409`, `500`) and structured JSON errors.
- Clean separation: `src/app/api/**`, `src/lib/**`, `src/components/**`, `src/types/**`.
- Strictly mark mock/fallback behavior in both API payloads and UI.

---

## Phase 2 — Critical User Review

### Gaps, Friction & Missing States
- **Empty states**: no products match search/filters; no orders placed yet; no FCM device tokens registered; no notification logs yet.
- **Loading states**: initial catalog skeleton cards; search-in-flight indicator; order submit spinner with disabled button to prevent double orders; reindex spinner.
- **Error states**: API failure banners with retry button; inline form validation per field; out-of-stock guard; invalid Order ID lookup 404 screen.
- **Offline / degraded states**: `navigator.onLine` banner; transparent degraded-mode pill when MongoDB/Elasticsearch/FCM run in local fallback or mock mode.
- **Notification edge cases**: browser API missing (`typeof Notification === 'undefined'`); permission `denied` (show actionable instructions instead of silent failure); permission `default` (soft opt-in banner before checkout).
- **Double-submit & stock safety**: idempotent disable on submit, server-side price/total recomputation (never trust client price), stock validation.

### Extra Features (10 High-Value Additions)
1. **Faceted filters & sorting** — Category pills, price range filter, in-stock toggle, and sort selector (relevance/price/rating) make discovery effortless beyond raw text search.
2. **Slide-out multi-item cart & quick Buy Now** — Supports both single-click Buy Now and multi-item checkout with quantity controls and persistent local storage.
3. **Wishlist / saved items** — One-click save toggle persisted locally so shoppers can bookmark products across sessions.
4. **Orders history & receipt export (CSV/JSON)** — Dedicated `/orders` page with status filter, order cancellation (with undo toast), and downloadable order receipt/export.
5. **FCM Push Console & Architecture Guide** — Dedicated `/notifications` hub to register mock Android/iOS tokens, send test payloads, inspect live dispatch logs, and read foreground/background integration steps.
6. **Service Health & Reindex Bar** — Live MongoDB/Elasticsearch/FCM mode indicator with one-click Elasticsearch reindex for transparent evaluation.
7. **Dark / Light theme toggle** — System-aware theme switch with persisted preference and balanced contrast tokens in both modes.
8. **Keyboard shortcuts (`/` search, `Esc` close, `G`+`O` orders, `G`+`N` notifications)** — Fast power-user navigation with a subtle shortcut hint bar.
9. **Undo toast & activity feed** — Reversible cart removals, wishlist toggles, and order cancellations plus a live notification activity popover in the navbar.
10. **Product detail modal & accessibility** — Accessible focus traps, ARIA live regions for search/order announcements, reduced-motion support, and full keyboard navigation.
