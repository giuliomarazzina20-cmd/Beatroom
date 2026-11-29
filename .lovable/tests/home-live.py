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
        live = page.get_by_role("button", name="Live", exact=True)
        await expect(live).to_be_visible()
        await expect(page.get_by_role("heading", name="Beatroom", exact=True)).to_be_visible()
        await expect(page.get_by_role("heading", name="Saved beats")).to_be_visible()
        await expect(page.get_by_role("heading", name="For you")).to_be_visible()
        await expect(page.get_by_role("heading", name="Freestyles", exact=True)).to_be_visible()
        await expect(page.get_by_role("heading", name="Genres")).to_have_count(0)
        await expect(page.get_by_text("Watch lives")).to_have_count(0)
        await page.screenshot(path=str(S / f"{w}_home.png"))
        print(w, "home ok")
        await live.click()
        await expect(page.get_by_text("Public freestyles happening now")).to_be_visible()
        start = page.get_by_role("button", name="Start a live")
        await expect(start).to_be_visible()
        await page.wait_for_function("document.getAnimations().every(a => a.playState !== 'running' || a.effect.getTiming().iterations === Infinity)")
        await expect(page.get_by_text("No one is live right now").or_(page.get_by_text("LIVE", exact=True).first).first).to_be_visible()
        await expect(page.get_by_text("Demo Room")).to_have_count(0)
        await expect(page.get_by_text("Demo room")).to_have_count(0)
        await page.screenshot(path=str(S / f"{w}_lives.png"))
        await start.click()
        await expect(page.get_by_text("Choose how to start your Beat Room")).to_be_visible()
        await expect(page.get_by_role("button", name="Continue")).to_be_disabled()
        print(w, "live -> chooser ok")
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
