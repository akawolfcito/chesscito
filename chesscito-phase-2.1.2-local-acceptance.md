# Chesscito — Phase 2.1.2 Local Acceptance

**READY FOR PRODUCT OWNER REVIEW — local evidence only. Full product acceptance is NOT granted.**

Completed 2026-11-30 / 2026-12-01 UTC. Branch: `feat/chesscito-shared-core`. No product functionality was rebuilt or changed by this execution. No staging, commits, push, merge, deploy, Supabase changes, new AAB or commercial advertising activation occurred. No real Peones were consumed.

## Acceptance summary

| Area | Result | Evidence / limits |
|---|---|---|
| Environment recovery | PASS | Local sockets, isolated Next and browser execution restored through approved sandbox escalations; TECNO BG6 connected through ADB. |
| Storage | PASS minimum; preferred target unmet | Original 10 GiB preflight passed again at closeout: 11.4 GiB. Preferred 15 GiB not reached. Only enumerated Chesscito artifacts were deleted. |
| Shared Hint Engine | PASS local/browser | Current-position solver, origin tooltip, destination, arrow, three-segment ring, 1→2→3→1 cycle, cleanup, moved-board recalculation and late confirmations checked. |
| Hint ES/EN and mobile | PASS scoped cases | 18 stage/locale/viewport cases at 320/360/390 px; no horizontal document overflow; translated origin/destination/tooltips and arrows confirmed. |
| Simulated MiniPay client | PASS scoped cases | Failure/retry, one debit per attempt, moved board, delayed confirmation, navigation and idempotent return checked against mock wallet/API/ledger. |
| Physical MiniPay | **PENDING — blocks full acceptance** | No accessible QA URL plus isolated test wallet/ledger was supplied. ADB presence and browser simulation are not physical MiniPay acceptance. |
| Rook pilot | PASS transition | Exercises → Star Sweep → first Labyrinth → next exercise, with recorded IDs/stars/best moves retained and curricular gate respected. Not an exhaustive completion of all rook content. |
| Wolf Archmage | PASS browser rendering; owner art review | Existing default and PRO assets rendered in both hubs at actual display sizes and controlled 48 px. No avatar replacement or generation. Hub matrix uses existing components in QA fixtures. |
| Microcopy | PARTIAL | Hint copy and Jugar/Play checked. Some authored exercise text remains EN in ES, and Learn mini-game titles truncate. BONUS runtime acceptance awaits Android adoption. |
| Directed regression | PASS | 265 tests across 20 files. No indiscriminate rerun of the 844-test suite or 120-page build. |
| Git consolidation | PROPOSAL READY | Explicit groups/dependencies below; owner approval required before staging/committing. Android source consolidation deferred. |

## Recovered context and environment

- Recovery ZIP located at `~/Downloads/chesscito-phase-2.1-recovery.zip`: CRC and all ten SHA-256 manifest entries passed. No archive was applied to the workspace.
- Shared Core recovery patch passed `git apply --reverse --check`, establishing its current Web changes are present. No patch mutation was performed.
- Android Phase 2.1 adoption is retained in the ZIP; its runtime sources are absent from the primary `apps/web` tree. Existing cached Android workspace, patches and checkpoints were preserved.
- `chesscito-phase-2.1-shared-core-report.md` and `chesscito-phase-2.1.1-acceptance.md` were not found in the workspace, inspected sibling Celo directories or Downloads, and are not in the ZIP. Their location remains requested; historical results were not recertified from missing reports.
- Initial shell: Node 20.19.5 and pnpm 8.10.0. Isolated Next and final preflight used installed Node 22.23.2. Next 14.2.35; Playwright 1.58.2; ADB 37.0.1; OpenCode v2.3.2.
- OpenCode listed DeepSeek, Beam, Lightning and LongCat free models. A brief checklist review ran with `opencode/deepseek-v4.1-flash-free` and reported cost 0. Suggestions were advisory; no paid model, Ollama or additional service was used.
- Next ran from a copied source tree at `.cache/phase-2.1.2-isolated`, without copying/loading `.env` files or service credentials. Installed dependencies and public assets were reused. Test configuration selected Learn, Celo Sepolia and disabled the attempt lane.
- Browser execution used a new in-memory QA context, project-local daemon data and `/private/tmp/chesscito212` temporary files. It did not attach to owner browsers. All non-local browser traffic was blocked and local APIs were intercepted for simulations.
- The task browser and isolated Next server were closed at completion. QA source copies, scripts, logs and screenshots remain for inspection; its regenerated `.next` was removed after verifying no active users.

