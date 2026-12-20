import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

import zipfile, tarfile, io, os
from playwright.sync_api import sync_playwright

os.makedirs("/tmp/opencode/dl", exist_ok=True)
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page()
    page.goto("file://" + os.path.join(ROOT, "index.html"))
    page.wait_for_timeout(500)
    # the sample document carries the banner photo the export checks for
    page.click("#btn-demo")
    page.wait_for_timeout(700)

    # attach a real file then export
    with open("/tmp/opencode/dl/test-img.png", "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n" + b"\x00" * 64)
    page.set_input_files("#attach-input", "/tmp/opencode/dl/test-img.png")
    page.wait_for_timeout(300)

    with page.expect_download() as dl:
        page.locator("#btn-zip").click()
    zpath = "/tmp/opencode/dl/out.zip"
    dl.value.save_as(zpath)

    with page.expect_download() as dl2:
        page.locator("#btn-tar").click()
    tpath = "/tmp/opencode/dl/out.tar"
    dl2.value.save_as(tpath)

    page.screenshot(path="/tmp/opencode/editor.png")
    browser.close()

print("ZIP contents:")
with zipfile.ZipFile(zpath) as z:
    print(" testzip:", z.testzip())
    for n in z.namelist():
        data = z.read(n)
        print(f"  {n} ({len(data)} bytes)")
    md = z.read("index.md").decode()
    print("  md starts:", md.splitlines()[0], "| title line:", md.splitlines()[1])
    assert "+++" in md and "title = " in md
    # the banner photo travels with the .md, like the theme's colocated banner
    assert 'banner = "banner.jpg"' in md, "front matter is missing the banner"
    assert "banner.jpg" in z.namelist(), "banner photo missing from the zip"
    assert z.read("banner.jpg")[:3] == b"\xff\xd8\xff", "banner is not a JPEG"
    assert "test-img.png" in z.namelist(), "attachment missing from the zip"

print("TAR contents:")
with tarfile.open(tpath) as t:
    names = [m.name for m in t.getmembers()]
    for m in t.getmembers():
        print(f"  {m.name} ({m.size} bytes)")
    assert "banner.jpg" in names, "banner photo missing from the tar"
    jpg = t.extractfile("banner.jpg").read()
    assert jpg[:3] == b"\xff\xd8\xff", "banner is not a JPEG"
    assert "index.md" in names and "test-img.png" in names
print("ALL EXPORTS VALID")
