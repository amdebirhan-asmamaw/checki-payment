# cheki (`payment-verification-relay`) API Documentation

> **Service:** `payment-verification-relay` (package `cheki`, v1.6.0)
> **Entrypoint:** [`src/server.ts`](./src/server.ts) → [`src/service/handler.ts`](./src/service/handler.ts)

`cheki` is a lightweight, framework-free Node.js HTTP fetch relay designed to run on an Ethiopian network so geo-restricted Ethiopian bank and mobile-money receipt endpoints (such as Telebirr and M-Pesa) can be fetched safely from a single allowlisted relay.

All receipt parsing, QR decoding, verification gating, and deposit matching live in the caller's backend; this service strictly authenticates callers and relays allowlisted HTTPS `GET` requests.

> **Note on Legacy Endpoints:** Earlier versions of `cheki` exposed `POST /verify`, `POST /verify/batch`, and `GET /banks` (still referenced in `README.md`). Those routes were removed when the service was refactored into `payment-verification-relay` and now return `404 NOT_FOUND`.

---

## Table of Contents

1. [Configuration & Runtime](#configuration--runtime)
2. [Request Routing & Common Headers](#request-routing--common-headers)
3. [Authentication](#authentication)
4. [Endpoints](#endpoints)
   - [`GET /health`](#get-health)
   - [`POST /relay/fetch`](#post-relayfetch)
   - [`GET /telebirr/receipt/:ref`](#get-telebirrreceiptref)
5. [Error Reference](#error-reference)
6. [Allowlisted Upstream Hosts](#allowlisted-upstream-hosts)
8. [Standalone Telebirr Passthrough (`release/`)](#standalone-telebirr-passthrough-release)

---

## Configuration & Runtime

| Environment Variable | Default | Description |
|---|---|---|
| `RELAY_API_KEY` / `CHEKI_API_KEY` | Unset (auth off) | Optional shared Bearer secret. Reads `RELAY_API_KEY` first, falling back to `CHEKI_API_KEY` (trimmed). When unset, `/relay/fetch` accepts unauthenticated requests and a warning is logged at startup. When set, it must be at least 16 characters or the service refuses to start. |
| `PORT` | `8080` | TCP port to listen on. |
| `HOST` | `0.0.0.0` | Network interface to bind. |

- **Access Logging:** Every request except `/health` is logged to stdout in the format `<METHOD> <URL> <STATUS> <DURATION>ms`.

---

## Request Routing & Common Headers

- **Trailing Slash Normalization:** Trailing slashes are stripped from the URL pathname before routing (e.g., `/health/` → `/health`, `/relay/fetch/` → `/relay/fetch`).
- **Response Headers:** All JSON responses include:
  - `Content-Type: application/json; charset=utf-8`
  - `Cache-Control: no-store`
- **Evaluation Order:**
  1. `GET /health` → `200 OK`
  2. `GET /telebirr/receipt/:ref` (with optional auth when a key is configured and method `GET`) → upstream Telebirr HTML response or JSON error
  3. Any path other than `/relay/fetch` (including non-`GET` requests to `/health` and removed legacy routes) → `404 NOT_FOUND`
  4. Bearer token verification on `/relay/fetch` (only when a key is configured) → `401 UNAUTHORIZED`
  5. HTTP method check (`POST` only) on `/relay/fetch` → `405 METHOD_NOT_ALLOWED`
  6. Relay fetch execution → `200` / `400` / `403` / `413` / `502` / `504`

---

## Authentication

- `GET /health` is **public** (no authentication required).
- When `RELAY_API_KEY` / `CHEKI_API_KEY` is set, `POST /relay/fetch` requires a matching Bearer token header (when unset, no auth is checked):

```http
Authorization: Bearer <your-api-key>
```

- The `Bearer` prefix is matched case-insensitively, the token is trimmed, and comparison uses `crypto.timingSafeEqual` (after verifying equal byte length).
- Missing, malformed, or mismatched tokens receive `401 Unauthorized`.

---

## Endpoints

### `GET /health`

Liveness probe returning service identity and the number of currently allowlisted bank/wallet hosts.

- **Authentication:** None
- **Method:** `GET` only (other methods on `/health` return `404 NOT_FOUND`)

#### Request

```bash
curl -s http://localhost:8080/health
```

#### Response (`200 OK`)

| Field | Type | Description |
|---|---|---|
| `status` | `"ok"` | Service liveness status. |
| `service` | `"payment-verification-relay"` | Service identifier. |
| `allowlistedHosts` | `number` | Number of unique `host` entries currently in the SSRF allowlist (currently `16`). |

```json
{
  "status": "ok",
  "service": "payment-verification-relay",
  "allowlistedHosts": 16
}
```

---

### `POST /relay/fetch`

Relays an HTTPS `GET` request to an allowlisted bank or mobile-money receipt URL and returns the upstream HTTP status, headers, final URL, and raw response body encoded in Base64.

- **Authentication:** `Authorization: Bearer <apiKey>` (required only when a key is configured)
- **Max Request Body Size:** `16 KB` (`16,384` bytes)

#### Request Body (`application/json`)

Must be a non-array JSON object.

| Field | Type | Required | Constraints / Default | Description |
|---|---|---|---|---|
| `url` | `string` | Yes | Non-empty `https://` URL, no embedded credentials, host in allowlist | Target bank/wallet receipt URL to fetch. |
| `headers` | `Record<string, string>` | No | Filtered to allowlisted header names; values max `1024` chars; `\r`/`\n` rejected | Optional outbound request headers forwarded to the upstream bank endpoint. |
| `timeoutMs` | `number` | No | Integer clamped to `[1000, 35000]`; default `15000` | Total timeout in milliseconds covering redirects and body download. |
| `maxBytes` | `number` | No | Integer clamped to `[1024, 8388608]`; default `2097152` (`2 MiB`) | Maximum upstream response body size in bytes (up to `8 MiB`). |

##### Outbound Header Filtering

Only the following header names (matched case-insensitively) are forwarded to the upstream server; all other headers (e.g., `Host`, `Cookie`) and non-string or multi-line values are silently dropped:

- `accept`
- `accept-language`
- `authorization`
- `origin`
- `referer`
- `user-agent`
- `x-app-id`
- `x-app-version`

##### Upstream Redirect & Security Behavior

- Every URL—including each `Location` hop—must pass `assertAllowedUrl` (`https:` scheme only, no `username`/`password`, `URL.host` in `allowedHosts()`).
- Up to **3** `3xx` redirects are followed manually (`redirect: "manual"`). Exceeding 3 redirects fails with `502 UPSTREAM_NETWORK_ERROR`.
- If a `3xx` response has no `Location` header, that `3xx` status and empty body are returned directly.
- On cross-origin redirects, `Authorization`, `Proxy-Authorization`, and `Cookie` headers are stripped before requesting the next hop.
- Non-2xx upstream responses (e.g., bank `404` or `500`) still return HTTP `200` from `/relay/fetch` with `ok: true` and the upstream `status` code inside the JSON payload.

#### Example Request

```bash
curl -X POST http://localhost:8080/relay/fetch \
  -H "Authorization: Bearer $CHEKI_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://mb.cbe.com.et/api/v1/transactions/public/transaction-detail/FT26SAMPLE01",
    "headers": {
      "Accept": "application/json",
      "X-App-ID": "example-app"
    },
    "timeoutMs": 15000,
    "maxBytes": 2097152
  }'
```

#### Success Response (`200 OK`)

| Field | Type | Description |
|---|---|---|
| `ok` | `true` | Indicates the relay reached the upstream server and read the response within limits. |
| `status` | `number` | HTTP status code returned by the upstream bank endpoint. |
| `contentType` | `string` | Upstream `content-type` header (or `""` if absent). |
| `headers` | `Record<string, string>` | Response headers returned by the upstream bank endpoint. |
| `url` | `string` | Final URL fetched after any redirects. |
| `bodyBase64` | `string` | Raw upstream response body bytes encoded as Base64. |
| `durationMs` | `number` | Elapsed fetch duration in milliseconds. |

```json
{
  "ok": true,
  "status": 200,
  "contentType": "application/json",
  "headers": {
    "content-type": "application/json",
    "x-bank-trace": "trace-1"
  },
  "url": "https://mb.cbe.com.et/api/v1/transactions/public/transaction-detail/FT26SAMPLE01",
  "bodyBase64": "eyJhbW91bnQiOjEwMH0=",
  "durationMs": 142
}
```

#### Relay Fetch Error Response Shape

All error responses from `handleRelayFetch` share this JSON structure:

```json
{
  "ok": false,
  "errorCode": "HOST_NOT_ALLOWED",
  "message": "Refusing to contact a host that is not a known bank receipt endpoint.",
  "retryable": false
}
```

---

### `GET /telebirr/receipt/:ref`

Direct Telebirr-only passthrough endpoint ([`src/relay/telebirr-handler.ts`](./src/relay/telebirr-handler.ts)). Fetches `https://transactioninfo.ethiotelecom.et/receipt/{REF}` via `safeFetch` and returns Ethio Telecom's HTTP status code, `Content-Type`, and raw HTML body directly (not wrapped in Base64 JSON).

- **Authentication:** Optional. Required only when `RELAY_API_KEY` / `CHEKI_API_KEY` is configured; accepts `Authorization: Bearer <apiKey>` or `X-Api-Key: <apiKey>`.
- **Path Parameter:**
  - `ref`: Telebirr receipt reference matching `/^[A-Z0-9]{6,20}$/` (case-insensitive; trimmed and uppercased). Invalid values return `400 BAD_REQUEST`.
- **Query Parameter:**
  - `timeoutMs` *(optional)*: Integer clamped to `[1000, 35000]`; defaults to `15000`.

#### Example Request

```bash
curl -i http://localhost:8080/telebirr/receipt/DGS1BJ2WJ3 \
  -H "Authorization: Bearer $CHEKI_API_KEY"
```

#### Response

- **Success / Upstream Response:** Returns Ethio Telecom's upstream HTTP status code (e.g., `200`, `404`), `Content-Type` (default `text/html; charset=utf-8`), `Cache-Control: no-store`, and the raw HTML response body.
- **Validation / Relay Errors:** Returns JSON `{ ok: false, errorCode, message, retryable }` (`400 BAD_REQUEST`, `401 UNAUTHORIZED`, `405 METHOD_NOT_ALLOWED`, `413 RESPONSE_TOO_LARGE`, `502 UPSTREAM_NETWORK_ERROR`, `504 UPSTREAM_TIMEOUT`).

---

## Error Reference

| HTTP Status | `errorCode` | `retryable` | Cause |
|---|---|---|---|
| `400` | `BAD_REQUEST` | `false` | Malformed JSON, non-object JSON payload (e.g., `[]`), or missing/empty `url` string. |
| `401` | `UNAUTHORIZED` | — | Missing, malformed, or invalid `Authorization: Bearer <key>` header. |
| `403` | `HOST_NOT_ALLOWED` | `false` | URL (or redirect `Location`) is invalid, not `https://`, includes credentials, or its `host` is not in the allowlist. |
| `404` | `NOT_FOUND` | — | Unknown path, non-`GET` request to `/health`, or removed legacy endpoints (`/verify`, `/verify/batch`, `/banks`). |
| `405` | `METHOD_NOT_ALLOWED` | — | Authenticated request to `/relay/fetch` using an HTTP method other than `POST`. |
| `413` | `BAD_REQUEST` | `false` | Inbound JSON request body exceeds `16 KB` (`16,384` bytes). |
| `413` | `RESPONSE_TOO_LARGE` | `false` | Upstream bank response exceeds the clamped `maxBytes` limit. |
| `500` | `INTERNAL_ERROR` | — | Unexpected unhandled server error. |
| `502` | `UPSTREAM_NETWORK_ERROR` | `true` | Upstream DNS/TLS/socket failure, or upstream exceeded `3` redirects. |
| `504` | `UPSTREAM_TIMEOUT` | `true` | Upstream bank request exceeded `timeoutMs` or was aborted. |

---

## Allowlisted Upstream Hosts

The allowlist is built at runtime by [`allowedHosts()`](./src/lib/security/hosts.ts) from supported (`status !== "deprecated"` and `parser` present) format endpoints in [`src/lib/manifest/banks.json`](./src/lib/manifest/banks.json), plus `transactioninfo.ebirr.com`. Matching checks `URL.host` (lowercase hostname + explicit non-default port).

| Allowlisted `host` | Bank / Wallet | Manifest Status | Geo-Blocked (Ethiopia IP Required) |
|---|---|---|---|
| `mb.cbe.com.et` | Commercial Bank of Ethiopia (`cbe`, `cbe-new`) | `live` | No |
| `apps.cbe.com.et:100` | Commercial Bank of Ethiopia (`cbe`) | `live` | No |
| `transactioninfo.ethiotelecom.et` | Telebirr (`telebirr`) | `live` | **Yes** |
| `cs.bankofabyssinia.com` | Bank of Abyssinia (`boa`) | `live` | No |
| `m-pesabusiness.safaricom.et` | M-Pesa Ethiopia (`mpesa`) | `live` | **Yes** |
| `receipts.dashenbanksc.com` | Dashen Bank (`dashen`) | `live` | No |
| `awashpay.awashbank.com:8225` | Awash Bank (`awash`) | `live` | No |
| `cbepay1.cbe.com.et` | CBE Birr (`cbebirr`) | `live` | No |
| `receipts.siinqeebank.com:871` | Siinqee Bank (`siinqee`) | `live` | No |
| `receipt.ebirr.com` | eBirr (`ebirr`), Siinqee (`siinqee`), Nib (`nib`), Ahadu (`ahadu`), KAAFI (`kaafi`) | `live` / `in-development` | No |
| `transactioninfo.ebirr.com` | eBirr / Kaafi (Ethiopian-DNS-only host explicitly added in `hosts.ts`) | — | Ethiopian DNS |
| `transinfo.wegagenbanksc.com.et:8011` | Wegagen Bank (`wegagen`) | `live` | No |
| `online.bunnabanksc.com` | Bunna International Bank (`bunna`) | `live` | No |
| `receipt-backend.zamzambank.com.et` | ZamZam Bank (`zamzam`) | `live` | No |
| `share.zemenbank.com` | Zemen Bank (`zemen`) | `in-development` | No |
| `receipt.ahadubank.com` | Ahadu Bank (`ahadu`) | `in-development` | No |

---

## Standalone Telebirr Passthrough (`release/`)

In addition to the main TypeScript relay (`src/server.ts`), the repository ships two lightweight standalone Telebirr-only passthrough implementations under [`release/node/app.cjs`](./release/node/app.cjs) and [`release/php/index.php`](./release/php/index.php):

- **Auth:** Optional (`CHEKI_API_KEY` env var in Node; `config['api_key']` or `CHEKI_API_KEY` in PHP). If set, accepts `Authorization: Bearer <key>` or `X-Api-Key: <key>`.
- **`GET /health`**
  - Returns `200 OK` with `{"status":"ok"}`.
  - In `release/node/app.cjs`, non-`GET` methods on `/health` return `405` (`{"error":"Method not allowed."}`). In `release/php/index.php`, any method on `/health` returns `200` (`{"status":"ok"}`).
- **`GET /telebirr/receipt/{REF}`**
  - Validates `{REF}` against `/^[A-Z0-9]{6,20}$/` (case-insensitive input is trimmed and uppercased; invalid refs return `400 {"error":"Invalid receipt code."}`).
  - Fetches `https://transactioninfo.ethiotelecom.et/receipt/{REF}` (no off-host redirects allowed) and returns Ethio Telecom's HTTP status code, `Content-Type`, and raw HTML body unchanged.
  - Errors: `401` (`Unauthorized.`), `404` (`Not found.`), `405` (`Method not allowed.`), `502` (`Upstream redirected elsewhere.` or `Telebirr could not be reached.`), `504` (`Telebirr did not answer in time.`).
  - `release/node/app.cjs` also supports `BASE_PATH` prefix stripping and `UPSTREAM_TIMEOUT_MS` (default `15000`).

