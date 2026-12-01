# Feature availability and release QA

## Product policy

| Feature | Play | Learn | Full | Reactivation |
| --- | --- | --- | --- | --- |
| Founder | Off | Off | Off | Set `NEXT_PUBLIC_FOUNDER_BADGE_ENABLED=true` at build time for Play or Full. Learn has no Founder surface. |
| Inbox | Off | Off | Off | Set `NEXT_PUBLIC_INBOX_ENABLED=true` at build time. |
| PRO | Off | Off | Off | Set `NEXT_PUBLIC_PRO_ENABLED=true` for historical entitlement reads and display. Sales are separately paused by the existing server and client policy. Reopening sales requires restoring and verifying the payment flow. |
| Coach AI and credits | Off | Off | Off | Review and change the existing `COACH_AI_ENABLED` availability control. The Arena also reads `NEXT_PUBLIC_ENABLE_COACH`. |

Founder ownership, Inbox history, subscriptions and Coach data are retained. Paused status routes return a feature-specific error before access to external services. Coach job polling returns a terminal state so an older client can stop polling. Coach history and retention continue independently of AI availability.

## PRO dependencies

| Consumer | Behavior during hibernation |
| --- | --- |
| Hub, Arena, exercises, Account, Profile and global theme | Connected users receive the standard state. PRO status, indicators and commerce are hidden. The Full Hub Coach entry opens the history directly. |
| Daily tactics and Learn Focus Days | Standard access and rewards apply. Existing direct Season Pass checks still use the Season Pass entitlement. |
| Theme assets | The default asset tier applies without PRO. Learn can still select the Training Pass presentation using a direct Season Pass. |
| Peones spends and Coach | Standard pricing, quotas and authorization apply. A paused PRO flag never grants a bypass or starts AI. |
| Shop | The live catalog omits Founder and PRO SKUs while preserving their identifiers and historical code. |

Pass-gated content retains its direct Season Pass requirement. Product still needs to decide what access should look like for any lane whose alternative to progression is a paused pass sale. This release applies the existing free progression and does not broaden reward, quota or privilege rules.

## Phase 1 test evidence

The original Vitest run at the production baseline plus the Phase 1 changes reported 9,418 passed, 11 failed and 1 todo. The failure list below comes from that run. The first eight used the same incomplete module mock. The historical baseline was checked separately for the Mini Arena test and for the presence of the todo. A full baseline run was not available.

| Suite and file | Exact test name | Original error and classification | Relation, baseline and correction | Later evidence |
| --- | --- | --- | --- | --- |
| HubScaffoldClient — Lite Mode · `hub-scaffold-client.test.tsx` | does not navigate to /arena when arena CTA is pressed in Lite Mode | Missing `isFounderBadgeEnabled` export, incorrect mock | Phase 1 introduced the new consumer. Added the missing flag mock. Individual baseline result unavailable. | Phase 1 focused rerun passed. |
| Same | does not navigate to /coach when coach CTA is pressed in Lite Mode | Same missing export, incorrect mock | Same correction and baseline status. | Passed in focused rerun. |
| Same | does not fire monetization telemetry for PRO in Lite Mode | Same missing export, incorrect mock | Same correction and baseline status. | Passed in focused rerun. |
| Same | opens Daily from the passport, in place, with no trophy chip left to tap | Same missing export, incorrect mock | Same correction and baseline status. | Passed in focused rerun. |
| Same | renders the 21-Day Challenge card with passport dots in Lite Mode | Same missing export, incorrect mock | Same correction and baseline status. | Passed in focused rerun. |
| Same | does not show MiniArena tile in Lite even when rook stars >= 12 | Same missing export, incorrect mock | Same correction and baseline status. | Passed in focused rerun. |
| Same | a local daily completion moves the streak but never invents Focus Days progress | Same missing export, incorrect mock | Same correction and baseline status. | Passed in focused rerun. |
| Same | the streak block advances reactively after a daily completion, with no navigation | Same missing export, incorrect mock | Same correction and baseline status. | Passed in focused rerun. |
| Special Training celebration — the CTA opens the door it promised · `special-training-cta.test.tsx` | opens the mini-arena sheet in place instead of navigating to a hub with no tile | 5-second timeout, flaky run. The exact resource bottleneck was not measured. | Baseline and candidate passed in isolation. Reran with a longer command-level timeout; assertions unchanged. | Baseline and Phase 1 focused reruns passed. |
| t() key resolution — no raw key paths in the UI · `t-key-scan.test.ts` | every literal t("key") call resolves to a string in the EN bundle | 5-second timeout, flaky run. The exact resource bottleneck was not measured. | Individual baseline unavailable. Reran with a longer command-level timeout; assertions unchanged. | Phase 1 focused rerun passed. |
| AT-9 — no real issued code is committed · `attribution.test.ts` | finds no attribution-shaped code outside the test allow-list | `git ls-files` ran outside a Git repo, environment restriction | Reattached Git metadata to the isolated checkout; assertions unchanged. Individual baseline result unavailable. | Phase 1 focused rerun passed. |