## Storage recovery and preservation

The original preflight calls `df -k` on the current filesystem, reads Available, multiplies by 1024 and compares against `10 * 1024**3` bytes. Its “GB” label therefore means GiB. It is a preventive project `globalSetup`, not a Playwright browser-install requirement. Neither its code nor its threshold was changed.

Two cleanup manifests recorded exact paths, file bytes, allocated KiB and free-space readings **before deletion**:

- `.cache/phase-2.1.2-storage/cleanup-manifest.json`: 23 authorized paths. Free space 7,080,000 → 11,720,000 KiB (6.75 → 11.18 GiB). 1,566 protected hashes unchanged.
- `.cache/phase-2.1.2-storage/final-cleanup-manifest.json`: three additional authorized paths after task shutdown. Free space 10,640,000 → 11,160,000 KiB (10.15 → 10.64 GiB). Remaining 1,564 protected hashes unchanged. A later original-preflight reading passed at 11.4 GiB. APFS readings varied while other processes ran; these are observed readings, not a guarantee of future headroom.

All signed releases, final unsigned Android 1.0.2 (3), `phase161-polish` physical QA APK, signing scripts/material, source, original assets, patches, recovery ZIP and relevant evidence/reports were retained. No complete checkpoint directory was deleted. No Chrome/browser data, global cache, global Gradle cache or other project was modified by cleanup.

Historical unsigned 1.0.0 rewarded and 1.0.1 were initially held during dependency inspection, then removed under the explicit authorization after confirming the final phase17 signing procedure uses final unsigned 1.0.2 and the preserved signed 1.0.1 reference. Only historical scripts refer to those removed unsigned inputs; they are no longer needed for pending recovery/QA. Historical scripts and manifest hashes remain, but rerunning an old signing procedure would require regenerating its old unsigned input. No regeneration was performed.

