# PACE extras stock

## Problem

Schools keep spare PACEs that belong to no student. PACE Inventory only tracks per-student
supply and orders, so a Head cannot see spares and orders PACEs that are already on the shelf.

## Approach

- New `PaceExtraStock` row per (subject, PACE number) holding a `quantity`. Head-only, like the
  rest of PACE Inventory (confirmed with the product owner on 2026-12-08).
- New **Extras** tab in PACE Inventory: add spares (subject, PACE numbers, quantity) and correct
  counts with − / +.
- The order modal marks future PACEs that have spares. Picking one takes it from extras instead
  of ordering it. One mutation, `academicInventory.orderWithExtras`, does both halves in a single
  serializable transaction: decrement each spare (guarded by `quantity > 0`), add a
  `StudentPaceSupply` row with the new source `Extras`, and create orders for the rest.
- `quantity` never goes below zero (DB check constraint plus a guarded `updateMany`). Rows at zero
  stay and are hidden from reads.

## Data model

`PaceExtraStock(id, subjectId, paceNumber 1001–1144, quantity >= 0, updatedById, createdAt,
updatedAt)`, unique `(subjectId, paceNumber)`. `StudentPaceSupplySource` gains `Extras`.

## Failure modes

- Two Heads assign the last spare at once: the guarded decrement matches zero rows for the loser,
  the transaction rolls back and the API returns `CONFLICT` with the PACE number.
- Stale modal: server re-checks assignment, availability and stock; nothing is written on failure.

## Security and privacy

RLS policy restricts the table to `app.user_role = 'Head'`; ownership and grants follow the managed
Postgres pattern. No PII. Every write creates an `AuditLog` row.

## Rollout and rollback

Additive migration. Rollback: drop the table; `Extras` supply rows remain valid history. Mobile
inventory ignores the new query and keeps working; mobile extras support is follow-up work.

## Success metric

Fewer orders created for PACEs already held as spares (visible in audit logs as `Extras` supply).
