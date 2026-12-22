# Pincode to Lat/Long Resolver

An API that lists the post offices in an Indian pincode and returns the lat/long of its top office. Built with Node.js and Express on top of the data.gov.in pincode directory.

## Run it

You need Node.js 22.12 or later and a data.gov.in API key.

```bash
cp .env.example .env      # then set DATA_GOV_API_KEY
npm ci
npm start
```

Then open these in a browser, or call them with curl:

- <http://localhost:3000/pincodes/560001/offices>
- <http://localhost:3000/pincodes/110001/location>

## Test it

```bash
npm test               # no API key or network needed
npm run verify:live    # with the server running: checks the exercise's expected results on live data
```

## Endpoints

| Endpoint | Returns |
|---|---|
| `GET /pincodes/{pincode}/offices` | Every post office in the pincode |
| `GET /pincodes/{pincode}/location` | The office(s) at the highest level with usable coordinates |

Errors share one shape: `{ "error": { "code": "INVALID_PINCODE", "message": "..." } }`

| Status | Code | When |
|---|---|---|
| 400 | `INVALID_PINCODE` | Not 6 digits, or starts with 0 |
| 404 | `PINCODE_NOT_FOUND` | The directory has no office for it |
| 404 | `LOCATION_UNAVAILABLE` | Offices exist, but none has usable coordinates (`/location` only) |
| 502 | `UPSTREAM_ERROR` | data.gov.in failed, or sent incomplete or unexpected data |
| 504 | `UPSTREAM_TIMEOUT` | data.gov.in was too slow |

## Design

```
request
  -> pincodeRoutes            check the pincode
  -> pincodeService           look in the cache first
  -> pincodeDirectoryClient   fetch every page from data.gov.in
  -> coordinates              turn unusable locations into null
  -> topOffices               pick HO, then PO, then BO
  -> JSON response
```

The rules in `src/domain` don't use Express or the network, so they are easy to test.

## Design decisions

**Unusable coordinates.** Some offices have missing, invalid or swapped coordinates. `/offices` lists them with `null` values, so the count still matches the source. `/location` skips them and uses the next level that has a usable office. I don't correct swapped values, because that would be a guess.

Examples from live data on 22 December 2026:

| Pincode | Offices | Unusable | Result of `/location` |
|---|---|---|---|
| 783394 | 5 | 1 | Falls back to `BO` |
| 176060 | 4 | 4 | 404 `LOCATION_UNAVAILABLE` |

**No partial answers.** If any page fails or records are missing, the request fails with an error. A short list could hide the head office and give a wrong location.

**Retries.** Each call has an 8-second timeout and is tried up to 3 times.

**Caching.** Offices stay in memory for 24 hours, because they rarely change.

## Test scenarios

| Area | Covered by automated tests |
|---|---|
| Expected results | 560001 gives one HO; 110001 gives two HOs, including when they are on different pages |
| Paging | 9, 10, 11, 20, 23 and 49 offices; a key with a smaller page size |
| Hierarchy | HO over PO over BO in any order; fallback to PO and to BO; one of two HOs unusable; unknown office type |
| Coordinates | `NA`, blank, null, one value missing, `38.06-`, `21.9 N`, zero, swapped, outside India, far ends of India |
| Input | Too short, too long, leading zero, letters, sign, space, non-ASCII digits, broken URL encoding |
| Not found | Unknown pincode; pincode with no usable coordinates; unknown route |
| Upstream | 5xx, recovery on retry, hang, failed later page, missing records, empty page, wrong pincode, HTML body |
| Cache | One upstream read for both endpoints, expiry, failures not remembered |
| Security | The API key never appears in a response or log |

The automated tests use a local server that imitates data.gov.in, so they do not depend on its uptime.

