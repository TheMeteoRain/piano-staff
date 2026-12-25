# Test scores

MuseScore 4.5 exports from the [OpenScore Lieder corpus](https://github.com/OpenScore/Lieder),
dedicated to the public domain under CC0 1.0. Each is a voice part plus a piano
part on two staves.

| File                                                    | Piece                               | Source path in OpenScore/Lieder                                                                                                                  | Covers                                   |
| ------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------- |
| `schumann-op25-18-venetianische-lieder-2.mxl`           | Schumann, Myrthen Op. 25 No. 18     | `scores/Schumann,_Robert/Myrthen,_Op.25/18_Zwei_venetianische_Lieder_II_(Wenn_durch_die_Piazza)/lc6969398.mxl`                                   | pedal, repeats, first and second endings |
| `schumann-op48-04-wenn-ich-in-deine-augen-seh.musicxml` | Schumann, Dichterliebe Op. 48 No. 4 | `scores/Schumann,_Robert/Dichterliebe,_Op.48/04_Wenn_ich_in_deine_Augen_seh’/lc4978368.mxl` (unzipped, so the plain MusicXML path is tested too) | 32 ties, pedal, no repeats               |
| `brahms-op19-2-scheiden-und-meiden.mxl`                 | Brahms, 5 Poems Op. 19 No. 2        | `scores/Brahms,_Johannes/5_Poems,_Op.19/2_Scheiden_und_Meiden/lc5069028.mxl`                                                                     | repeats, endings, pedal                  |

Scores in `local/` (git-ignored) are also tested when present, for checking
private files without committing them.
