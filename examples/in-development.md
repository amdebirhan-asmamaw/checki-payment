# In-Development Banks Without Endpoints (`Unknown`)

The following 15 banks are listed in [`src/lib/manifest/banks.json`](../src/lib/manifest/banks.json) with `status: "in-development"` and `endpoint: "Unknown"`. Because no HTTPS receipt host is known or allowlisted for them yet, calling [`POST /relay/fetch`](../API.md#post-relayfetch) for these banks is not yet possible and any non-allowlisted URL will be rejected with `403 HOST_NOT_ALLOWED`.

| Bank | ID | Reported Format (if any) |
|---|---|---|
| Abay Bank | `abay` | `abay-reported` (`html`, receipt link) |
| Addis International Bank | `addis` | — |
| Amhara Bank | `amhara` | `amhara-reported` (`json`, receipt link) |
| Berhan International Bank | `berhan` | `berhan-reported` (`pdf`, receipt link) |
| Enat Bank | `enat` | — |
| Global Bank Ethiopia | `global` | — |
| Lion International Bank | `lion` | — |
| Oromia International Bank | `oromia` | `oromia-reported` (`pdf`, receipt link) |
| Hibret Bank | `hibret` | — |
| Hijra Bank | `hijra` | — |
| Shabelle Bank | `shabelle` | — |
| Goh Betoch Bank | `goh` | — |
| Tsedey Bank | `tsedey` | — |
| Gadaa Bank | `gadaa` | — |
| Rammis Bank | `rammis` | — |
