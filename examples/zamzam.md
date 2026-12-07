# ZamZam Bank (`zamzam`)

- **Status:** `live` *(beta)*
- **Geo-Blocked:** No
- **Allowlisted Host:** `receipt-backend.zamzambank.com.et`
- **Endpoint Template:** `https://receipt-backend.zamzambank.com.et/api/v1/invoice/{ref}`
- **Response Type:** `json`
- **Required Header:** `Authorization: Basic enpibW9iOnp6YkAxMiMyMDI0` (public app credential `zzbmob:zzb@12#2024` shipped by ZamZam's public receipt web app; without it the endpoint returns `401`)
- **Example Receipt ID:** `12345678` (numeric ID at the end of `https://receipt.zamzambank.com.et/receipt/12345678`)

## Request

```bash
curl -X POST http://localhost:8080/relay/fetch \
  -H "Authorization: Bearer $CHEKI_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://receipt-backend.zamzambank.com.et/api/v1/invoice/12345678",
    "headers": {
      "Accept": "application/json",
      "Authorization": "Basic enpibW9iOnp6YkAxMiMyMDI0"
    }
  }'
```

## Decoding the Relay Response

```js
const data = await response.json();
if (data.ok && data.status === 200) {
  // Returns a JSON object for a known id, or `null` for an unknown id
  const invoice = JSON.parse(Buffer.from(data.bodyBase64, "base64").toString("utf8"));
}
```
