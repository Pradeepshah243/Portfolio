"""Offline Chromium test of both popup and relogin fallback. No real Google or Supabase calls."""
from playwright.sync_api import sync_playwright, expect
import json, os

BASE="http://127.0.0.1:4173"
STATE="A"*43
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True, executable_path=os.environ.get("CHROMIUM_PATH") or "/usr/bin/chromium", args=["--no-sandbox"])
    context=browser.new_context()
    accounts=[]
    connects=[]
    errors=[]
    auth_attempts=[]
    count=[0]
    def route(req):
        url=req.request.url
        if "accounts.google.com/o/oauth2/v2/auth" in url:
            # Google may isolate the popup from its opener. The same-origin BroadcastChannel must still work.
            return req.fulfill(content_type="text/html", headers={"Cross-Origin-Opener-Policy":"same-origin"}, body=f'<script>setTimeout(()=>location.replace("{BASE}/admin.html?code=mock-code&state={STATE}"),100)</script>')
        if "/auth/v1/token" in url:
            auth_attempts.append(1)
            return req.fulfill(json={"access_token":"mock-owner","refresh_token":"mock-refresh","expires_in":3600})
        if "/portfolio/admin" in url:
            return req.fulfill(json={"success":True,"draft":None})
        if "/drive/accounts" in url:
            return req.fulfill(json={"success":True,"configured":True,"accounts":accounts})
        if "/drive/connect/start" in url:
            count[0]+=1
            return req.fulfill(json={"success":True,"url":"https://accounts.google.com/o/oauth2/v2/auth?state="+STATE})
        if "/drive/connect/complete" in url:
            assert req.request.headers["authorization"]=="Bearer mock-owner"
            assert req.request.post_data_json=={"code":"mock-code","state":STATE}
            connects.append(1)
            accounts.append({"id":"mock-account","email":"mock@example.invalid","name":"Mock account","quota":{"usage":100,"limit":1000000000}})
            return req.fulfill(json={"success":True})
        return req.fulfill(status=404,json={"success":False})
    context.route("https://**/*",route)
    page=context.new_page()
    page.on("pageerror",lambda error:errors.append(str(error)))
    page.goto(BASE+"/admin.html")
    page.get_by_label("Email address").fill("mock@example.invalid")
    page.get_by_label("Password").fill("mock-only")
    page.get_by_role("button",name="Sign in").click()
    page.get_by_role("button",name="Media storage").click()
    expect(page.get_by_role("button",name="Connect Google account")).to_be_enabled()
    page.get_by_role("button",name="Connect Google account").click()
    expect(page.locator("#admin-status")).to_contain_text("Google Drive account connected.",timeout=15000)
    expect(page.get_by_text("mock@example.invalid")).to_be_visible()
    assert len(auth_attempts)==1 and len(connects)==1 and count[0]==1, (auth_attempts,connects,count)
    assert page.url==BASE+"/admin.html"
    assert not errors,errors
    # Verify blocked popup fallback still works and requires re-login rather than storing auth.
    page.evaluate("window.open=()=>null")
    page.get_by_role("button",name="Connect Google account").click()
    expect(page.get_by_role("heading",name="Owner sign in")).to_be_visible(timeout=15000)
    page.get_by_label("Email address").fill("mock@example.invalid")
    page.get_by_label("Password").fill("mock-only")
    page.get_by_role("button",name="Sign in").click()
    expect(page.locator("#admin-status")).to_contain_text("Google Drive account connected.",timeout=15000)
    assert len(auth_attempts)==2 and len(connects)==2
    assert not errors,errors
    print("PASS: popup survives opener isolation, owner remains signed in; blocked-popup same-tab re-login fallback works.")
    browser.close()
