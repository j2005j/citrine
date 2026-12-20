import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

from playwright.sync_api import sync_playwright

errors = []
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page()
    page.on("console", lambda m: errors.append(f"[{m.type}] {m.text}") if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(f"[pageerror] {e}"))
    # accept dialogs: the unsaved-changes warning and the New/Demo confirm
    page.on("dialog", lambda d: d.accept())
    page.goto("file://" + os.path.join(ROOT, "index.html"))
    page.wait_for_timeout(600)

    # the editor opens on an empty document, the demo is what Demo loads
    starts_empty = (page.evaluate("document.querySelector('#src').value") == ""
                    and page.locator("#preview .empty").count() == 1
                    and page.locator("#page-head").count() == 0
                    and page.eval_on_selector_all("#fm-banner option", "e => e.map(o => o.value)") == [""]
                    and page.eval_on_selector("#st-dirty", "e => e.classList.contains('hidden')"))
    page.click("#btn-demo")
    page.wait_for_timeout(700)

    # basic render checks
    checks = {
        "preview has h2": page.locator("#preview h2").count() > 0,
        "preview has table": page.locator("#preview table").count() > 0,
        "preview has code": page.locator("#preview pre code").count() > 0,
        "github alert": page.locator("#preview .markdown-alert").count() > 0,
        "custom alert": page.locator("#preview blockquote.markdown-alert-yellow, #preview .markdown-alert").count() >= 2,
        "crt": page.locator("#preview pre.crt").count() > 0,
        "overflow": page.locator("#preview .overflow-auto").count() > 0,
        "youtube": page.locator("#preview iframe[src*='youtube']").count() > 0,
        "emoji": page.locator("#preview img.emoji").count() > 0,
        "details": page.locator("#preview details").count() > 0,
        "dl": page.locator("#preview dl").count() > 0,
        "aside": page.locator("#preview aside").count() > 0,
        "kbd": page.locator("#preview kbd").count() > 0,
        "mark": page.locator("#preview mark").count() > 0,
        "spoiler": page.locator("#preview .spoiler").count() > 0,
        "buttons": page.locator("#preview .buttons").count() > 0,
        "checkbox input": page.locator("#preview input[type=checkbox]").count() > 0,
        "range input": page.locator("#preview input[type=range]").count() > 0,
        "task list": page.locator("#preview li.task").count() > 0,
        "footnotes": page.locator("#preview .footnotes").count() > 0,
        "toc": page.locator("#preview .toc").count() > 0,
        "statements": page.locator("#preview .statement-container").count() == 3,
        "linenos": page.locator("#preview pre .ln").count() > 0,
        "hr": page.locator("#preview hr").count() > 0,
        "progress": page.locator("#preview progress").count() > 0,
    }

    # toolbar: bold button wraps selection (demo starts with "## Markdown")
    page.locator("#src").click()
    page.evaluate("document.querySelector('#src').setSelectionRange(3, 11)")
    page.locator('.tbtn[data-md="**"]').click()
    bold_ok = page.evaluate("document.querySelector('#src').value").startswith("## **Markdown**")

    # heading button
    page.locator('.tbtn[data-line="## "]').click()
    h2_ok = page.evaluate("document.querySelector('#src').value").startswith("## ## **Markdown**")

    # alert dropdown: GitHub alert
    page.locator('#dd-alert > .tbtn').click()
    menu_open = page.locator('#dd-alert').evaluate("el => el.classList.contains('open')")
    page.locator('#dd-alert [data-gh="NOTE"]').click()
    cmp_ok = "> [!NOTE]" in page.evaluate("document.querySelector('#src').value")
    cmp_ok = cmp_ok and not page.locator('#dd-alert').evaluate("el => el.classList.contains('open')")

    # alert dropdown: custom colored alert
    page.locator('#dd-alert > .tbtn').click()
    page.locator('#dd-alert [data-alert="red"]').click()
    custom_alert_ok = '{% <alert icon="caution" title="Title" color="red"> %}' in page.evaluate("document.querySelector('#src').value")

    # element button
    page.locator('.tbtn[data-el="details"]').click()
    el_ok = "<details>" in page.evaluate("document.querySelector('#src').value")

    # now button inserts timestamp
    page.locator("#now-btn").click()
    now_ok = page.evaluate("document.querySelector('#src').value").count("20") > 0

    # date fields populated
    date_ok = page.evaluate("document.querySelector('#fm-date').value") != ""

    # updated toggle shows fields
    page.locator("#fm-upd-on").check()
    upd_visible = page.locator("#updated-fields").evaluate("el => el.classList.contains('on')")

    # front-matter generation
    fm = page.evaluate("buildFrontMatter()")
    fm_ok = fm.startswith("+++") and "title =" in fm and "date =" in fm and "updated" not in fm.split("[taxonomies]")[0]

    # updated included when checked
    page.locator("#fm-upd").fill("2025-02-03T14:30")
    fm2 = page.evaluate("buildFrontMatter()")
    upd_ok = "updated =" in fm2

    # export zip: check entries build (can't download easily, test the function)
    entries_ok = page.evaluate("""async () => {
        const { entries } = await exportEntries();
        const names = entries.map(e => e.name);
        const banner = entries.find(e => e.name === 'banner.jpg');
        return names[0] === 'index.md' && entries[0].data.length > 100
               && !!banner && banner.data.length > 10000;
    }""")

    # zip structure validity: build and check magic bytes
    zip_ok = page.evaluate("""async () => {
        const { entries } = await exportEntries();
        const blob = await makeZip(entries);
        const buf = new Uint8Array(await blob.arrayBuffer());
        return buf[0] === 0x50 && buf[1] === 0x4b; // PK
    }""")

    tar_ok = page.evaluate("""async () => {
        const { entries } = await exportEntries();
        const blob = await makeTar(entries);
        const buf = new Uint8Array(await blob.arrayBuffer());
        const sig = new TextDecoder().decode(buf.slice(257, 262));
        return sig === 'ustar' && buf.length >= 1536;
    }""")

    # ---- table picker: hover grid ----
    page.locator('#dd-table > .tbtn').click()
    page.locator('#tgrid .cell[data-r="3"][data-c="4"]').hover()
    grid_label = page.locator('#tgrid-label').inner_text()
    grid_cells_on = page.locator('#tgrid .cell.on').count()
    page.locator('#tgrid .cell[data-r="3"][data-c="4"]').click()
    val = page.evaluate("document.querySelector('#src').value")
    grid_insert_ok = ("| Col 1 | Col 2 | Col 3 | Col 4 |" in val
                      and val.count("| Cell |") >= 2
                      and not page.locator('#dd-table').evaluate("el => el.classList.contains('open')"))

    # ---- table picker: exact X/Y ----
    page.locator('#dd-table > .tbtn').click()
    hidden_before = not page.locator('#tcustom').is_visible()
    page.locator('#tcustom-open').click()
    custom_visible = page.locator('#tcustom').is_visible() and hidden_before
    page.locator('#tc-cols').fill('2')
    page.locator('#tc-rows').fill('5')
    page.locator('#tc-insert').click()
    val = page.evaluate("document.querySelector('#src').value")
    custom_table_ok = ("| Col 1 | Col 2 |" in val and val.count("| Cell |") >= 4)

    # ---- title shows in the live preview (what the reader sees) ----
    title_display = page.locator('#page-title').inner_text()
    page.locator('#fm-title').fill('My Test Page')
    page.wait_for_timeout(400)
    title_sync_ok = page.locator('#page-title').inner_text() == 'My Test Page'

    # ---- undo / redo over a toolbar edit ----
    page.locator("#src").click()
    before_undo = page.evaluate("document.querySelector('#src').value")
    page.locator('.tbtn[data-el="spoiler"]').click()
    after_undo = page.evaluate("document.querySelector('#src').value")
    page.keyboard.press("Control+z")
    undone = page.evaluate("document.querySelector('#src').value")
    page.keyboard.press("Control+Shift+z")
    redone = page.evaluate("document.querySelector('#src').value")
    undo_ok = after_undo != before_undo and undone == before_undo and redone == after_undo

    # typing also undoes
    page.locator("#src").click()
    page.evaluate("document.querySelector('#src').setSelectionRange(0, 0)")
    type_before = page.evaluate("document.querySelector('#src').value")
    page.keyboard.type("XY")
    page.keyboard.press("Control+z")
    type_undone = page.evaluate("document.querySelector('#src').value")
    typing_undo_ok = type_undone == type_before
    page.keyboard.press("Control+Shift+z")
    page.keyboard.press("Control+z")  # back to type_before for later checks

    # ---- aside renders its inner Markdown ----
    page.evaluate("""() => {
        const s = document.querySelector('#src');
        s.value = '<aside>\\n\\n**Quill** and a `parchment`\\n\\n</aside>\\n\\nAfter text';
        render();
    }""")
    aside_strong = page.locator('#preview aside strong').count() > 0
    aside_code = page.locator('#preview aside code').count() > 0
    aside_not_swallowed = not page.evaluate("document.querySelector('#preview aside').textContent.includes('After text')")
    aside_after = page.locator('#preview p').filter(has_text='After text').count() > 0

    # details inner Markdown
    page.evaluate("""() => {
        const s = document.querySelector('#src');
        s.value = '<details>\\n<summary>Title here</summary>\\n\\n**Bold** inside\\n\\n</details>';
        render();
    }""")
    details_ok = (page.locator('#preview details summary').count() > 0
                  and page.locator('#preview details strong').count() > 0
                  and 'Title here' in page.locator('#preview details').inner_text())

    # demo document still renders everything (restore seed)
    page.reload()
    page.wait_for_timeout(600)
    page.click("#btn-demo")
    page.wait_for_timeout(700)
    aside_demo_img = page.locator('#preview aside').count() > 0
    # the theme's aside floats to the end of the line and the text wraps around it
    wrap = page.evaluate("""() => {
        const a = document.querySelector('#preview aside');
        const ar = a.getBoundingClientRect();
        const first = a.nextElementSibling;
        const r = document.createRange(); r.selectNodeContents(first);
        const rects = [...r.getClientRects()].filter(x => x.width > 2);
        const shortLine = rects.some(x => x.right < ar.left + 4);
        let overlaps = 0, el = a.nextElementSibling;
        while (el){
            const rr = document.createRange(); rr.selectNodeContents(el);
            for (const x of rr.getClientRects()){
                if (x.width < 2 || x.height < 2) continue;
                if (x.left < ar.right - 2 && x.right > ar.left + 2 &&
                    x.top < ar.bottom - 2 && x.bottom > ar.top + 2) overlaps++;
            }
            el = el.nextElementSibling;
        }
        return { floating: getComputedStyle(a).float !== 'none', shortLine, overlaps };
    }""")
    aside_float_ok = wrap["floating"] and wrap["shortLine"] and wrap["overlaps"] == 0
    em_ok = (page.locator('#preview em').count() > 0
             and "$2" not in page.locator('#preview').inner_text())

    # ---- page header: banner photo above the title, meta row, tags ----
    page.reload()
    page.wait_for_timeout(600)
    page.click("#btn-demo")
    page.wait_for_timeout(800)
    hdr = page.evaluate("""() => {
        const h = document.querySelector('#page-head');
        const t = document.querySelector('#page-title');
        const img = document.querySelector('#banner img.sharp');
        const cs = t ? getComputedStyle(t) : null;
        return {
            head: !!h, withBanner: !!(h && h.classList.contains('with-banner')),
            title: t ? t.textContent : '', imgOk: img ? img.naturalWidth : 0,
            items: [...document.querySelectorAll('.article-details .item')].map(e => e.textContent.trim()),
            tags: [...document.querySelectorAll('.tags a')].map(a => a.textContent),
            margin: cs ? cs.marginLeft : '', color: cs ? cs.color : '',
            credit: (document.querySelector('#banner-credit') || {}).textContent || '',
            fm: buildFrontMatter()
        };
    }""")
    header_ok = hdr["head"] and hdr["withBanner"] and hdr["title"] == "Demo" and hdr["imgOk"] > 0
    meta_ok = (len(hdr["items"]) >= 2 and hdr["items"][-1].endswith("minutes")
               and {"Ametrine", "Demo"}.issubset(set(hdr["tags"])))
    head_style_ok = hdr["margin"].startswith("-") and hdr["color"] in ("rgb(124, 92, 214)", "rgb(155, 122, 232)")
    fm_banner_ok = ('banner = "banner.jpg"' in hdr["fm"] and "banner_credit" not in hdr["fm"]
                    and "#fm-banner-credit" not in page.content())
    # the default sample carries its own credit line in the preview
    credit_ok = page.evaluate(
        "() => { const a = document.querySelector('#banner-credit a');"
        " return !!a && a.href.includes('geologyin.com'); }")

    # the credit follows the banner: nothing without a photo, back with the sample
    page.select_option("#fm-banner", "")
    page.wait_for_timeout(400)
    credit_gone = page.locator("#banner-credit").count() == 0
    # without a banner the heading falls back to a plain heading
    nobanner_ok = page.evaluate("() => !document.querySelector('#banner') && !!document.querySelector('#page-title')")
    page.select_option("#fm-banner", "sample:banner.jpg")
    page.wait_for_timeout(400)
    credit_back = page.locator("#banner-credit").count() == 1

    # a .md whose front matter names a colocated banner resolves to it
    page.evaluate("""() => {
        document.querySelector('#fm-raw').value =
            'title = "From file"\\n[extra]\\nbanner = "banner.jpg"';
        document.querySelector('#btn-apply-raw').click();
    }""")
    page.wait_for_timeout(500)
    opened = page.evaluate("""() => ({
        sel: document.querySelector('#fm-banner').value,
        title: (document.querySelector('#page-title') || {}).textContent || '',
        img: (document.querySelector('#banner img.sharp') || {}).alt || '',
        credit: document.querySelector('#banner-credit') ? 1 : 0,
        raw: document.querySelector('#fm-raw').value
    })""")
    open_banner_ok = (opened["sel"] == "sample:banner.jpg" and opened["title"] == "From file"
                      and opened["img"] == "From file" and opened["credit"] == 1
                      and "banner_credit" not in opened["raw"])

    # ---- page color: [extra] accent_color, off by default ----
    accent0 = page.evaluate("""() => ({
        fm: buildFrontMatter(),
        val: document.querySelector('#fm-accent-val').textContent,
        reset: document.querySelector('#fm-accent-reset').disabled,
        tint: document.querySelector('#preview').style.getPropertyValue('--accent'),
        bg: document.querySelector('#preview-wrap').style.backgroundImage
    })""")
    accent_default_ok = ("accent_color" not in accent0["fm"] and accent0["val"] == "Not set"
                         and accent0["reset"] and accent0["tint"] == "" and accent0["bg"] == "")
    page.eval_on_selector("#fm-accent",
                          "e => { e.value = '#3fae6a'; e.dispatchEvent(new Event('input', {bubbles:true})); }")
    page.wait_for_timeout(600)
    accent1 = page.evaluate("""() => ({
        fm: buildFrontMatter(),
        val: document.querySelector('#fm-accent-val').textContent,
        tint: document.querySelector('#preview').style.getPropertyValue('--accent'),
        swatch: document.querySelector('#fm-accent').value,
        bg: document.querySelector('#preview-wrap').style.backgroundImage,
        att: getComputedStyle(document.querySelector('#preview-wrap')).backgroundAttachment
    })""")
    accent_set_ok = ('accent_color = "hsl(' in accent1["fm"] and accent1["val"].startswith("hsl(")
                     and accent1["tint"] == accent1["val"] and accent1["swatch"] == "#3fae6a")
    # like body.has-banner, the blurred backdrop needs a color and a banner
    backdrop_on = "url(" in accent1["bg"] and accent1["att"] == "fixed"
    page.select_option("#fm-banner", "")
    page.wait_for_timeout(400)
    bg_nobanner = page.eval_on_selector("#preview-wrap", "e => e.style.backgroundImage")
    page.select_option("#fm-banner", "sample:banner.jpg")
    page.wait_for_timeout(400)
    page.click("#fm-accent-reset")
    page.wait_for_timeout(300)
    bg_reset = page.eval_on_selector("#preview-wrap", "e => e.style.backgroundImage")
    backdrop_ok = backdrop_on and bg_nobanner == "" and bg_reset == ""
    accent_reset_ok = ("accent_color" not in page.evaluate("buildFrontMatter()")
                       and page.eval_on_selector("#fm-accent-val", "e => e.textContent") == "Not set"
                       and bg_reset == "")

    # ---- the demo's sample photo is not offered in a new project ----
    page.on("dialog", lambda d: d.accept())
    page.click("#btn-new")
    page.wait_for_timeout(500)
    new_opts = page.eval_on_selector_all("#fm-banner option", "els => els.map(o => o.value)")
    sample_hidden = new_opts == [""] and page.eval_on_selector("#fm-banner", "e => e.value") == ""

    # ---- small button wraps the selection ----
    page.evaluate("""() => {
        const s = document.querySelector('#src');
        s.value = '## Markdown';
        s.focus();
        s.setSelectionRange(3, 11);
    }""")
    page.locator('.tbtn[data-open]').click()
    small_ok = page.evaluate("document.querySelector('#src').value") == "## <small>Markdown</small>"

    # ---- hovering a toolbar button previews the feature ----
    page.locator('.tbtn[data-line="# "]').hover()
    page.wait_for_timeout(400)
    hover_on = page.evaluate("""() => {
        const tp = document.querySelector('#tp');
        return getComputedStyle(tp).visibility === 'visible'
            && !!tp.querySelector('h1')
            && tp.querySelector('.tp-cap').textContent === 'Heading 1';
    }""")
    page.mouse.move(4, 320)
    page.wait_for_timeout(300)
    hover_off = page.eval_on_selector("#tp", "e => getComputedStyle(e).visibility") == "hidden"

    # ---- unsaved changes warn on unload, saving clears them ----
    def would_leave():
        return page.evaluate("""() => {
            const e = new Event('beforeunload', {cancelable: true});
            window.dispatchEvent(e);
            return e.defaultPrevented;
        }""")
    dirty_warn = would_leave() and page.eval_on_selector("#st-dirty", "e => !e.classList.contains('hidden')")
    with page.expect_download() as dl:
        page.click("#btn-save")
    dl.value.save_as("/tmp/opencode/dl/saved-test.md")
    clean_after_save = would_leave() is False

    # ---- the Demo button reloads the sample document ----
    page.click("#btn-demo")
    page.wait_for_timeout(700)
    demo_btn_ok = (page.eval_on_selector("#fm-title", "e => e.value") == "Demo"
                   and page.evaluate("document.querySelector('#src').value").startswith("## Markdown")
                   and page.eval_on_selector("#fm-banner", "e => e.value") == "sample:banner.jpg"
                   and would_leave() is False)

    page.reload()
    page.wait_for_timeout(600)
    page.click("#btn-demo")
    page.wait_for_timeout(700)
    page.screenshot(path="/tmp/editor-preview.png", full_page=False)
    browser.close()

