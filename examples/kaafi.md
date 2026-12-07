# KAAFI Microfinance (`kaafi`)

- **Status:** `in-development`
- **Geo-Blocked:** `receipt.ebirr.com` is globally reachable; `transactioninfo.ebirr.com` resolves on Ethiopian DNS only
- **Allowlisted Hosts:** `receipt.ebirr.com`, `transactioninfo.ebirr.com`
- **Endpoint Template:** `https://receipt.ebirr.com/kaafimf/{token}`
- **Response Type:** `html`
- **Example Token:** `abc123def` (from `kaafimf/abc123def`)

## Request

```bash
curl -X POST http://localhost:8080/relay/fetch \
  -H "Authorization: Bearer $CHEKI_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://receipt.ebirr.com/kaafimf/abc123def",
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
