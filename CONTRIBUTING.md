# Contributing to Night Reader

Thank you for considering a contribution! Night Reader is a community FOSS
project — bug reports, documentation, translations and code are all welcome.

## Ground rules

1. **Keep it clean-room.** Do not submit code, assets, or string resources
   copied from proprietary reader applications (including decompiled output).
   Feature suggestions phrased as behaviour ("app should do X") are fine.
2. **No tracking, no ads, no proprietary dependencies.** Dependencies must be
   open source and usable under the MIT license of this project.
3. **Night-first design.** UI changes should look great on a pure-black theme
   and remain readable on light themes.

## Workflow

1. Fork & create a branch: `git checkout -b feat/my-feature`.
2. Install dependencies: `npm install`.
3. Make your change, keep TypeScript strict-clean: `npx tsc --noEmit`.
4. Test on a device or emulator: `npm run android`.
5. Update [CHANGELOG.md](CHANGELOG.md) under *Unreleased*.
6. Open a pull request with a short description and screenshots/GIFs for UI
   changes.

## Commit style

`type(scope): summary` — e.g. `feat(reader): add volume-key page turn`,
`fix(epub): handle missing NCX`, `docs: expand OPDS section`.

## Reporting bugs

Include: device/Android version, app version (Settings → About), steps to
reproduce, expected vs actual behaviour, and the book format that triggers the
issue when relevant (a minimal sample file helps a lot).
