# Citrine

A single-file Markdown editor for Zola pages: live preview that matches the
Ametrine theme, a toolbar that inserts every element of the demo page, date
and time fields, a banner photo, a page color, and export of the `.md` plus
its media as a `.zip` or `.tar`.

No dependencies and no network requests: the built file runs straight from
`file://` or from any static server.

Live at https://j2005j.github.io/citrine/

## Layout

| Path | What it is |
| --- | --- |
| `src/index.html` | page markup |
| `src/app.css` | styles |
| `src/app.js` | application code: Markdown renderer, front matter writer and parser, undo stack, ZIP and TAR writers |
| `samples/ametrine-banner.jpg` | sample banner photo, embedded as a data URI |
| `tools/build.py` | builds the single file |
| `index.html` | build output: open, serve or ship this one |
| `tests/` | Playwright checks, run against the built file |

Edit the files in `src/`. `index.html` is generated and every build
overwrites it.

## Build

    python3 tools/build.py

## Run

    python3 -m http.server 8765 --bind 0.0.0.0

then open http://localhost:8765/, or open `index.html` directly in a
browser.

## Credits

Built against the [Ametrine](https://github.com/daudix/Ametrine) Zola theme by
Daudix. The preview styles, the Tera components, the statements and the demo
content all follow that theme, and the live site is what the preview is
meant to match: https://ametrine.daudix.one/

The sample banner photo comes from https://ametrine.daudix.one/blog/ametrine/,
photo of ametrine from
https://www.geologyin.com/2021/04/the-colorful-charm-of-ametrine.html.

Licensed under the MIT License, see `LICENSE`.

## Tests

    cd tests
    python3 test_editor.py
    python3 test_export.py

`test_editor.py` drives the page with Playwright (64 checks),
`test_export.py` checks that the ZIP and TAR round trip. Both need
`playwright` with Chromium installed.
