# Commercial Bank of Ethiopia (`cbe`)

- **Status:** `live`
- **Geo-Blocked:** No
- **Allowlisted Hosts:** `mb.cbe.com.et` (current), `apps.cbe.com.et:100` (legacy)

---

## 1. Current Format (`cbe-receipt-id`, JSON)

- **Endpoint Template:** `https://mb.cbe.com.et/api/v1/transactions/public/transaction-detail/{ref}`
- **Response Type:** `json`
- **Required Headers:** `X-App-ID`, `X-App-Version`, `Origin`, `Referer` (all on the relay's outbound header allowlist)
- **Example Receipt ID / Link:** `fHCxExampleRcpt01` (from `https://mbreciept.cbe.com.et/fHCxExampleRcpt01`)

### Request

```bash
curl -X POST http://localhost:8080/relay/fetch \
  -H "Authorization: Bearer $CHEKI_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://mb.cbe.com.et/api/v1/transactions/public/transaction-detail/fHCxExampleRcpt01",
    "headers": {
      "Accept": "application/json",
      "X-App-ID": "d1292e42-7400-49de-a2d3-9731caa4c819",
      "X-App-Version": "0a01980b-9859-1369-8198-59f403820000",
      "Origin": "https://mbreciept.cbe.com.et",
      "Referer": "https://mbreciept.cbe.com.et/"
    }
  }'
```

---

## 2. Legacy Format (`cbe-ft-pdf`, PDF)

- **Endpoint Template:** `https://apps.cbe.com.et:100/?id={ref}{account}`
- **Response Type:** `pdf`
- **Inputs:** `ref` (FT reference, e.g. `FT26SAMPLE01`) + `account` (last **8** digits of the receiving account)

### Request

```bash
curl -X POST http://localhost:8080/relay/fetch \
  -H "Authorization: Bearer $CHEKI_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://apps.cbe.com.et:100/?id=FT26SAMPLE0100006171",
    "maxBytes": 5242880
  }'
```

### Decoding the Relay Response

```js
const data = await response.json();
if (data.ok && data.status === 200) {
  const bytes = Buffer.from(data.bodyBase64, "base64");
  // For cbe-receipt-id: JSON.parse(bytes.toString("utf8"))
  // For cbe-ft-pdf: raw PDF buffer
}
```
