# M-Pesa Ethiopia (`mpesa`)

- **Status:** `live` *(beta)*
- **Geo-Blocked:** **Yes** (requires Ethiopian egress IP)
- **Allowlisted Host:** `m-pesabusiness.safaricom.et`
- **Endpoint Template:** `https://m-pesabusiness.safaricom.et/api/receipt/getReceipt?trxNo={ref}`
- **Response Type:** `pdf-in-json` (JSON envelope `{ responseCode, responseDescription, base64Data }` where `base64Data` is a Base64-encoded PDF)
- **Recommended Headers:** `Accept`, `Referer`
- **Example Reference:** `SE12345678`

## Request

```bash
curl -X POST http://localhost:8080/relay/fetch \
  -H "Authorization: Bearer $CHEKI_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://m-pesabusiness.safaricom.et/api/receipt/getReceipt?trxNo=SE12345678",
    "headers": {
      "Accept": "application/json, text/plain, */*",
      "Referer": "https://m-pesabusiness.safaricom.et/"
    },
    "maxBytes": 8388608
  }'
```

## Decoding the Relay Response

```js
const data = await response.json();
if (data.ok && data.status === 200) {
  const envelope = JSON.parse(Buffer.from(data.bodyBase64, "base64").toString("utf8"));
  if (envelope.responseCode === "0" && envelope.base64Data) {
    const pdfBuffer = Buffer.from(envelope.base64Data, "base64");
  }
}
```