| Deleted path | Bytes recorded before deletion | Allocated KiB |
|---|---:|---:|
| `apps/web/.next` | 1,779,024,373 | 1,738,288 |
| `apps/landing/.next` | 81,023,358 | 79,596 |
| `.cache/chesscito-learn-android/workspace/apps/web/.next` | 1,812,071,246 | 1,771,948 |
| `.cache/chesscito-learn-android/checkpoint/release/chesscito-learn-1.0.0-debug.apk` | 70,448,443 | 68,800 |
| `.cache/chesscito-learn-android/checkpoint/release/chesscito-learn-1.0.0-phase-1.2-debug.apk` | 70,628,989 | 68,976 |
| `.cache/chesscito-learn-android/checkpoint/release/chesscito-learn-1.0.0-phase-1.2.1-debug.apk` | 70,628,990 | 68,976 |
| `.cache/chesscito-learn-android/checkpoint/release/chesscito-learn-1.0.0-phase-1.2.2-debug.apk` | 70,707,773 | 69,052 |
| `.cache/chesscito-learn-android/checkpoint/release/chesscito-learn-1.0.0-phase-1.2.3-debug.apk` | 70,678,799 | 69,024 |
| `.cache/chesscito-learn-android/checkpoint/release/chesscito-learn-1.0.0-phase-1.3-debug.apk` | 70,716,184 | 69,060 |
| `.cache/chesscito-learn-android/checkpoint/release/chesscito-learn-1.0.0-phase-1.3.1-debug.apk` | 70,716,184 | 69,060 |
| `.cache/chesscito-learn-android/checkpoint/release/chesscito-learn-1.0.0-phase-1.3.1-local-debug.apk` | 70,716,184 | 69,060 |
| `.cache/chesscito-learn-android/checkpoint/release/chesscito-learn-1.0.0-phase-1.3.2-accepted-debug.apk` | 70,716,184 | 69,060 |
| `.cache/chesscito-learn-android/checkpoint/release/chesscito-learn-1.0.0-phase-1.3.2-debug.apk` | 70,716,184 | 69,060 |
| `.cache/chesscito-learn-android/checkpoint/release/chesscito-learn-1.0.0-phase-1.3.2-google-oauth-debug.apk` | 70,716,184 | 69,060 |
| `.cache/chesscito-learn-android/checkpoint/release/chesscito-learn-1.0.0-phase-1.3.2-localization-debug.apk` | 70,716,184 | 69,060 |
| `.cache/chesscito-learn-android/checkpoint/release/chesscito-learn-1.0.0-phase-1.4.1A-hints-debug.apk` | 70,716,184 | 69,060 |
| `.cache/chesscito-learn-android/checkpoint/release/chesscito-learn-1.0.0-phase-1.5-debug.apk` | 70,707,572 | 69,052 |
| `.cache/chesscito-learn-android/checkpoint/release/chesscito-learn-1.0.0-phase-1.5.1-debug.apk` | 79,806,780 | 77,940 |
| `.cache/chesscito-learn-android/checkpoint/release/chesscito-learn-1.0.1-build2-debug.apk` | 70,614,801 | 68,960 |
| `.cache/chesscito-learn-android/checkpoint/phase17/chesscito-learn-1.0.2-build3-physical-qa.apk` | 70,495,107 | 68,844 |
| `.cache/chesscito-learn-android/checkpoint/release/chesscito-learn-1.0.0-unsigned.aab` | 56,658,829 | 55,332 |
| `.cache/chesscito-learn-android/checkpoint/release/chesscito-learn-1.0.0-release-unsigned.aab` | 52,808,849 | 51,572 |
| `.cache/chesscito-learn-android/checkpoint/phase161-polish/superseded-unsigned.aab` | 56,691,250 | 55,364 |
| `.cache/phase-2.1.2-isolated/apps/web/.next` | 426,111,862 | 419,144 |
| `.cache/chesscito-learn-android/checkpoint/release/chesscito-learn-1.0.0-rewarded-release-unsigned.aab` | 56,686,256 | 55,360 |
| `.cache/chesscito-learn-android/checkpoint/release/chesscito-learn-1.0.1-build2-release-unsigned.aab` | 56,687,777 | 55,360 |

Additional inspection was read-only. Remaining Chesscito candidates, **not deleted and not authorized for cleanup in this execution**: Android workspace `app/build` 494,300 KiB (~483 MiB; inspect individual intermediates before any approval), project-local Android Gradle cache 1,594,600 KiB (~1.52 GiB), generated Android fixture distribution 52,680 KiB (~51 MiB). No further files were removed to chase 15 GiB. Global `~/Library/Caches` was inspected read-only; some protected macOS directories were inaccessible. Browser/global caches remain excluded from cleanup alternatives.

## Next.js and HTTP 307 diagnosis

The self-redirect was reproduced with isolated Next bound to `127.0.0.1` while the canonical/test origin was `localhost`. QA-only logging showed the middleware returning a 200 rewrite to `/en`, followed by a second invocation on `/en` returning its legitimate canonical 307. Inspection of installed Next routing confirmed that an absolute rewrite with a mismatched server origin is handled as external. Setting the isolated runner to `-H localhost` aligned the origins and resolved the loop; application middleware was unchanged.

| Request after alignment | Status | Location / internal rewrite |
|---|---:|---|
| `/` | 200 | internal `/en` |
| `/en` | 307 | `/` |
| `/es` | 200 | none |
| `/exercises?piece=rook` | 200 | internal `/en/exercises?piece=rook` |
| `/es/exercises?piece=rook` | 200 | none |

Compatibility aliases also returned their intended 307: `/hub` → `/`, `/en/hub` → `/`, `/es/hub` → `/es`. This establishes the cause of the reproduced local configuration problem; missing historical reports prevent proving the older environment was identical. Targeted routes compiled and rendered; a new full production build was not run.

