# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

A static site that maps which e-contract service each Japanese prefecture and municipality has adopted, based on public information. No backend. All UI text is Japanese. The app lives in `web/` (Vite, vanilla TypeScript, D3, TopoJSON, PapaParse).

## Commands

```bash
cd web
npm install       # the root package.json has no dependencies; install here
npm run dev
npm run build     # tsc (type check), then vite build
npm run preview
npx tsc           # type check only
```

`dev`, `build` and `preview` also work from the repository root. There is no test runner or linter.

`npm run deploy` (repository root) builds with `--base=/<repo name>/` and pushes `web/dist` to the `gh-pages` branch, which GitHub Pages serves. It publishes the working tree as it is, uncommitted changes included.

## Architecture

`web/src/data.ts` left-joins the municipality master `web/public/data/municipalities.json` (47 prefectures + 1,747 municipalities) with the hand-edited `web/public/data/adoptions.csv` on `code`, producing one `RecordRow` per government. `main.ts` owns the DOM, filters, table and the service list (counts and share bars); `map.ts` owns the D3 map; `services.ts` is the registry of service IDs, labels and colors.

### Joining data to the map

- `code` is a 5-digit local government code; prefectural governments are `XX000`.
- The nationwide view (`geo/prefectures-only.topojson`) matches features to records by **prefecture name** (`N03_001`).
- The drill-down view loads `geo/municipalities/{first 2 digits of code}.topojson` and matches by **code** (`N03_007`).
- Some prefectures have `所属未定地` (unassigned land) polygons coded `XX000`, so in drill-down they take the prefectural government's record.

### Behavior that is easy to miss

- Unfiltered, the nationwide view colors a prefecture by the **prefectural government's own** service only, so it is gray if that is unknown, whatever its municipalities use. With a service filter, a prefecture also lights up if any of its municipalities uses that service.
- The nationwide view and the Tokyo drill-down do not draw every polygon where it really is: `map.ts` sorts polygons into frames by their center (insets for 沖縄・奄美 and 伊豆諸島), and polygons that match no frame (小笠原 and other remote islands) are not drawn. `mapNote` writes the caption that says so.
- Selection state is held in both `main.ts` and `map.ts`; changes in `main.ts` must be passed on through `map.setSelection`. The map reports back through the `onSelect`/`onHover` callbacks and a bubbling `focus-record` DOM event.
- The selected prefecture is also in the URL (`?pref=13`). User actions change it through `navigate`, which pushes a history entry; `popstate` and the first load go through `showSelection`, which does not. The service filter and search are not in the URL.
- The map zooms with the wheel (`d3.zoom` on the SVG, touch gestures off). The zoom resets when the view changes, not when only the service filter does.
- Trial feature: `?view=municipality` draws every municipality on the nationwide map (the 47 municipality files plus `prefectures-only` for the prefecture outlines).
- `planned` (導入検討・調達中) is drawn hatched and is left out of 導入確認 and the shares; `unnamed` (導入済み（サービス名不明）) counts as adopted like a named service.
- An `adopted_on` later than the month of `COLLECTION_DATE` is shown with 予定.
- `renderTable()` also redraws the stats, service list and map caption. The stats and list are scoped by the selected prefecture only, not by the service filter or search. The table shows at most 500 rows.
- CSV values are interpolated into `innerHTML` without escaping, so check `adopted_on` and `source_url` when accepting data changes.
- Fetch data and geometry through `import.meta.env.BASE_URL`; the published site lives under a subpath, where root-absolute paths break.

## Data rules

- **Never fill in an unverified government by guessing.** A government absent from the CSV is shown as `未確認/未導入` automatically.
- Every CSV row needs a `source_url` to a public page. `adopted_on` is optional, preferably `YYYY-MM`.
- When a vendor says only "partial excerpt" or "and N other municipalities", do not register the unnamed ones.
- SMBC CloudSign is counted as `cloudsign` (OEM).
- Use `planned` when a government is publicly considering or procuring e-contracts but no service has been chosen for it, with `stage` set to 公募・入札中, 導入予定, 実証中 or 検討中 (empty for every other service). Once a service has been chosen for it (a vendor announcement or its own proposal result), register it under that service even if it has not started, and say so in `notes`. A member of a joint procurement whose contract does not cover it yet stays `planned`.
- Use `unnamed` only when a government is confirmed to use e-contracts and no page or attachment names the service. Open the attachments (説明会資料, 操作手順) first; many name it there, sometimes only in a screenshot. Look at the images on the page itself too (also before registering `planned`): the name can appear only as a logo in an overview diagram.
- Council e-signatures, signatures on 処分通知 and e-invoicing (電子請求) are not e-contract adoption.
- Only `service`, `stage`, `adopted_on`, `source_url` and `notes` are read from a CSV row; displayed names come from the master. For duplicate codes the last row wins.
- An unrecognized `service` value silently becomes `unknown` but the record still counts as verified (確認済み).
- `COLLECTION_DATE` in `services.ts` and the collection counts in `README.md` are maintained by hand; update them with the data.

Adding a service means editing `ServiceId` and `SERVICES` in `services.ts`, `VALID_SERVICES` in `data.ts`, and the service ID table in `README.md`.

## Attribution

The boundary data comes from MLIT 国土数値情報 via `ricewin/simplify-japan-geojson`. Keep the credit in the page footer.
