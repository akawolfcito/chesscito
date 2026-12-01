# Cosmetic Shop MVP — Implementation 01

Date: 2026-11-14. Scope: one board product, Celestial Board. Local implementation only. No remote migrations, deployment, blockchain transaction, or production sales activation were performed.

## Delivered behavior

Shop → Preview → Buy → Owned → Equip → Equipped; restore the free board from the same section. The pilot costs 15 Peones initially. Database configuration controls price and product availability, and automatically advances the quote version when commercial fields change. No stablecoin cosmetic checkout or PRO bypass is used.

Ownership is permanent, off-chain, nontransferable through the application, and keyed to the existing authenticated wallet. A different wallet is a different owner. The same wallet can recover its property and selection on another device. A fresh device without a reusable signed session uses the explicit **Load my boards** action; mounting the app never requests a signature. Retiring a product from sale preserves ownership and equipment.

Only `board.frame`, `board.tile.light`, and `board.tile.dark` are substituted. Existing pieces, markers, scenes, PRO and Training Pass variants retain their resolution. Preview uses GameBoard with local CSS variables; it never writes preferences or root CSS. Missing service state falls back to the free board. A missing cosmetic frame falls back at render time.

## Persistence and transaction boundary

The migration adds `cosmetic_products`, `cosmetic_ownership`, and `cosmetic_preferences`. The schema enables only category `board`. This is a small product/ownership/preference model, with no inventory UI, bundle processing, transfers, rewards, rarity, or marketplace.

`purchase_board_cosmetic` authenticates the existing session, validates the product and quoted price/version, and commits the ledger debit and ownership together. Ownership is unique per wallet/product. Retries return an existing purchase; buying an owned product with a new key does not charge again. A shared per-wallet transaction lock also serializes the existing `peones_spend` primitive, preserving its signature for hint, shield, and coach. Cosmetic purchases always debit Peones without PRO forgiveness. SQL tests cover competing consumers and full transaction rollback.

Equipment uses `equip_board_cosmetic`, independently checks session and ownership, and stores the selection in the database. A null selection restores the free board. RLS and server-only permissions protect the new records and RPCs. Private responses use `Cache-Control: private, no-store` and fresh database reads.

## HTTP contracts

All errors are `{ "error": "fixed_error_name" }`. Mutations require the existing session authorization header; wallet identity is never accepted from request JSON. Neither sessions nor raw database errors are logged by these routes.

| Method / path | Request | Success |
| --- | --- | --- |
| GET `/api/cosmetics/catalog` | No body; public reviewed catalog | `{products, salesEnabled}` |
| GET `/api/cosmetics/state` | Existing session authorization | `{products, ownedProductIds, equippedProductId, balance}`; includes owned products retired from sale |
| POST `/api/cosmetics/purchase` | `{productId, expectedPrice, expectedVersion, idempotencyKey}` | `{productId, owned, duplicate, ledgerId, balance}` |
| POST `/api/cosmetics/equip` | `{productId: string or null}` | `{equippedProductId}` |

Product: `{id, name, category:"board", pricePeones, version, assetKey, assetsReady}`. Pilot product ID and asset key: `celestial-board`.

Errors: 400 invalid input; 401 invalid session; 403 sales disabled, unauthorized equipment, or origin rejected; 409 insufficient balance, quote changed, product unavailable, or idempotency conflict; 429 genuine rate limit; 503 service or limiter unavailable. A failed purchase never becomes a client-side grant. After a changed quote the player must review the refreshed price and click Buy again.

## Availability controls

All new flags are off unless explicitly set:

- `NEXT_PUBLIC_COSMETIC_SHOP_ENABLED`: build-time rollout of the shop and equipment context. Off produces no cosmetic bootstrap requests.
- `COSMETIC_SALES_ENABLED`: server-side commercial purchase switch. Keep the public rollout flag on and this switch off to pause purchases while preserving owner equipment and restore controls.
- `NEXT_PUBLIC_COSMETIC_LOCAL_PREVIEW`: local development artwork only. It requires development mode and cannot authorize real cosmetic sales. The placeholder endpoint itself rejects production and hosted environments.

The migration seeds the product with `enabled=false` and `assets_ready=false`. No final Celestial files are included. Readiness must only be set after final-art review; the local UI fixture's simulated purchase does not qualify as art approval.

## Asset handoff

See [Character Studio delivery contract](COSMETIC_BOARD_ASSETS.md) for dimensions, file paths, transparent opening, geometry, formats, and review checklist. Frame: **1024×1012 RGBA**. Light and dark tiles: **90×90** each. Deliver matching PNG/WebP/AVIF siblings for all three slots. The existing renderer presents a square with insets top 3.4%, right 3.56%, bottom 3.99%, left 3.65%.

Theme Builder exposes Celestial's three editable slots and enforces those source dimensions. Authoring uses Theme Registry; runtime resolves the same default variants without switching the player's whole theme. Art is still published through the existing application release process. New asset families and categories require reviewed implementation; already-published pilot price and availability changes require database configuration only.

## Validation and evidence