## Browser hint and simulated MiniPay evidence

Structured final result: `.cache/phase-2.1.2-browser/final-browser-qa.result.json`.

- ES/EN × 320/360/390 × stages 1/2/3: 18 cases. Ring segments matched 1/2/3; origin tooltip was translated; destination and arrow appeared in their stages. Repeated cycles returned to stage 1 and effects cleared on their timers. Document width equalled viewport width in every case.
- Current-position test: Star Sweep moved e2→e8; ring reset; subsequent hints announced origin e8 and destination b8. No new spend request for the already authorized attempt.
- Failure/retry: a simulated 503 produced zero entries/debits; retry produced exactly one mock entry/debit of 2 Peones.
- Late confirmation after moving b6→b7: zero stale effects; next hint used origin b7. The confirmed attempt retained authorization.
- Late confirmation after navigation: left Exercises for the real local Learn Hub while the spend was pending. The settled mock ledger contained one entry and no hint effects appeared on the hub. Returning to the same attempt in EN and ES produced three total spend requests, one entry and total debit 2; both repeated requests were mock idempotent duplicates with debit 0.
- Earlier navigation logging failed because the QA logger evaluated a destroyed document. The harness was corrected and the final atomic run above passed. This failure was not attributed to product code.

These are real browser interactions with simulated wallet signatures, API and ledger. They do not verify real payment settlement, a database transaction or physical MiniPay. No real wallet, token, database or production economic endpoint was used.

## Rook Learning Journey

No completed progress was seeded for this pilot. The actual local Learn UI completed:

| Step | Observed result |
|---|---|
| `rook-1` | b4→h4; 3 stars; best 1 move |
| Star Sweep `rook-2` | e2→e8→b8→b4; 3 stars; best 3 moves |
| `rook-distance-1` | b6→b7→b3→g3→g7; 3 stars; best 4 moves |
| First Labyrinth gate | Three completed exercises and nine accumulated stars satisfied the existing gate (minimum three exercises / six stars). Automatic entry followed the sweep success. |
| `rook-rail-two-turns` | Completed two targets in 10 moves, matching optimal; local best persisted as 10. |
| Next challenge | Primary Continue opened `rook-no-diagonal-1`; prior exercise stars, IDs and labyrinth best remained intact. |

First Reward was postponed through its optional Later action. First Labyrinth and Great Focus Session celebrations appeared in queue order, retaining the local achievement. Daily quota was not disabled, progress IDs were not renamed, and no badge/trophy claim was fabricated. Gates, quotas, stars and badge rules also passed directed tests. Optional rewarded BONUS and Android runtime adoption remain outside this verified Web pilot. No other piece was extended or played.

Screenshots: `rook-star-sweep-complete.png`, `rook-first-labyrinth-entry.png`, `rook-first-labyrinth-complete.png`, `rook-next-challenge.png`. Recorded observed results survive the closed QA context in `.cache/phase-2.1.2-browser/rook-journey-result.json`.

## Wolf Archmage, hubs and microcopy

Evidence directory: `output/playwright/phase-2.1.2/` (67 PNG captures, approximately 8.9 MiB; also contains QA snapshots/logs). This directory is local evidence, not automatically approved for Git.

The hub matrix contains 24 real Chromium viewport captures: Learn/Play × default/PRO × ES/EN × 320/360/390. A QA-only wrapper used the existing hub fixtures, ThemeVariantOverride and locale provider; it did not reimplement the hubs. Existing fixtures labelled PRO alone resolve default artwork without that provider, so they were not used as proof of PRO styling.

All avatar images loaded. Default resolves the existing `avatar-lite-hub-224w.avif` (blue Archmage); PRO resolves the existing `avatar-pro-224w.avif` (white/gold treatment). Display widths: Learn 101/108/113 px and Play 140/151.19/163.80 px at 320/360/390. Eight additional live-DOM samples test 48×48 containment; that is controlled QA scaling, not a new product layout. The current art was preserved; final aesthetic approval belongs to the owner.

Representative captures:

