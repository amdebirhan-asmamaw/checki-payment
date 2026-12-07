# Ahadu Bank (`ahadu`)

- **Status:** `in-development`
- **Geo-Blocked:** No
- **Allowlisted Hosts:** `receipt.ahadubank.com`, `receipt.ebirr.com`

---

## 1. Ahadu Bank Receipt (`ahadu-bank-pdf`)

- **Endpoint Template:** `https://receipt.ahadubank.com/digitalReceiptIPS?es={ref}`
- **Response Type:** `pdf` (note: bank manifest top-level lists `html`, format entry lists `pdf`)
- **Example:** `https://receipt.ahadubank.com/digitalReceiptIPS?es=XXXXXXXXXXXXXXXXXXXXXXXXXX`

```bash
curl -X POST http://localhost:8080/relay/fetch \
  -H "Authorization: Bearer $CHEKI_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://receipt.ahadubank.com/digitalReceiptIPS?es=XXXXXXXXXXXXXXXXXXXXXXXXXX",
    "maxBytes": 5242880
  }'
```

---

## 2. eBirr Tenant Receipt (`ebirr-ahadu`)

- **Endpoint Template:** `https://receipt.ebirr.com/ahadu/{token}`
- **Response Type:** `html`

```bash
curl -X POST http://localhost:8080/relay/fetch \
  -H "Authorization: Bearer $CHEKI_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://receipt.ebirr.com/ahadu/abc123def",
    "headers": {
      "Accept": "text/html,application/xhtml+xml"
    }
  }'
```

## Decoding the Relay Response

```js
const data = await response.json();
if (data.ok && data.status === 200) {
  const bytes = Buffer.from(data.bodyBase64, "base64");
}
```
