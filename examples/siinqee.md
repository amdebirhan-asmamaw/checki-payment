# Siinqee Bank (`siinqee`)

- **Status:** `live` *(beta)*
- **Geo-Blocked:** No
- **Allowlisted Hosts:** `receipts.siinqeebank.com:871` (current), `receipt.ebirr.com` (legacy)

---

## 1. Current Format (`siinqee-bank-receipt`)

- **Endpoint Template:** `https://receipts.siinqeebank.com:871/generate/{ref}`
- **Response Type:** `html` *(also occasionally serves PDF depending on receipt)*
- **Example Reference:** `SYN000a000000001` *(case-sensitive)*

> **Note:** Siinqee receipt links have a low per-link view limit (~5 views), so callers should cache confirmed responses and avoid automatic retries.

### Request

```bash
curl -X POST http://localhost:8080/relay/fetch \
  -H "Authorization: Bearer $CHEKI_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://receipts.siinqeebank.com:871/generate/SYN000a000000001",
    "headers": {
      "Accept": "text/html,application/xhtml+xml"
    }
  }'
```

---

## 2. Legacy Format (`siinqee-ebirr`)

- **Endpoint Template:** `https://receipt.ebirr.com/siinqee/{ref}`
- **Response Type:** `html`

### Request

```bash
curl -X POST http://localhost:8080/relay/fetch \
  -H "Authorization: Bearer $CHEKI_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://receipt.ebirr.com/siinqee/abc123def"
  }'
```

## Decoding the Relay Response

```js
const data = await response.json();
if (data.ok && data.status === 200) {
  const bytes = Buffer.from(data.bodyBase64, "base64");
  // Parse HTML (or PDF if bytes start with "%PDF")
}
```