- [Learn default ES 320](output/playwright/phase-2.1.2/learn-default-es-320.png)
- [Learn PRO EN 390](output/playwright/phase-2.1.2/learn-pro-en-390.png)
- [Play default EN 390](output/playwright/phase-2.1.2/play-default-en-390.png)
- [Play PRO ES 390](output/playwright/phase-2.1.2/play-pro-es-390.png)
- [Default avatar at 48 px](output/playwright/phase-2.1.2/learn-default-en-avatar-48.png)
- [Real local Learn product route](output/playwright/phase-2.1.2/learn-product-en-390.png)

Hub fixtures showed no horizontal document overflow; Play buttons showed no measured clipping. Learn miniature game titles deliberately include long fixture text and visibly truncate; real product titles can also clamp. Hint tooltip/status ES/EN and Jugar/Play labels were checked. The Spanish first-labyrinth modal was captured at 320/360/390; its 320 px title wraps and its Jugar/Later controls remain visible. Full microcopy acceptance is withheld because some authored exercise titles/objective snippets remain English inside ES.

BONUS text is in the preserved Android Phase 2.1 adoption patch, absent from the primary Web runtime. Its ES/EN and physical-device acceptance remains pending; no patch was applied to manufacture a pass. Full purchase-modal and real wallet-return acceptance likewise remains pending physical MiniPay; wrapper recovery behavior has unit coverage.

QA console limits: Sepolia RPC and dotLottie CDN WASM were intentionally blocked; score-save writes were deliberately mocked unavailable. Local progression/static UI passed, but remote score persistence, RPC behavior and celebration WASM playback were not validated. The isolated Sepolia setup displays the existing disconnected-chain warning because wagmi defaults disconnected users to Celo mainnet; this warning is visible in actual product-route captures. Clean fixture captures establish composition, while the product-route capture records that limitation rather than hiding it. Play hub captures are component-fixture evidence, not a Play deployment or phone WebView.

## Directed regression record

All 265 tests in 20 existing files passed, using local mocks without credentials:

| Group | Files | Tests | Scope |
|---|---:|---:|---|
| Hint / environment | 5 | 65 | exercise-hint solver, hint checkout wrapper, Peones hint button, middleware, disk preflight |
| Economy / modes / themes | 9 | 106 | spend client/service, mode routing, rook pedagogy, pool/mastery equivalence, theme registry, landing assets, runtime coverage, progression stars |
| Journey preservation | 6 | 94 | daily session quota, content access, content stars, badge gate, training content gate, training-pass screen integration |

No full 844-test rerun, 120-page build, Android rebuild or new AAB was made. Historical 38/66/48 counts are context supplied by the owner, not newly asserted evidence. File whitespace check passed; staging remains empty.

## Proposed Git consolidation — approval required, no staging performed

All changes below predate this execution, except this acceptance report and local QA evidence/harness. Primary source/content matched all 1,598 files in the initial isolated copy (middleware excluded because only the QA copy has instrumentation). `git diff --check` passed. The existing branch remains authoritative for review; no history rewrite, stash, reset, push, merge or deploy was performed.

