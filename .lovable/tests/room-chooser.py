import asyncio
from pathlib import Path
from playwright.async_api import async_playwright, expect
from lovable_playwright_defaults import signed_in_context
S = Path(__file__).parent / "screenshots"; S.mkdir(parents=True, exist_ok=True)
expect.set_options(timeout=20_000)
TITLE = "Choose how to start your Beat Room"
async def run(browser, w, h):
    context = await signed_in_context(browser, viewport={"width": w, "height": h})
    page = await context.new_page()
    page.on("pageerror", lambda e: print("PAGEERROR:", e))
    try:
        await page.goto("http://localhost:8080/", wait_until="domcontentloaded")
        await expect(page.get_by_role("button", name="Live", exact=True)).to_be_visible()
        room = page.get_by_role("button", name="Beat Room").filter(visible=True).first
        async def open_chooser():
            await room.click()
            await expect(page.get_by_text(TITLE)).to_be_visible()
            await expect(page.get_by_role("button", name="Continue")).to_have_count(0)
        await open_chooser()
        await page.wait_for_function("document.getAnimations().every(a => a.playState !== 'running' || a.effect.getTiming().iterations === Infinity)")
        await page.screenshot(path=str(S / f"{w}_chooser.png"))
        await page.get_by_role("button", name="Buddy Freestyle with your friends.").click()
        await expect(page.get_by_text("My Buddies")).to_be_visible()
        print(w, "buddy ok")
        await page.goto("http://localhost:8080/", wait_until="domcontentloaded")
        await expect(page.get_by_role("button", name="Live", exact=True)).to_be_visible()
        await open_chooser()
        await page.get_by_role("button", name="Random Find a freestyler right away.").click()
        await expect(page.get_by_text("Microphone and camera").or_(page.get_by_text("Looking for")).or_(page.get_by_role("heading", name="Random")).first).to_be_visible()
        await page.screenshot(path=str(S / f"{w}_random.png"))
        print(w, "random ok")
        await page.goto("http://localhost:8080/", wait_until="domcontentloaded")
        await expect(page.get_by_role("button", name="Live", exact=True)).to_be_visible()
        await open_chooser()
        await page.get_by_role("button", name="Solo Record a freestyle on your own.").click()
        await expect(page.get_by_role("heading", name="Record", exact=True)).to_be_visible()
        await expect(page.get_by_text(TITLE)).to_have_count(0)
        print(w, "solo ok")
    except Exception:
        print("FAILED at", page.url)
        print((await page.locator("body").aria_snapshot())[:3000])
        await page.screenshot(path=str(S / "failure.png"))
        raise
    await context.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(headless=True)
        await run(b, 402, 725); await run(b, 1280, 1800)
        await b.close()
asyncio.run(main())
