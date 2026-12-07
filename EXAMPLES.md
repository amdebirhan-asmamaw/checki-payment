# Bank & Wallet Relay Examples

Every example below calls [`POST /relay/fetch`](./API.md#post-relayfetch) on the `cheki` (`payment-verification-relay`) service. Replace `$CHEKI_API_KEY` and `http://localhost:8080` with your deployed relay key and base URL.

> **Note:** `cbe-new` in `src/lib/manifest/banks.json` is an alias for CBE's primary receipt-ID format and is covered in [`examples/cbe.md`](./examples/cbe.md).

---

## Live Banks & Wallets (12)

| Bank / Wallet | ID | Allowlisted Host(s) | Response Type | Geo-Blocked | Example File |
|---|---|---|---|---|---|
| Commercial Bank of Ethiopia | `cbe` | `mb.cbe.com.et`, `apps.cbe.com.et:100` | `json` / `pdf` | No | [examples/cbe.md](./examples/cbe.md) |
| Telebirr | `telebirr` | `transactioninfo.ethiotelecom.et` | `html` | **Yes** | [examples/telebirr.md](./examples/telebirr.md) |
| Bank of Abyssinia | `boa` | `cs.bankofabyssinia.com` | `json` | No | [examples/boa.md](./examples/boa.md) |
| M-Pesa Ethiopia *(beta)* | `mpesa` | `m-pesabusiness.safaricom.et` | `pdf-in-json` | **Yes** | [examples/mpesa.md](./examples/mpesa.md) |
| Dashen Bank | `dashen` | `receipts.dashenbanksc.com` | `html` | No | [examples/dashen.md](./examples/dashen.md) |
| Awash Bank | `awash` | `awashpay.awashbank.com:8225` | `html` | No | [examples/awash.md](./examples/awash.md) |
| CBE Birr *(beta)* | `cbebirr` | `cbepay1.cbe.com.et` | `pdf` | No | [examples/cbebirr.md](./examples/cbebirr.md) |
| Siinqee Bank *(beta)* | `siinqee` | `receipts.siinqeebank.com:871`, `receipt.ebirr.com` | `html` | No | [examples/siinqee.md](./examples/siinqee.md) |
| eBirr | `ebirr` | `receipt.ebirr.com`, `transactioninfo.ebirr.com` | `html` | Ethiopian DNS (`transactioninfo.ebirr.com`) | [examples/ebirr.md](./examples/ebirr.md) |
| Wegagen Bank *(beta)* | `wegagen` | `transinfo.wegagenbanksc.com.et:8011` | `json` | No | [examples/wegagen.md](./examples/wegagen.md) |
| Bunna International Bank *(beta)* | `bunna` | `online.bunnabanksc.com` | `json` | No | [examples/bunna.md](./examples/bunna.md) |
| ZamZam Bank *(beta)* | `zamzam` | `receipt-backend.zamzambank.com.et` | `json` | No | [examples/zamzam.md](./examples/zamzam.md) |

---

## In-Development Banks with Allowlisted Endpoints (4)

| Bank / Microfinance | ID | Allowlisted Host(s) | Response Type | Example File |
|---|---|---|---|---|
| Zemen Bank | `zemen` | `share.zemenbank.com` | `pdf` | [examples/zemen.md](./examples/zemen.md) |
| Nib International Bank | `nib` | `receipt.ebirr.com` | `html` | [examples/nib.md](./examples/nib.md) |
| Ahadu Bank | `ahadu` | `receipt.ahadubank.com`, `receipt.ebirr.com` | `html` / `pdf` | [examples/ahadu.md](./examples/ahadu.md) |
| KAAFI Microfinance | `kaafi` | `receipt.ebirr.com` | `html` | [examples/kaafi.md](./examples/kaafi.md) |

---

## In-Development Banks Without Endpoints Yet (15)

The following banks appear in [`src/lib/manifest/banks.json`](./src/lib/manifest/banks.json) with `endpoint: "Unknown"` and have no allowlisted host in `/relay/fetch` yet (see [examples/in-development.md](./examples/in-development.md)):

`abay`, `addis`, `amhara`, `berhan`, `enat`, `global`, `lion`, `oromia`, `hibret`, `hijra`, `shabelle`, `goh`, `tsedey`, `gadaa`, `rammis`.