| Order | Proposed commit | Exact scope / representative paths | Dependencies and exclusions |
|---|---|---|---|
| 1 | `feat(theme): expand shared icon authoring coverage` | `components/redesign/candy-icon.tsx`, its test, icon-only hunks in `lib/themes/theme-registry.ts`, `scripts/audit-theme-runtime-coverage.mjs`, runtime/landing asset coverage tests | Theme Builder foundation. Keep cosmetic-family hunks for commit 2. |
| 2 | `feat(cosmetics): add local board shop and equipment integration` | New `lib/cosmetics/`, `components/cosmetics/`, `app/api/cosmetics/`, `app/api/dev/cosmetic-assets/`, `app/dev/cosmetic-shop/`, `game/game-board.tsx`, product providers, shop sheets, cosmetic copy, Peones source type/schema test, rate-limit entries, cosmetic theme family/catalog/registry/upload-target hunks, existing cosmetic docs/scripts/e2e, `supabase/migrations/20261114000000_board_cosmetics.sql` | Requires applicable Theme Builder hunks from 1. This is consolidation of existing work, not authorization to execute the migration, modify Supabase or purchase anything. Review existing public template flag additions separately without exposing real values. |
| 3 | `style(brand): retain Wolf Archmage and generated brand assets` | Modified `public/art/avatar-lite-hub*`, `public/art/favicon-wolf*`, Web app icon/apple-icon/favicon and Landing icon/favicon assets | Independent art group. Preserve existing PRO art; no regeneration. Confirm landing/Web artifact parity. |
| 4 | `feat(hints): share progressive cues and hint checkout recovery` | `lib/game/exercise-hint.ts` and test; `components/exercises/{hint-motion,use-progressive-hint,exercise-hint}.tsx` and wrapper test; `app/progressive-hint.css`; locale layout import; `board.tsx`; hint-only hunks of `exercises-screen.tsx`; `peones-hint-button.tsx` and test; Get Peones sheet and test; relevant EN/ES copy | Keep hint engine, async confirmation guards, three-stage UI and checkout wrapper atomic enough to compile. Board cosmetic changes remain in 2. Split shared copy files by hunk. |
| 5 | `feat(learn): preserve rook journey and Android access metadata` | Journey-only hunks in `exercises-screen.tsx`; `content/exercises.json`, generated puzzles; `lib/game/types.ts`, content catalog, import-puzzles, builder state/page, dev publish stripping; Jugar/Play copy hunks | Journey depends on 4 for the integrated exercise screen. Types, validators, authoring and generated metadata must land together; do not regenerate or replace the catalog blindly. Web metadata alone is not Android runtime adoption. |
| 6 | `docs(ops): retain hibernation verification and manual release guidance` | Existing `docs/ops/feature-hibernation.md` edits, sanitized and reviewed | Documentation of prior owner work; no release commands executed. |
| 7 | `docs(qa): record phase 2.1.2 local acceptance` | This reviewed report, selected sanitized screenshots if explicitly approved | Depends on final results. Exclude `.cache`, raw logs, temporary profiles and whole `output/`; select evidence explicitly. |
| Deferred | Android source adoption and recovery consolidation | Recovery ZIP Android checkpoint-source/adoption patches and local checkpoint workspace | Sources are not materialized in the main app tree. Reconcile baseline and cumulative patch overlap in a separate approved step; no automatic application and no staging checkpoints, binaries or signing material. |

Cross-cutting `.gitignore` signing exclusions should be a small separately reviewed hygiene hunk (or accompany approved Android source adoption). Existing `apps/landing/next-env.d.ts` is generated framework output; leave it out of feature commits until the owner reviews whether the changed references belong to the intended Landing toolchain. Preserve the local file meanwhile.

Before any approved commit: select explicit paths/hunks, inspect the complete staged diff, run checks for that coherent group, and use Conventional Commits with the requested signature `Wolfcito 🐾 @akawolfcito`. No `git add .` was used. No commits have been created. Final commit grouping remains a proposal, not approval to modify history or publish.

Sensitive-file inventory found zero tracked private environment/signing files outside public `.env.example`/`.env.template` references; local environment files, signing extensions, private paths and checkpoint trees are ignored. No secret values were displayed or staged. This is a file-inclusion check, not a comprehensive secret-history audit; full review of each staged group is still mandatory before committing.


## Remaining acceptance gates

- [ ] Accessible MiniPay QA URL plus an isolated test wallet/ledger, followed by physical WebView tests for one spend per attempt, retries, navigation and late responses. Never substitute production economic operations.
- [ ] Locate the two preceding phase reports and reconcile their historical acceptance scope.
- [ ] Reconcile preserved Android recovery/adoption sources in a separately approved consolidation step; validate BONUS and Android adoption without replacing signed 1.0.2 (3).
- [ ] Owner review of PRO/default art and remaining ES authored text / miniature title truncation / purchase-modal coverage.
- [ ] Owner approval of the proposed explicit-path/hunk commit groups before any staging or commits.

Review readiness means the diagnostic, scoped local evidence, storage ledger and commit proposal are ready for inspection. It does not mean complete functional acceptance, release readiness or permission to publish.
