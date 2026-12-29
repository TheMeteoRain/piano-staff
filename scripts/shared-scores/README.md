# The Shared catalogue

Makes `data/shared/`, which the backend serves (`apps/api`, `/v1/shared`;
`docs/backend.md` › Shared). It is data, in no build: the server gets a new
catalogue without a release. It holds `catalogue.json` (every piece, what the app
lists and searches), `openings.<hash>.bin` (each score's first measures) and
`scores.<hash>.bin` (each score). The app reads a slice of a `.bin` at a time.
The `.bin` files are kept in Git LFS.

## Where the scores come from

| Id | Collection | Licence | Commit used |
|---|---|---|---|
| `k:` | Solo piano scores of PDMX, from `github.com/NobiDevs/keyframe-library` | CC BY 4.0, its scores public domain or CC0 | `41420fd705cb` |
| `m:` | Folk tunes of PDMX, from `github.com/owoswsoffical-debug/magic-music-notes` | the same | `477aa86a652a` |
| `l:` | OpenScore Lieder Corpus, `github.com/OpenScore/Lieder` | CC0 | `38c5db510224` |

Songs by composers who died after 1930 stay out, and so do the scores in
`left-out.json`: their music, arrangement or words are still in copyright,
though their uploaders marked them free. `folk.json` names the folk
tunes picked by hand and what each is called.
A score whose times Verovio gets wrong, so that it stays silent or jumps about,
is left out too (`plays` in `facts.ts`); `read.ts` writes it as an error.

## Making it again

Everything downloaded goes in one folder outside the repo (`$O`), as
`keyframe/`, `lieder/` and `magic/`, with `list.json`: `[{ "id", "path" }]`
for each score file. An id is `k:` and the id in keyframe's `index.json`,
`l:` and the path under `lieder/scores/`, or `m:` and the id in magic's
`index.json`.

```bash
# reads every score with Verovio, in four parts at once (about ten minutes)
for i in 0 1 2 3; do node_modules/.bin/jiti scripts/shared-scores/read.ts $O/list.json $O/facts$i.jsonl $i 4 & done; wait
# titles, levels, versions, and the three files
node_modules/.bin/jiti scripts/shared-scores/build.ts $O $O/facts?.jsonl
```

`build.ts` reads the `catalogue.json` it is about to replace, so have the last
published one in `data/shared` before building. Each score in it ends with a
fingerprint, the start of its file's SHA-256, and when the file last changed, in
seconds since 1970 (UTC). A score with the same fingerprint keeps its date;
a new or changed one gets the time of the build, and everyone who added it is
told an update is available. Without the last catalogue every score gets a new
date; that alone tells nobody anything, as the fingerprint has to differ too. The same music packs to the same bytes, in any time zone, as long as
`fflate` packs the same way: after upgrading it, check that `scores.<hash>.bin`
keeps its name, or every score counts as updated.

Levels are estimated from the notes (`packages/core/src/level.ts`, which
the learner's own scores use too): right or one
off for 70 of the 73 well-known pieces they were fitted to.
The catalogue holds them as they were when it was made: after a change to
`level.ts` or to how the engine finds the hands (`staffParts`), make it again, or
Shared says another level than the Library.
