# cheki verification service

A private HTTP service that checks Ethiopian bank and wallet payment receipts against each bank's own public receipt page, and returns the same JSON for every bank.

This is a stripped-down fork of [cheki](https://github.com/1RB/cheki) (MIT). Only the verification engine is kept: the bank parsers, the verification gate, the bank manifest, the fetch security and the receipt cache. The web app, OCR, SDKs and CLI were removed.

## Supported banks

CBE, BOA, Dashen, Awash, Siinqee, eBirr, ZamZam, CBE Birr, Bunna, Wegagen, **Telebirr**, M-Pesa. `GET /banks` lists each bank and the inputs it needs.

> **Telebirr and M-Pesa only answer Ethiopian IP addresses.** Run this service on an Ethiopian network (an Ethiopian VPS, or a machine in Ethiopia behind a Cloudflare Tunnel) if you need them. The other banks work from anywhere. When a geo-blocked bank can't be reached, `/verify` returns `502` with a `fallbackUrl`.

## Run

You need Node.js 20 or later.

```bash
npm ci
npm run build
CHEKI_API_KEY=$(openssl rand -hex 32) npm start        # http://0.0.0.0:8080
```

On a hosting platform, use `npm ci && npm run build` as the build command and `npm start` as the start command. The server listens on `PORT` (default `8080`).

### Exposing it from an Ethiopian network with Cloudflare Tunnel

No public IP and no open ports are needed. Outbound bank requests still leave from the Ethiopian machine.

```bash
cloudflared tunnel create cheki
cloudflared tunnel route dns cheki cheki.example.com
cloudflared tunnel run --url http://localhost:8080 cheki
```

### Configuration

| Env | Default | |
|---|---|---|
| `RELAY_API_KEY` / `CHEKI_API_KEY` | unset (auth off) | Optional, 16+ characters when set. Callers then send `Authorization: Bearer <key>` |
| `PORT` / `HOST` | `8080` / `0.0.0.0` | |
| `CHEKI_RATE_LIMIT_VERIFY` | `120` | Receipts per minute per caller IP. Batch items count too |
| `CHEKI_RATE_LIMIT_BATCH` | `20` | Batch requests per minute per caller IP |
| `CHEKI_CACHE` | on | `off` disables the cache of confirmed receipts |
| `CHEKI_CACHE_TTL_MS` / `CHEKI_CACHE_MAX_ENTRIES` | 6 h / 1000 | |

## API

When a key is set, every route except `/health` needs `Authorization: Bearer $CHEKI_API_KEY`.

### `POST /verify`

```json
{ "bank": "telebirr", "reference": "DET0SAMPLE" }
{ "bank": "cbe", "reference": "FT26SAMPLE01", "accountNumber": "1000000006171" }
{ "bank": "cbebirr", "reference": "...", "phoneNumber": "0911..." }
```

The request can also carry `qrData` (the decoded text of a receipt QR code) instead of `reference`.

**200: the bank answered and the receipt was read.**

```json
{
  "success": true,
  "verified": true,
  "bank": "Telebirr",
  "bankCode": "telebirr",
  "reference": "DET0SAMPLE",
  "sourceUrl": "https://transactioninfo.ethiotelecom.et/receipt/DET0SAMPLE",
  "amount": 100,
  "receiverName": "...",
  "receiverAccount": "2519****1234",
  "transactionStatus": "Completed",
  "invoiceNumber": "DET0SAMPLE",
  "settledAmount": 100,
  "date": "...",
  "cached": false
}
```

Treat a receipt as confirmed **only** when `success` and `verified` are both `true`. Then check the `amount` and the receiver (`receiverAccount` / `receiverName`) against what you expected.

**Errors:** `success: false`, with `error` (text for people) and `code` (for code):

| Status | Meaning |
|---|---|
| 400 | Bad input (`field` names it) |
| 404 | Unsupported bank |
| 422 | The bank answered but didn't confirm the receipt. `code` is `notFound`, `gate:amount`, `gate:reference`, `gate:party`, `gate:status`, `unreadable` or `unconfirmed` |
| 502 | The bank couldn't be reached (timeout, outage or geo-block). Retry later |
| 401 / 429 | Bad key, or rate limited (`Retry-After` header) |

### `POST /verify/batch`

`{ "receipts": [ {...}, ... ] }` takes up to 20 receipts. It returns `{ success, results[], total, verified, failed, cached }`. Each row in `results` has the same shape as a `/verify` response, and a failed row also carries its `status`.

### `GET /banks`, `GET /health`

`GET /banks` returns the banks, their receipt formats and required inputs, and a `geoBlocked` flag. `GET /health` returns `{ "status": "ok" }`.

## Develop

```bash
npm run dev        # tsx watch
npm test           # vitest (parsers, QR, manifest, security, service)
npm run typecheck
```

On Windows, run the tests from a path with an uppercase drive letter (`D:\...`). With a lowercase `d:\` vitest loads its runner twice and fails with "Cannot read properties of undefined (reading 'config')".

## License

MIT. See [LICENSE](LICENSE). Original work © the cheki authors.
