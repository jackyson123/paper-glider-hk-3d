from playwright.sync_api import sync_playwright

URL = "https://paper-glider-hk-3d.vercel.app/"
DESKTOP = "/workspace/downloads/paper-glider-hk-3d-desktop.png"
MOBILE = "/workspace/downloads/paper-glider-hk-3d-mobile.png"
DOCS = "/workspace/repos/paper-glider-hk-3d/docs/"


def shot(page, path):
    page.screenshot(path=path)


with sync_playwright() as p:
    browser = p.chromium.launch(
        headless=True,
        args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    )

    # Desktop: in flight, the moment the run has some rings behind it.
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
    page = ctx.new_page()
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(URL, wait_until="load", timeout=90000)
    page.wait_for_selector('[data-testid="start"]', timeout=60000)
    page.wait_for_timeout(2500)
    shot(page, DESKTOP.replace("-desktop", "-title"))
    page.click('[data-testid="start"]')
    page.wait_for_timeout(1200)
    box = page.get_by_test_id("stage").bounding_box()
    page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] * 0.62)
    page.mouse.down()
    page.wait_for_timeout(900)
    page.mouse.up()
    page.wait_for_timeout(1500)
    for _ in range(3):
        page.evaluate("() => window.__paperGlider.setKey('ArrowUp', true)")
        page.evaluate("() => window.__paperGlider.advance(1.1)")
        page.evaluate("() => window.__paperGlider.setKey('ArrowUp', false)")
        page.evaluate("() => window.__paperGlider.advance(0.8)")
    page.evaluate("() => window.__paperGlider.advance(3)")
    page.wait_for_timeout(1200)
    shot(page, DESKTOP)
    shot(page, DOCS + "desktop.png")
    state = page.evaluate("() => window.__paperGlider.snapshot()")
    print("desktop snapshot", state)
    print("desktop errors", errors[:5])
    ctx.close()

    # Mobile portrait.
    ctx = browser.new_context(
        viewport={"width": 390, "height": 844},
        device_scale_factor=2,
        is_mobile=True,
        has_touch=True,
        user_agent="Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36",
    )
    page = ctx.new_page()
    errors2 = []
    page.on("console", lambda m: errors2.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors2.append(str(e)))
    page.goto(URL, wait_until="load", timeout=90000)
    page.wait_for_selector('[data-testid="start"]', timeout=60000)
    page.wait_for_timeout(2000)
    page.tap('[data-testid="start"]')
    page.wait_for_timeout(1200)
    page.mouse.move(195, 520)
    page.mouse.down()
    page.wait_for_timeout(800)
    page.mouse.up()
    page.wait_for_timeout(1200)
    page.evaluate("() => window.__paperGlider.setKey('ArrowUp', true)")
    page.evaluate("() => window.__paperGlider.advance(1.4)")
    page.evaluate("() => window.__paperGlider.setKey('ArrowUp', false)")
    page.evaluate("() => window.__paperGlider.advance(4)")
    page.wait_for_timeout(1000)
    shot(page, MOBILE)
    shot(page, DOCS + "mobile.png")
    print("mobile snapshot", page.evaluate("() => window.__paperGlider.snapshot()"))
    print("mobile errors", errors2[:5])
    ctx.close()
    browser.close()
