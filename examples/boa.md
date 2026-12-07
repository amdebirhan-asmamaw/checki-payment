# Bank of Abyssinia (`boa`)

- **Status:** `live`
- **Geo-Blocked:** No
- **Allowlisted Host:** `cs.bankofabyssinia.com`
- **Endpoint Template:** `https://cs.bankofabyssinia.com/api/onlineSlip/getDetails/?id={ref}{account}`
- **Response Type:** `json`
- **Inputs:** `ref` (e.g. `FT25SAMPLE06`) + `account` (last **5** digits of the account on the receipt)

## Request

```bash
curl -X POST http://localhost:8080/relay/fetch \
  -H "Authorization: Bearer $CHEKI_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://cs.bankofabyssinia.com/api/onlineSlip/getDetails/?id=FT25SAMPLE0612345",
    "headers": {
      "Accept": "application/json"
    }
  }'
```

## Decoding the Relay Response

```js
const data = await response.json();
if (data.ok && data.status === 200) {
  const slipJson = JSON.parse(Buffer.from(data.bodyBase64, "base64").toString("utf8"));
}
```
