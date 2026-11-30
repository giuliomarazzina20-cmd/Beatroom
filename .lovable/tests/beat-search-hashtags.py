import asyncio, re
from pathlib import Path
from playwright.async_api import async_playwright, expect
from lovable_playwright_defaults import signed_in_context
S = Path(__file__).parent / "screenshots"; S.mkdir(parents=True, exist_ok=True)
expect.set_options(timeout=20_000)
URL = "http://localhost:8080/"
async def settle(page):
    await page.wait_for_function("document.getAnimations().every(a => a.playState !== 'running' || a.effect.getTiming().iterations === Infinity)")
async def open_lib(page):
    await page.goto(URL, wait_until="domcontentloaded")
    await page.get_by_role("button", name="Beat Library").filter(visible=True).first.click()
    await expect(page.get_by_role("heading", name="Beat Library", exact=True)).to_be_visible()
def row(scope, title):
    return scope.get_by_role("listitem").filter(has=scope.page.get_by_text(title, exact=True))
async def back(page):
    await page.get_by_role("button", name="Back").filter(visible=True).first.click()
async def set_tag(page, title, typed, add):
    """Open the beat from search, add or remove #ShivaTypeBeat in Edit beat, save, go back."""
    box = page.get_by_role("textbox", name="Search beats or producers")
    await box.fill(title)
    res = page.get_by_role("region", name="Search results")
    await row(res, title).get_by_role("button").first.click()
    await page.get_by_role("button", name="Edit beat").click()
    field = page.get_by_role("textbox", name="Hashtags (optional)")
    chip = page.get_by_role("list", name="Added hashtags").get_by_text("#ShivaTypeBeat", exact=True)
    if add:
        await field.fill(typed); await field.press("Enter")
        await expect(chip).to_be_visible()
        await field.fill("#SHIVATYPEBEAT"); await field.press("Enter")   # duplicate is ignored
        await expect(page.get_by_role("list", name="Added hashtags").get_by_role("listitem")).to_have_count(1)
        await settle(page); await page.screenshot(path=str(S / f"edit_{title}.png"))
    else:
        await page.get_by_role("button", name="Remove #ShivaTypeBeat").click()
        await expect(chip).to_have_count(0)
    await page.get_by_role("button", name="Save changes").click()
    await expect(page.get_by_role("button", name="Save changes")).to_have_count(0)
    await back(page)
    await expect(box).to_be_visible()
