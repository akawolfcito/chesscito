-- Novena 2026: allow the `novena_book` spend source (coloring book for 10 Peones).
-- Spec: private/superpowers/specs/2026-12-08-novena-book-redemption-spec.md
--
-- Only the CHECK changes: `peones_spend` has no target allowlist, so it accepts
-- any source this constraint allows (verified read-only in prod, 2026-12-08).
--
-- ⚠️ Prod sits at 20261006000000; 20261114000000_board_cosmetics is NOT applied
-- and redefines this same CHECK. Its list was edited to include `novena_book`,
-- so applying it later keeps these rows valid. Applying it after this one is
-- out of order: use `supabase db push --include-all` or apply it by hand.
--
-- Rollback (only while no `novena_book` row exists): re-add the list without it.
begin;

alter table public.peones_ledger drop constraint peones_ledger_source_check;
alter table public.peones_ledger add constraint peones_ledger_source_check check (source in (
  'daily_tactic', 'daily_streak_bonus', 'daily_lab', 'exercise_completion',
  'labyrinth_completion', 'senda_milestone', 'pack_purchase', 'welcome_pack',
  'coach', 'hint', 'retry', 'save_game', 'labyrinth_key', 'admin_grant', 'shield',
  'novena_book'
));

commit;
