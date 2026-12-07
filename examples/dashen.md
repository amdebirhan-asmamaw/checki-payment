# Dashen Bank (`dashen`)

- **Status:** `live`
- **Geo-Blocked:** No
- **Allowlisted Host:** `receipts.dashenbanksc.com`
- **Endpoint Template:** `https://receipts.dashenbanksc.com/receipt/{ref}`
- **Response Type:** `html`
- **Example Reference:** `B22WDTI00SAMPLE1`

> **Note:** Legacy `dashen-superapp-pdf` links are deprecated and not allowlisted for direct fetch; extract the `FT` reference from old links and request the current `receipts.dashenbanksc.com` endpoint.

## Request

```bash
curl -X POST http://localhost:8080/relay/fetch \
  -H "Authorization: Bearer $CHEKI_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://receipts.dashenbanksc.com/receipt/B22WDTI00SAMPLE1",
    "headers": {
      "Accept": "text/html,application/xhtml+xml"
    }
  }'
```

## Decoding the Relay Response

```js
const data = await response.json();
if (data.ok && data.status === 200) {
  const html = Buffer.from(data.bodyBase64, "base64").toString("utf8");
}
```