print("CONSOLE ERRORS:", errors if errors else "none")
for k, v in {**checks, "bold wrap": bold_ok, "h2 prefix": h2_ok, "gh alert insert": cmp_ok,
             "custom alert insert": custom_alert_ok, "el insert": el_ok, "now insert": now_ok,
             "date prefilled": date_ok, "upd toggle": upd_visible, "fm basic": fm_ok, "fm updated": upd_ok,
             "entries": entries_ok, "zip magic": zip_ok, "tar magic": tar_ok,
             "grid hover label": grid_label == "4 × 3" and grid_cells_on == 12,
             "grid insert": grid_insert_ok, "custom table dialog": custom_visible,
             "custom table insert": custom_table_ok, "title initial": title_display == "Demo",
             "title sync": title_sync_ok, "undo redo": undo_ok, "typing undo": typing_undo_ok,
             "aside markdown": aside_strong and aside_code, "aside not swallowed": aside_not_swallowed and aside_after,
             "details markdown": details_ok, "demo aside": aside_demo_img, "italic emphasis": em_ok,
             "aside floats + wraps": aside_float_ok,
             "page header": header_ok, "header meta": meta_ok, "header style": head_style_ok,
             "fm banner": fm_banner_ok, "banner credit": credit_ok,
             "credit rules": credit_gone and credit_back, "no banner": nobanner_ok,
             "open md banner": open_banner_ok,
             "accent default": accent_default_ok, "accent set": accent_set_ok,
             "accent reset": accent_reset_ok, "page backdrop": backdrop_ok,
             "sample demo only": sample_hidden,
             "small button": small_ok, "hover preview": hover_on and hover_off,
             "unsaved warning": dirty_warn and clean_after_save,
             "demo button": demo_btn_ok, "starts empty": starts_empty}.items():
    print(f"{'OK ' if v else 'FAIL'} {k}")