- 19 genuine PostgreSQL tests passed using a disposable local PostgreSQL 17 cluster, private socket, and no remote credentials. Covers valid purchase, insufficient balance, concurrent duplicate/different keys, competing products, hint/shield/coach concurrency, rollback, authorization, quote changes, publication gates, ownership persistence across sessions, retirement, and permissions.
- Full: 205 tests / 18 suites passed. Play: 205 tests / 18 suites passed. Learn: 204 tests / 17 suites passed. These cover cosmetics, Shop entries, shared renderers, provider parity, and the appropriate PRO/pass integrations. The PRO-only suite assumes the non-Learn request count; Learn is validated by its dedicated Training Pass suite instead.
- Additional ledger, registry, authoring, asset-route, and route-export regression group: 245 tests / 13 suites passed. Counts overlap with mode groups and must not be summed as unique tests.
- Four mobile browser tests passed at 390×844: full UI flow, placeholders blocked, unavailable catalog fallback, and insufficient balance. External page requests were blocked. Browser evidence is a clearly labeled in-memory fixture using real Shop/GameBoard components; it does not debit a real wallet.
- Production build, lint and generated route/type validation passed in a temporary copy without credentials. Existing missing-service configuration and outdated browser-data warnings were expected in that offline configuration.
- `git diff --check` passed. Existing unrelated worktree changes were preserved.

Commands:

```sh
python3 apps/web/scripts/db/test-board-cosmetics.py
pnpm -C apps/web exec vitest run src/lib/cosmetics src/components/cosmetics
pnpm -C apps/web exec tsc --noEmit --incremental false
node apps/web/scripts/test-cosmetic-shop-local.cjs
```

Browser fixture: `/dev/cosmetic-shop` in local development with the public rollout and local-preview flags enabled. Scenarios: default purchase, `?scenario=placeholder`, `?scenario=unavailable`, `?scenario=insufficient`. `e2e/cosmetic-shop.spec.ts` captures seven stages under repository-local `output/playwright/cosmetics/`. It requires a local server configured without credentials. The provided local runner copies source into a disposable directory, excludes environment files and inherited credentials, starts the local fixture server, captures evidence, and closes the server afterwards. It requires installed dependencies and Playwright Chromium (`pnpm -C apps/web exec playwright install chromium`).

Evidence: [free board](../../output/playwright/cosmetics/01-free-board.png), [Shop](../../output/playwright/cosmetics/02-shop.png), [preview](../../output/playwright/cosmetics/03-preview.png), [owned](../../output/playwright/cosmetics/04-owned.png), [equipped in Shop](../../output/playwright/cosmetics/05-equipped-shop.png), [equipped in gameplay](../../output/playwright/cosmetics/06-equipped-game.png), [restored](../../output/playwright/cosmetics/07-restored.png). These local ignored artifacts are not deployment assets.

## Changed files for this iteration

New: `src/lib/cosmetics/{types.ts,flags.ts,server.ts,cosmetics-context.tsx,board-assets.ts,board-provider.tsx,__tests__/*}`; `src/components/cosmetics/{cosmetic-shop-section.tsx,__tests__/*}`; `src/lib/content/cosmetics-copy.ts`; `src/app/api/cosmetics/{catalog,state,purchase,equip}/route.ts`; `src/app/api/dev/cosmetic-assets/[asset]/{route.ts,__tests__/route.test.ts}`; `src/app/dev/cosmetic-shop/{page.tsx,fixture.tsx}`; `supabase/migrations/20261114000000_board_cosmetics.sql`; `scripts/db/test-board-cosmetics.py`; `scripts/test-cosmetic-shop-local.cjs`; `e2e/cosmetic-shop.spec.ts`; this report and the asset handoff.

Modified: repository `.gitignore` (local evidence exclusion); `src/components/{product-context-providers.tsx,exercises/shop-sheet.tsx,payments/season-pass-sheet.tsx}`; `src/lib/game/game-board.tsx`; `src/lib/peones/{types.ts,__tests__/schema-sync.test.ts}`; `src/lib/server/rate-limit.ts`; `src/lib/themes/{theme-registry.ts,catalog.ts,registry-source.ts,upload-target.ts}`; `src/lib/content/{editorial.ts,messages/es.ts}`. Existing user changes within shared files were retained.

## Incremental infrastructure impact

No new provider, contract, recurring job, polling, WebSocket, or per-move query. Feature-off clients issue no cosmetic requests. With the rollout on, bootstrap requests one public catalog and, when a reusable session exists, one authenticated state endpoint. State performs one session lookup, three independent ownership/preference/balance reads, and one owned-product lookup when applicable. A purchase invokes the transaction RPC and refreshes state; balance chips use the existing change event. Balance events refresh balance only, not ownership. Equipment refreshes authenticated state once. The existing rate limiter adds a bounded request to the existing Redis service; the new feature has separate read/write buckets. Three small tables and indexes add durable storage. No new infrastructure bill is implied, but existing request/storage quotas still apply.

## Limitations and release decision

**GO for a controlled code deployment with cosmetic rollout and sales disabled**, subject to the project's normal manual release review. **NO-GO for commercial activation.** Final artwork is missing. Hosted migration application and a real signed-wallet → API → Supabase acceptance run are deliberately not performed in this iteration. Before authorizing sales, approve the nine final files, review the shared spend migration in a controlled environment, verify the complete authenticated flow there, and explicitly authorize activation. Consult the canonical deployment topology before any release.

The browser screenshots demonstrate UI behavior with a fixture; database behavior is tested independently with real PostgreSQL. New-device recovery requires an explicit session signature when no cached session exists. Synchronization across already-open devices occurs on reload or explicit refresh, not in real time. No final-art browser validation or iOS device run is claimed. This iteration ends here; no additional cosmetic category is enabled.
