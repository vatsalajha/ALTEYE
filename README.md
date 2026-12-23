# Alteye

**Follow public money from budget to builder.** Look up a road, a school or a contractor and see what was set aside, who got the contract, who else bid, what was paid, and what the office never explained.

![The front page, with a work board and the price chart](docs/home.png)

This began as a hackathon project to put government funds on a blockchain. The rebuild keeps the two ideas that mattered, that nobody can quietly rewrite the past and that money moves only when conditions are met, and does both without coins, wallets or gas.

## What it does

**Real records.** 586,246 published contracts and works, 50 MB compressed in the repository, no sample data.

| Source | Records | What it shows |
| --- | ---: | --- |
| Philippine public works | 269,526 | Budget ceiling, every bidder, contractor, dates, reported progress, map point |
| India, MP funds (MPLADS) | 149,304 | Each work an MP asked for, what was approved, every payment and who got it |
| World Bank contracts, 16 countries in South and Southeast Asia | 92,185 | Firm, price and how it was chosen, from 2010 |
| Assam state tenders | 43,669 | Estimates, bids and winners, 2016 to 2023 |
| US federal construction | 31,562 | Contracts of $1 million or more, fiscal years 2020 to 2026 |

**Warning signs.** 18 fixed rules, the same for every record: one bidder, rivals who always lose to the same winner, budgets repeated to the peso, licences since revoked, works finished the day they were approved. Each sign is shown with its ordinary explanation, because it is a question and not a verdict. The rules are in [`src/core/flags.ts`](src/core/flags.ts).

**Ways to act.** Every record can be turned into an information request under the law of that country, with the open questions filled in. Anyone can report what stands on the site, with photos and without an account.

**Open funds.** A council, school or charity can run a fund by rules it cannot bend. Bids are sealed until bidding closes, independent checkers must sign before a payment counts, and the contractor confirms that the money arrived. [Try to cheat one](src/components/fund/Lab.tsx) at `/funds/try`.

![Philippine works on the map, gathered into circles](docs/map.png)

## Why there is no blockchain

| A smart contract gives you | Here |
| --- | --- |
| Rules nobody can bend | [`src/core/fund.ts`](src/core/fund.ts), a small pure program. Every visitor's browser replays all signed entries through it and ignores the server's opinion. |
| A history nobody can rewrite | An append-only log with the same Merkle tree that protects web certificates ([RFC 6962](https://www.rfc-editor.org/rfc/rfc6962)). Each browser remembers the last log it saw and demands proof that it has only grown. |
| Signatures | Ed25519 keys kept in the browser |
| An outside witness | Optional and free: `npm run anchor` stamps the log through [OpenTimestamps](https://opentimestamps.org) |
| Fees, tokens and a wallet | None |

What this cannot do: prove that what a government published was true, move money, or stop an owner from choosing friends as checkers. Their names are public for that reason.

## Run it

Needs Node 22.18 or newer. The first start builds the search database from `data/`, which takes two to three minutes and about 1 GB of disk.

```bash
npm install
npm run dev
```

Open http://localhost:3000. No keys or accounts are needed. To read incoming reports at `/moderate`, set `ADMIN_KEY` (see [`.env.example`](.env.example)).

## Put it online

It is one Node process with two SQLite files, so any host with a disk works.

```bash
docker build -t alteye .
docker run -p 3000:3000 -v alteye-data:/data -e ADMIN_KEY=change-me -e SITE_URL=https://example.org alteye
```

Keep the `/data` volume and back it up. It holds the reports, the funds and the key that signs the log. If the key is lost, every returning visitor sees a warning, which is the point. On a host without a lasting disk, point `CIVIC_DB` at a libSQL database and set `LOG_KEY`.

Someone has to read the reports. Think that through before you open the form to the public.

## Bring the records up to date

```bash
npm run import
```

This downloads the live sources (about an hour, one polite request at a time), compares every record with the last version, and writes what changed. If an office edits an old record, the old value stays on the record's page beside the new one. Then restart the site to rebuild its database.

## How it is put together

- `src/core` holds the logic with no server or browser in it: log, signatures, fund rules, warning signs, letters.
- `src/server` holds the database queries, reports, funds and the log.
- `src/app` and `src/components` hold the pages and the public API, described at `/developers`.
- `scripts/import` has one short file per source. To add a country, write one that returns `Rec` objects ([`src/core/record.ts`](src/core/record.ts)) and describe it in [`src/core/sources.ts`](src/core/sources.ts).

```bash
npm run check
```

```bash
npm run e2e
```

The first runs lint, types and unit tests. The second drives the built site in a browser, so run `npm run build` before it. It covers a whole fund between four people, a report from sending to deletion, and a log that tries to forget.

## Licences

The code is MIT. The data keeps the terms of its sources, listed at `/about`. The barred-firm list comes from [OpenSanctions](https://www.opensanctions.org/datasets/worldbank_debarred/) under CC BY-NC 4.0, so delete `data/barred.json`'s entries if you use this commercially.
