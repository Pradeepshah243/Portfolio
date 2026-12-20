"""Browser regression test for the publishing desk. Every external request is mocked."""
import asyncio, os
from playwright.async_api import async_playwright, expect

BASE = os.environ.get("PORTFOLIO_TEST_URL", "http://127.0.0.1:4173")

async def main():
    async with async_playwright() as p:
        launch = {"headless": True, "args": ["--no-sandbox"]}
        if os.environ.get("CHROMIUM_PATH"):
            launch["executable_path"] = os.environ["CHROMIUM_PATH"]
        browser = await p.chromium.launch(**launch)
        page = await browser.new_page(viewport={"width": 1440, "height": 900})
        errors, requests = [], []
        saved, published, fail = None, None, False
        refreshes = []
        expired_once = False
        page.on("pageerror", lambda e: errors.append(str(e)))

        async def api(route):
            nonlocal saved, published, fail, expired_once
            url, method = route.request.url, route.request.method
            headers = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,PUT,POST,OPTIONS"}
            if method == "OPTIONS":
                return await route.fulfill(status=204, headers=headers)
            if "/auth/v1/token?" in url:
                if "grant_type=refresh_token" in url:
                    assert route.request.post_data_json == {"refresh_token": "mock-refresh"}
                    refreshes.append(1)
                    return await route.fulfill(json={"access_token": "mock-renewed", "refresh_token": "mock-rotated", "expires_in": 3600}, headers=headers)
                return await route.fulfill(json={"access_token": "mock-session", "refresh_token": "mock-refresh", "expires_in": 3600}, headers=headers)
            if "/portfolio/admin" in url:
                return await route.fulfill(json={"success": True, "draft": saved, "published": published}, headers=headers)
            if "/portfolio/draft" in url:
                if not expired_once:
                    expired_once = True
                    return await route.fulfill(status=401, json={"success": False, "message": "Authentication required."}, headers=headers)
                if not requests:
                    assert route.request.headers["authorization"] == "Bearer mock-renewed"
                requests.append("draft")
                await asyncio.sleep(0.7)
                if fail:
                    return await route.fulfill(status=500, json={"success": False, "message": "Mock network error"}, headers=headers)
                saved = route.request.post_data_json["content"]
                return await route.fulfill(json={"success": True}, headers=headers)
            if "/portfolio/publish" in url:
                requests.append("publish")
                published = saved
                return await route.fulfill(json={"success": True}, headers=headers)
            return await route.fulfill(status=404, headers=headers)

        await page.route("https://**/*", api)
        async def login():
            await page.goto(BASE + "/admin.html")
            await page.get_by_label("Email address").fill("test@example.invalid")
            await page.get_by_label("Password").fill("MOCK-ONLY")
            await page.get_by_role("button", name="Sign in").click()
            await expect(page.get_by_role("heading", name="Publishing desk.")).to_be_visible()
        await login()
        save = page.get_by_role("button", name="Save draft")
        publication = page.locator(".admin-toolbar [data-action=publish]")
        status = page.locator("#admin-status")
        await save.click()
        await expect(save).to_have_text("Saving…")
        await expect(save).to_be_disabled()
        await expect(publication).to_be_disabled()
        await expect(status).to_have_text("Saving your private draft…")
        await expect(save).to_have_text("Draft saved ✓")
        await expect(status).to_have_text("Draft saved. Public content has not changed.")
        assert saved and published is None and requests == ["draft"] and len(refreshes) == 1
        await page.get_by_role("button", name="Profile & contact", exact=True).click()
        await page.locator("#profile-0-headline").fill("Mock updated headline")
        await expect(save).to_have_text("Save draft")
        await expect(status).to_contain_text("Unsaved changes")
        fail = True
        await save.click()
        await expect(status).to_contain_text("Save failed: Mock network error")
        await expect(save).to_be_enabled()
        fail = False
        await save.click()
        await expect(save).to_have_text("Draft saved ✓")
        assert saved["profile"]["headline"] == "Mock updated headline" and published is None
        await login()
        await expect(save).to_have_text("Draft saved ✓")
        await expect(status).to_contain_text("saved draft has been restored")
        page.once("dialog", lambda dialog: dialog.dismiss())
        await publication.click()
        assert "publish" not in requests
        page.once("dialog", lambda dialog: dialog.accept())
        await publication.click()
        await expect(publication).to_have_text("Published ✓")
        await expect(status).to_contain_text("Published successfully")
        assert published == saved and requests.count("publish") == 1
        await page.set_viewport_size({"width": 390, "height": 844})
        assert await page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not errors, errors
        print("PASS: visible saving/saved/error states, retry, private draft persistence on re-login, cancelled/confirmed mock publish, mobile width, no JS errors.")
        await browser.close()

if __name__ == "__main__":
    asyncio.run(main())