async def run(browser, w, h, tagging):
    context = await signed_in_context(browser, viewport={"width": w, "height": h})
    page = await context.new_page()
    page.on("pageerror", lambda e: print("PAGEERROR:", e))
    page.on("console", lambda m: m.type == "error" and print("CONSOLE ERROR:", m.text))
    try:
        await open_lib(page)
        await page.evaluate("Object.keys(localStorage).filter(k => k.startsWith('br_recent_beats:')).forEach(k => localStorage.removeItem(k))")
        await open_lib(page)
        box = page.get_by_role("textbox", name="Search beats or producers")
        await box.click()
        await expect(page.get_by_role("heading", name="Recent searches")).to_have_count(0)
        res = page.get_by_role("region", name="Search results")
        recent = page.get_by_role("region", name="Recent searches")
        # typo + capitalization; typing/submitting alone saves nothing
        await box.fill("Pieno di snekaers"); await box.press("Enter")
        await expect(res.get_by_role("listitem").first).to_contain_text("PIENO DI SNEAKERS")
        await box.fill("zznotabeatzz")
        await expect(page.get_by_text("No beats found")).to_be_visible()
        await box.fill("")
        await expect(page.get_by_role("heading", name="Recent searches")).to_have_count(0)
        print(w, "typo ok, no history from typing")
        if tagging:
            await set_tag(page, "CODEINA", "Shiva type beat", True)
            await set_tag(page, "GOTHAM", "shiva-type-beat", True)
            await page.evaluate("Object.keys(localStorage).filter(k => k.startsWith('br_recent_beats:')).forEach(k => localStorage.removeItem(k))")
            await open_lib(page); await box.click()
            print(w, "two beats tagged from Edit beat")
        await box.fill("Shiva type beat")
        for t in ["CODEINA", "GOTHAM"]:
            await expect(row(res, t).get_by_text("#ShivaTypeBeat", exact=True)).to_be_visible()
        pb = await row(res, "CODEINA").get_by_role("button", name="Play").bounding_box()
        assert pb["x"] + pb["width"] <= w - 16, pb
        await settle(page); await page.screenshot(path=str(S / f"{w}_results.png"))
        print(w, "hashtag results:", await res.get_by_role("listitem").locator("span.text-\[15px\]").all_inner_texts())
        # select -> opens that beat; back, clear -> on top of recents with cover/title/producer
        await row(res, "GOTHAM").get_by_role("button").first.click()
        await expect(page.get_by_role("button", name="Open player").first).to_be_visible()
        await expect(page.get_by_text("GOTHAM", exact=True).filter(visible=True).first).to_be_visible()
        await back(page)
        await box.click()
        await box.fill("")
        await expect(recent.get_by_role("listitem")).to_have_count(1)
        await expect(recent.get_by_role("listitem").first).to_contain_text("GOTHAM")
        await expect(recent.get_by_role("listitem").first).to_contain_text("Prod. stesweet")
        await expect(recent.get_by_role("listitem").first.locator("img")).to_be_visible()
        # play from results adds too, without opening the beat
        await box.fill("codeina")
        await row(res, "CODEINA").get_by_role("button", name="Play").click()
        await expect(row(res, "CODEINA").get_by_role("button", name="Pause")).to_be_visible()
        await row(res, "CODEINA").get_by_role("button", name="Pause").click()
        await box.fill("")
        await expect(recent.get_by_role("listitem").locator("span.text-\[15px\]")).to_have_text(["CODEINA", "GOTHAM"])
        await settle(page); await page.screenshot(path=str(S / f"{w}_recent.png"))
        # tapping a recent opens the same beat and moves it up, no duplicate; survives restart
        await row(recent, "GOTHAM").get_by_role("button").first.click()
        await expect(page.get_by_role("button", name="Open player").first).to_be_visible()
        await expect(page.get_by_text("GOTHAM", exact=True).filter(visible=True).first).to_be_visible()
        await open_lib(page); await box.click()
        await expect(recent.get_by_role("listitem").locator("span.text-\[15px\]")).to_have_text(["GOTHAM", "CODEINA"])
        print(w, "recents ok: select, play, reopen, reorder, restart")
        # 25 cap after restart: preload 25 other ids, then select one more
        n = await page.evaluate("""() => { const k = Object.keys(localStorage).find(k => k.startsWith('br_recent_beats:')); const l = JSON.parse(localStorage.getItem(k)); for (let i = 0; i < 30; i++) l.push('db:fake-' + i); localStorage.setItem(k, JSON.stringify(l)); return l.length; }""")
        await open_lib(page); await box.click()
        await box.fill("opinel")
        await row(res, "OPINEL").get_by_role("button", name="Play").click()
        await row(res, "OPINEL").get_by_role("button", name="Pause").click()
        stored = await page.evaluate("JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith('br_recent_beats:'))))")
        assert len(stored) == 25 and len(set(stored)) == 25 and stored[0].startswith("db:") and not stored[0].startswith("db:fake"), stored
        await page.get_by_role("button", name="Cancel").click()
        await expect(page.get_by_role("heading", name="Browse by genre")).to_be_visible()
        print(w, "cap 25 ok (from", n, "), cancel ok")
        if tagging is False:
            await box.click()
            await set_tag(page, "CODEINA", "", False)
            await set_tag(page, "GOTHAM", "", False)
            await box.fill("Shiva type beat")
            await expect(res.get_by_text("#ShivaTypeBeat")).to_have_count(0)
            await expect(row(res, "CODEINA")).to_have_count(0)
            print(w, "tags removed again")
        await page.evaluate("Object.keys(localStorage).filter(k => k.startsWith('br_recent_beats:')).forEach(k => localStorage.removeItem(k))")
    except Exception:
        print("FAILED at", page.url)
        print((await page.locator("body").aria_snapshot())[:3500])
        await page.screenshot(path=str(S / "failure.png"))
        raise
    await context.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(headless=True)
        await run(b, 402, 725, True); await run(b, 1280, 1800, False)
        await b.close()
asyncio.run(main())
