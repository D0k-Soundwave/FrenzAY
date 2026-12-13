# About {app} (M4.4, LIC-004)

Status: **approved by D0k, 30 November 2026,** from the mock-up shown in chat (dialog layout as section 2), with his changes: the Made by line, and the Thanks list below.

Requirements: LIC-004 (About and credits, with notices and licence texts), `docs/09-licensing.md` point 6 (source link) and its credit lines (fonts "credit in About"), NFR-009 (the name from the identity file). Wording is in help text section AQ.

## 1. Where it opens

- Pro: Help, About {app}.
- Simple: the Help menu's last item, About {app}.
- Command search: "About".
- A dialog over the app, 640 px wide on desktop, a full sheet on tablets and phones. Close with Close or Escape.

## 2. What it shows, top to bottom

1. **Name and version:** the app's mark and name from the identity file, then "Version {version}" and the release date. The version comes from `App.version` (M7.4).
2. **One line:** `about.tagline`.
3. **Made by:** `about.made-by`: "Made by D0k (Raww Arse)" (D0k, 12 December 2026), where "D0k" is the link, to https://github.com/D0k-Soundwave (opens in a new tab); no e-mail address or separate address is shown. Raww Arse is D0k's ZX Spectrum demo group. The app names no other author and no contributor list until there is a second human contributor.
4. **Your music is yours:** `about.yours`, the same promise as the Export dialog (`export.yours`).
5. **Licence:** `about.licence`, with two buttons: **Read the licence** (the GPL text, shown in the dialog from a JS string file, never fetched) and **Source code** (the repository's web address, a new `sourceAddress` field in the identity file; opens a new tab, and is the only link that leaves the app).
6. **Built with:** one row a component that ships in the app, from `THIRD_PARTY_NOTICES.md` with status "In use": name, author, licence, and **Licence text** to read it in the dialog. Today: ayumi (MIT), Inter, JetBrains Mono and Space Grotesk fonts (OFL 1.1), VexFlow (MIT), Bravura and Academico (OFL 1.1, inside VexFlow), structured-clone (ISC, inside VexFlow). Planned items appear only when they ship.
7. **Thanks:** the courtesy credits of `THIRD_PARTY_NOTICES.md`, as plain text (no code used): S.V. Bulba (the Vortex Tracker II player that PT3 playback matches); Vince Weaver (PT3 notes), Arnaud Carré (YM format), Project AY, Julien Névo (Arkos Tracker); avray.ru and RAMSOFT (the Sound Tracker format notes). Then one line, `about.thanks-to`: "With thanks, respect and love to Agent-X, LaesQ, oRs, Yerzmyey and Gasman – you guys are the greatest!" (D0k, 30 November 2026).
8. **Close.**

## 3. Rules

- Everything works from a folder: licence texts are JS strings loaded with the About group on first use; nothing is fetched.
- The list is built from one data file generated from `THIRD_PARTY_NOTICES.md`, so a test can check that every "In use" row appears and every shipped vendor file has its row.
- No AI tools, models or companies are named anywhere on the screen.
- In Simple and Pro alike; the same words in both.

## 4. Tests to write with it

- Opens from Help, command search and Escape closes it.
- Every "In use" row of the notices is listed with its licence text.
- The version shown equals `App.version`; the name equals the identity file's.
- The source link is the identity file's `sourceAddress`.
- No text on the screen contains a forbidden name (the attribution test's list).
