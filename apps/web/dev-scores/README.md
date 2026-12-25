# Sample scores

Photos of printed music for trying the import by hand, without bringing your
own. The dev server (`pnpm dev`) and builds with `DEVELOPMENT_TOOLS=true` offer them in Import under
"Sample scores"; choosing one adds its photos as if they were picked from the
device. Release builds don't include them.

The folder is for your own machine: git ignores everything in it but this file,
since printed music is usually copyrighted. With no scores in it, Import leaves
the group out.

To add a score, drop in a new folder of numbered images:

```
dev-scores/<slug>/1.png
dev-scores/<slug>/2.png
```

- PNG, JPEG or WebP, in page order by number.
- The name shown is the slug with dashes as spaces ("my-piece" → "My piece"),
  or the first line of an optional `name.txt` in the folder.

No code change is needed; the folders are found at build time.