**P2 technical debt.** The intentionally pending `it.todo` is **a bare ?content= deep link should survive progress hydration (pre-existing race)** in `featured-minigame-open.test.tsx`. It is present in the available history since commit `732252ee` on 2026-11-08. A bare link can be consumed while saved progress is still loading. The featured entry has separate active coverage and uses a different eligibility path. The todo protects active deep links and remains pending because changing when exercise restoration consumes its request would change gameplay outside this release.

## Season Pass access review

The versioned catalog contains two pass-only levels in the Knight Tour lane. The table describes the approved configuration with PRO and Season Pass sales paused.

| Mode and surface | Level | Restriction | Free progression | Player experience |
| --- | --- | --- | --- | --- |
| Learn, Exercises → Knight → Knight Tour | Wider Ground | Active direct Season Pass required | The Short Tour is playable. Free progress does not replace the entitlement. | An explicit locked tap opens Shop; direct and automatic entry return to the path. The paused sales configuration offers no Season Pass purchase. |
| Learn, Exercises → Knight → Knight Tour | The Long Tour | Active direct Season Pass required | The Short Tour remains the free alternative. Free progress does not replace the entitlement. | Same lock and Shop behavior; an existing valid pass can satisfy the entitlement. |
| Play and Full | Same catalog | Play routes Exercises to Learn. Full keeps its internal catalog access. | Full still applies the normal curricular requirements. | Neither mode adds a new direct Season Pass gate. |

Product decision pending. Determine what the locked Learn levels should communicate or offer while sales are paused. The inventory covers the versioned catalog; production-only catalog overrides and runtime sales settings require separate verification.

## Release procedure

1. Integrate the dedicated branch after reviewing the diff and the mobile QA evidence.
2. Use the [deployment topology](deployment-topology.md) to confirm the mode, project and pinned revision for each manually approved deployment.
3. Compare equivalent pre-release and post-release traffic windows. The supplied Play baseline contained 277 calls and 36.3 seconds of Active CPU for Founder, Inbox, PRO status and Coach Credits combined. Treat this as potential savings. Calls from older client bundles can still reach the guards.
4. Roll back by restoring the previous known-good revision for the affected app. The font and feature commits can also be reverted independently in reverse dependency order. This release requires no schema rollback.

## Phase 1.2 browser verification

Candidate `1eb538aa355e53138c6310cd994b7a00c3bec576` was compared with baseline `d31908f` using local production builds, simulated MiniPay accounts and equivalent browser API fixtures. All six matrix cases passed for each revision. Play and Full used the Arena Leaderboard deep link, which is supported by both revisions. The Arena dock omits the Leaderboard button in both revisions.

| Mode | CSS viewport widths | API requests per width, baseline → candidate | Coach History |
| --- | --- | --- | --- |
| Play | 360 and 390 | 42 → 26 | 2 → 1, candidate request from the Journal |
| Learn | 360 and 390 | 29 → 22 | 0 → 0 |
| Full | 360 and 390 | 57 → 46 | 2 → 1, candidate request from the Journal |

No candidate case sent requests for Founder Status, Inbox, PRO Status, Coach Credits or My Victories. Both revisions recorded zero browser calls to Google Fonts. For baseline build parity, the test supplied cached Google CSS and the original WOFF2 bytes to Next.js. The candidate built from its checked-in font assets.

### Future manual release

After approval, prepare the clean export from the exact revision approved on main. Verify targets, variables, prior deployments and published aliases against the canonical [deployment topology](deployment-topology.md) and the current operator record. Commands below are recipes for a future authorized operation.

Play, from the reviewed repository export:

```bash
vercel deploy . --project chesscito-play --scope caos19 --prod --yes
```

Learn, from its own reviewed export. Fill both variables from the verified project and team:

```bash
vercel deploy . --project "$LEARN_VERIFIED_PROJECT" --scope "$LEARN_VERIFIED_SCOPE" --prod --yes
```

Landing, from the reviewed repository root:

```bash
pnpm --filter landing run build:vinext
pnpm --filter landing run verify:vinext --release
pnpm --filter landing run deploy:vinext --execute
```

Full is an internal validation mode in the reviewed source. The release record does not identify a separate Full production deployment.

For Play and Learn, retain and restore the prior known-good production deployment within the matching Vercel project. For landing, retain the prior Cloudflare Worker version and restore it for the same Custom Domain. For Full, rebuild the previous QA revision in Full mode. Verify revision, alias, fonts and key mobile routes after each rollback.

Repository workflows use main/PR checks or scheduled/manual maintenance. Play's domain was verified and the visible Vercel team returned no linked Git projects. Learn project configuration was inaccessible and Cloudflare Git integration and external deployment hooks still require verification. Keep the working branch local until those checks are complete.
