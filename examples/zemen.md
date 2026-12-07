# Zemen Bank (`zemen`)

- **Status:** `in-development`
- **Geo-Blocked:** No
- **Allowlisted Host:** `share.zemenbank.com`
- **Endpoint Template:** `https://share.zemenbank.com/rt/{ref}/pdf`
- **Response Type:** `pdf`
- **Example Reference:** `ZM12345678`

## Request

```bash
curl -X POST http://localhost:8080/relay/fetch \
  -H "Authorization: Bearer $CHEKI_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://share.zemenbank.com/rt/ZM12345678/pdf",
    "maxBytes": 5242880
  }'
```

## Decoding the Relay Response

```js
const data = await response.json();
if (data.ok && data.status === 200) {
  const pdfBuffer = Buffer.from(data.bodyBase64, "base64");
}
```
