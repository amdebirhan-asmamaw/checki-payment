# Awash Bank (`awash`)

- **Status:** `live`
- **Geo-Blocked:** No
- **Allowlisted Host:** `awashpay.awashbank.com:8225`
- **Endpoint Template:** `https://awashpay.awashbank.com:8225/-{ref}`
- **Response Type:** `html`
- **Example Reference:** `2KDL95XE81-4U0000` (from share link `https://awashpay.awashbank.com:8225/-2KDL95XE81-4U0000`)

## Request

```bash
curl -X POST http://localhost:8080/relay/fetch \
  -H "Authorization: Bearer $CHEKI_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://awashpay.awashbank.com:8225/-2KDL95XE81-4U0000",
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
