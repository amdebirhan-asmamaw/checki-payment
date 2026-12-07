# eBirr (`ebirr`)

- **Status:** `live`
- **Geo-Blocked:** `receipt.ebirr.com` is globally reachable; `transactioninfo.ebirr.com` resolves on Ethiopian DNS only
- **Allowlisted Hosts:** `receipt.ebirr.com`, `transactioninfo.ebirr.com`
- **Response Type:** `html`

---

## 1. Standard Tenant Receipt (`ebirr-tenant-link`)

- **Endpoint Template:** `https://receipt.ebirr.com/{tenant}/{token}`
- **Supported Tenants:** `nib`, `wegagen`, `ahadu`, `kaafimf`, `coop`, `siinqee`
- **Example:** `https://receipt.ebirr.com/nib/XXXXXXXXXXXX`

```bash
curl -X POST http://localhost:8080/relay/fetch \
  -H "Authorization: Bearer $CHEKI_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://receipt.ebirr.com/nib/XXXXXXXXXXXX",
    "headers": {
      "Accept": "text/html,application/xhtml+xml"
    }
  }'
```

---

## 2. Ethiopian-DNS-Only Host (`ebirr-transactioninfo-link`)

- **Example:** `https://transactioninfo.ebirr.com/kaafimf-Ebirr/receipt/800000000001`

```bash
curl -X POST http://localhost:8080/relay/fetch \
  -H "Authorization: Bearer $CHEKI_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://transactioninfo.ebirr.com/kaafimf-Ebirr/receipt/800000000001",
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
