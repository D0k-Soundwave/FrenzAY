# 16 Name and brand

The tool is called **FrenzAY**, one spelling everywhere. The project file extension, repository, web address and package name are `.FrenzAY`, `D0k-Soundwave/FrenzAY`, `d0k-soundwave.github.io/FrenzAY`, `frenzay`.

## Where the name comes from

- **Frenzy** is one of Soundwave's cassette Transformers. He is Rumble's twin, and their attack is a sonic pile-driver, which suits a tool built for chiptune bass and drums.
- **AY** is the sound chip. Swapping the "y" for "AY" follows the pun style of the owner's other tools, such as PixULA.
- The tool belongs to the **Soundwave.Team** family of tools, named after Transformers and especially the cassettes.

## Spelling rules

| Where | Form |
|---|---|
| The shown name: prose, UI, titles, About screen | `FrenzAY`: capital F, lower-case "renz", capital A and Y, no hyphen. Case-sensitive. |
| Repo, folders, file extension, URLs | `FrenzAY` |
| npm `package.json` `name` field only | `frenzay`: the single exception, because npm rejects capital letters in new package names |
| Window title | `FrenzAY` (`FrenzAY – <song name>` when a song is open) |
| App root accessible name | `role="application"` with `aria-label="FrenzAY"`; the e2e tests match the identity file's name |
| Tagline | "AY music for the ZX Spectrum" |
| Byline | "from Soundwave.Team" |

Never write "frenzay" (outside `package.json`), "Frenzay", "FRENZAY", "FrenzAy" or any hyphenated form for the shown name. Identifiers keep the exact case too, for example `FrenzAYApp` or `--FrenzAY-accent`.

The web address is the repository's GitHub Pages address, `https://d0k-soundwave.github.io/FrenzAY/`.

## Addresses

- Web app: `https://d0k-soundwave.github.io/FrenzAY/`, served by GitHub Pages from the repository
- Repository: `D0k-Soundwave/FrenzAY` on GitHub, public, under D0k's own account. It can be transferred if a soundwave-team organisation is created. GitHub keeps the case you type. A small unrelated repo called `frenzaydev/frenzay` already exists.
- npm: `frenzay` was free when checked on 10 November 2026. Lower case is forced by npm here only. Reserve it only if we publish a package.

## Trademark care

- **Transformers:** Hasbro owns "Transformers" and the character names. Use the AY spelling only. Don't use Hasbro logos, character artwork or the word "Transformers" in the product.
- **ZX Spectrum and Sinclair:** Sky owns these marks. Say "for the ZX Spectrum" in descriptions, but never put "ZX" or "Sinclair" in the product name or logo.
- **The logo:** must be original, for example a stylised cassette or waveform with "AY" picked out in the accent colour.

## The name may change

"FrenzAY" is the working name and may be replaced. The app is built so that a rename is one step (NFR-009): one identity file holds the name, short name, project file extension and web address; user-facing text uses a `{app}` placeholder; code, storage keys and the project file's internal mark use neutral words; a rename tool updates the page title, manifest, package name and README. Rules above about case and spelling apply for as long as the name stands. Planning documents are renamed by search and replace when the time comes.
