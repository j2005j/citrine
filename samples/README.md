# Sample images

Example banner photo shipped with the Citrine editor. It is embedded in
`citrine-editor.html` as a data URI so the editor stays a single self-contained
file (works from `file://` too); this file is kept here for reference and for
dropping into a Zola page folder as a colocated `banner`.

| File | Source | Credit |
| --- | --- | --- |
| `ametrine-banner.jpg` | https://ametrine.daudix.one/blog/ametrine/ (colocated `banner.jpg` of the Ametrine post) | Photo of ametrine from https://www.geologyin.com/2021/04/the-colorful-charm-of-ametrine.html |

The Ametrine theme itself, by Daudix: https://github.com/daudix/Ametrine (Zola theme).

The sample belongs to the demo document: the **Banner photo** dropdown offers
it only while the demo is loaded. A new or opened project starts without it,
so its banner is a photo the user attaches themselves.

In the editor the photo is shown above the page title in the live preview and
exported next to the `.md` inside the `.zip` / `.tar`.

Only `banner = "banner.jpg"` goes into the front matter (`[extra]`). The
credit is not front matter: the preview shows the credit of the sample photo
from the table above, under the page title.
