# Wegagen Bank (`wegagen`)

- **Status:** `live` *(beta)*
- **Geo-Blocked:** No
- **Allowlisted Host:** `transinfo.wegagenbanksc.com.et:8011`
- **Endpoint Template:** `https://transinfo.wegagenbanksc.com.et:8011/sms_wega/txn/{ref}`
- **Response Type:** `json`
- **Example Reference (24-char share ID):** `000SAMP26000000000000001` (from share link `https://transinfo.wegagenbanksc.com.et:8183/?id=000SAMP26000000000000001`)

> **Note:** Only the 24-character share ID works as a lookup key; the 16-character reference printed on the receipt alone is not sufficient. Sending `Accept: application/json` ensures JSON (or structured error) rather than `text/plain` on not-found responses.

## Request

```bash
curl -X POST http://localhost:8080/relay/fetch \
  -H "Authorization: Bearer $CHEKI_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://transinfo.wegagenbanksc.com.et:8011/sms_wega/txn/000SAMP26000000000000001",
    "headers": {
      "Accept": "application/json"
    }
  }'
```

## Decoding the Relay Response

```js
const data = await response.json();
if (data.ok && data.status === 200) {
  const text = Buffer.from(data.bodyBase64, "base64").toString("utf8");
  // Unknown share IDs return "Transaction not found in Daily or History"
  const record = text.startsWith("{") ? JSON.parse(text) : null;
}
```
