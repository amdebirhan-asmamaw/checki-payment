# CBE Birr (`cbebirr`)

- **Status:** `live` *(beta)*
- **Geo-Blocked:** No
- **Allowlisted Host:** `cbepay1.cbe.com.et`
- **Endpoint Template:** `https://cbepay1.cbe.com.et/aureceipt?TID={ref}&PH={phone}`
- **Response Type:** `pdf` (returns an empty HTML ReportViewer shell when `TID`/`PH` do not match)
- **Inputs:**
  - `ref`: Receipt number (e.g. `DTS41AB2C90`)
  - `phone`: Payer phone number (`09XXXXXXXX` or `2519XXXXXXXX`)

## Request

```bash
curl -X POST http://localhost:8080/relay/fetch \
  -H "Authorization: Bearer $CHEKI_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://cbepay1.cbe.com.et/aureceipt?TID=DTS41AB2C90&PH=0911000000",
    "maxBytes": 5242880
  }'
```

## Decoding the Relay Response

```js
const data = await response.json();
if (data.ok && data.status === 200) {
  const body = Buffer.from(data.bodyBase64, "base64");
  // Check data.contentType / body.subarray(0, 4).toString() === "%PDF"
}
```
