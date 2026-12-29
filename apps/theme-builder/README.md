# Theme Builder

Local tool to replace the art of the game (`apps/web`) and the landing
(`apps/landing`). It runs on its own: Play, Learn and the landing can be off.

```bash
pnpm theme-builder   # from the repo root, opens http://localhost:3200
```

- **Images and registry stay where they were.** Uploads write to
  `apps/web/public` or `apps/landing/public`, and slot modes to
  `apps/web/src/lib/themes/theme-registry.ts`.
- **Undo history** stays in each app's `.theme-builder-trash/`.
- **Never deployed.** There is no `build` script, it listens on this computer
  only, and new art reaches players through a normal commit and deploy.
- `@/` imports here point at `apps/web/src`.
