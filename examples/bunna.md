# Bunna International Bank (`bunna`)

- **Status:** `live` *(beta)*
- **Geo-Blocked:** No
- **Allowlisted Host:** `online.bunnabanksc.com`
- **Endpoint Template:** `https://online.bunnabanksc.com/st_backend/api/v1/advice?data={ref}`
- **Response Type:** `json`
- **Input:** URL-encoded opaque Base64 token extracted from the `#/` fragment of a Bunna receipt link (`https://online.bunnabanksc.com/receipt/#/{token}`) or receipt QR (`https://online.bunnabanksc.com/#/receipt-v2/{token}`)

## Request

```bash
curl -X POST http://localhost:8080/relay/fetch \
  -H "Authorization: Bearer $CHEKI_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://online.bunnabanksc.com/st_backend/api/v1/advice?data=EXAMPLE_URL_ENCODED_BASE64_TOKEN",
    "headers": {
      "Accept": "application/json"
    }
  }'
```

## Decoding the Relay Response

```js
const data = await response.json();
if (data.ok && data.status === 200) {
  const payload = JSON.parse(Buffer.from(data.bodyBase64, "base64").toString("utf8"));
  // payload.status === "SUCCESS" with payload.receipt, or "FAILURE"
}
```
