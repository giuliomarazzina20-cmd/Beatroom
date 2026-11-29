import asyncio
from pathlib import Path
from playwright.async_api import async_playwright, expect
from lovable_playwright_defaults import signed_in_context
S = Path(__file__).parent / "screenshots"; S.mkdir(parents=True, exist_ok=True)
expect.set_options(timeout=20_000)
async def run(browser, w, h):
    context = await signed_in_context(browser, viewport={"width": w, "height": h})
    page = await context.new_page()
    page.on("pageerror", lambda e: print("PAGEERROR:", e))
    try:
        await page.goto("http://localhost:8080/", wait_until="domcontentloaded")
        await expect(page.get_by_role("button", name="Live", exact=True)).to_be_visible()
        room = page.get_by_role("button", name="Beat Room").filter(visible=True).first
        await room.click()
        await expect(page.get_by_text("Choose how to start your Beat Room")).to_be_visible()
        cont = page.get_by_role("button", name="Continue")
        await expect(cont).to_be_disabled()
        for n in ["Buddy", "Random", "Solo"]:
            await expect(page.get_by_role("radio", name=n)).to_be_visible()
        await page.get_by_role("radio", name="Solo").click()
        await expect(page.get_by_text("Solo selected")).to_be_visible()
        await page.wait_for_function("document.getAnimations().every(a => a.playState !== 'running' || a.effect.getTiming().iterations === Infinity)")
        await page.screenshot(path=str(S / f"{w}_chooser.png"))
        await cont.click()
        await expect(page.get_by_role("heading", name="Record", exact=True)).to_be_visible()
        await expect(page.get_by_text("Choose how to start your Beat Room")).to_have_count(0)
        await page.screenshot(path=str(S / f"{w}_record.png"))
        print(w, "solo -> record ok")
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
