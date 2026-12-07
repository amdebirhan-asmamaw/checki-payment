# Telebirr (`telebirr`)

- **Status:** `live`
- **Geo-Blocked:** **Yes** — `transactioninfo.ethiotelecom.et` only answers Ethiopian IP addresses (requests from outside Ethiopia typically fail with `504 UPSTREAM_TIMEOUT` or `502 UPSTREAM_NETWORK_ERROR`).
- **Allowlisted Host:** `transactioninfo.ethiotelecom.et`
- **Endpoint Template:** `https://transactioninfo.ethiotelecom.et/receipt/{ref}`
- **Response Type:** `html`
- **Example Reference:** `DET0SAMPLE`

---

## Option 1: Main Relay (`POST /relay/fetch`)

Use this when running the main `cheki` service (`src/server.ts` / Docker):

```bash
curl -X POST http://localhost:8080/relay/fetch \
  -H "Authorization: Bearer $CHEKI_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://transactioninfo.ethiotelecom.et/receipt/DET0SAMPLE",
    "headers": {
      "Accept": "text/html,application/xhtml+xml"
    },
    "timeoutMs": 15000
  }'
```

### Decoding the Relay Response

```js
const data = await response.json();
if (data.ok && data.status === 200) {
  const html = Buffer.from(data.bodyBase64, "base64").toString("utf8");
  // Unknown/invalid references contain "This request is not correct"
  // or lack "telebirr receipt".
}
```

---

## Option 2: Standalone Telebirr Passthrough (`release/`)

If you deployed the standalone Telebirr-only passthrough ([`release/node/app.cjs`](../release/node/app.cjs) or [`release/php/index.php`](../release/php/index.php)), call:

```bash
curl -i http://localhost:8080/telebirr/receipt/DET0SAMPLE \
  -H "Authorization: Bearer $CHEKI_API_KEY"
```

- Accepts `Authorization: Bearer <key>` or `X-Api-Key: <key>` (optional if `CHEKI_API_KEY` / `api_key` is unset).
- Validates `{ref}` against `/^[A-Z0-9]{6,20}$/` (trimmed and uppercased).
- Returns Ethio Telecom's upstream status code, `Content-Type`, and raw HTML body directly (no Base64 wrapper).

---

## Receipt QR & HTML Notes

- **Receipt QR (`telebirr-receipt-qr`):** The QR on an in-app Telebirr receipt encodes Base64 → ASCII hex EMVCo-style TLV (validated by CRC-16/CCITT-FALSE tag `63`) containing the 10-character transaction number (`^[A-Z0-9]{10}$`) inside tag `81` → inner tag `0x00`. Decode the reference first, then fetch `https://transactioninfo.ethiotelecom.et/receipt/{ref}`.
- **HTML Structure:** Valid pages contain three tables: payer/credited-party info & transaction status, invoice details (invoice no, payment date, settled amount, fees, total paid), and payment metadata (amount in words, mode, reason, channel).
