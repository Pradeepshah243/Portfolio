"""Offline browser smoke test. API calls are mocked; no live Supabase changes."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json
base='http://127.0.0.1:4173'
photo=(Path(__file__).parent.parent/'public/images/profile/portrait.webp').read_bytes()
def api(route):
    url=route.request.url
    if 'media.example.test' in url: return route.fulfill(status=200,content_type='image/webp',body=photo)
    if '/portfolio/content' in url: return route.fulfill(json={'success':True,'content':None})
    if '/travel/highlights' in url: return route.fulfill(json={'success':True,'highlights':[{'id':'empty','title':'Empty album','photos':[]},{'id':'example','title':'Example album','date':'2026','photos':[{'src':'https://media.example.test/a.webp','type':'image','caption':'First photo'},{'src':'https://media.example.test/b.webp','type':'image','caption':'Second photo'}]}]})
    if '/auth/v1/token' in url:return route.fulfill(json={'access_token':'mock-session','refresh_token':'mock-refresh','expires_in':3600})
    if '/portfolio/admin' in url:return route.fulfill(json={'success':True,'draft':None})
    if '/portfolio/draft' in url or '/portfolio/publish' in url:return route.fulfill(json={'success':True})
    if '/travel/admin' in url:return route.fulfill(json={'success':True,'highlights':[]})
    return route.fulfill(status=404,json={'success':False})
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1440,'height':900},device_scale_factor=1)
    page.route('https://**/*',api)
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(base,wait_until='networkidle')
    assert page.title().startswith('Pradeep Kumar Raut')
    assert page.locator('.project-card:visible').count()==6
    page.screenshot(path='/tmp/pr-v2-desktop.png')
    page.get_by_role('button',name='All projects').click()
    assert page.locator('.project-card:visible').count()==14
    page.get_by_role('button',name='Engineering',exact=True).click()
    assert page.locator('.project-card:visible').count()==4
    page.get_by_role('button',name='Read case study').first.click()
    assert page.locator('dialog').is_visible()
    page.keyboard.press('Escape')
    assert not page.locator('dialog').is_visible()
    page.get_by_role('button',name='Read note').first.click()
    assert page.locator('dialog').is_visible()
    page.get_by_role('button',name='Close dialog').click()
    page.get_by_role('button',name='Empty album',exact=False).click()
    assert page.get_by_text('No photos in this album yet.').is_visible()
    page.keyboard.press('Escape')
    page.get_by_role('button',name='Example album',exact=False).click()
    assert page.locator('.gallery-navigation').inner_text().find('1 / 2')>=0
    page.get_by_role('button',name='Next media').click()
    assert page.locator('.gallery-navigation').inner_text().find('2 / 2')>=0
    page.keyboard.press('Escape')
    page.get_by_role('button',name='Show original color photograph').click()
    assert page.locator('.photo-toggle').get_attribute('aria-pressed')=='true'
    page.get_by_role('button',name='Show black and white photograph').click()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.get_by_role('button',name='Featured',exact=True).click()
    page.locator('#projects').scroll_into_view_if_needed();page.screenshot(path='/tmp/pr-v2-projects.png')
    for width in [320,390,768,1024]:
        mobile=browser.new_page(viewport={'width':width,'height':844},device_scale_factor=1)
        mobile.route('https://**/*',api)
        mobile.on('pageerror',lambda e:errors.append(str(e)))
        mobile.goto(base,wait_until='networkidle')
        assert mobile.evaluate('document.documentElement.scrollWidth <= innerWidth'),f'Horizontal overflow at {width}'
        if width==390:
            mobile.screenshot(path='/tmp/pr-v2-mobile.png')
            mobile.get_by_role('button',name='Open navigation').click()
            assert mobile.get_by_role('navigation',name='Main navigation').is_visible()
            mobile.get_by_role('navigation',name='Main navigation').get_by_text('Work',exact=True).click()
            assert not mobile.get_by_role('navigation',name='Main navigation').is_visible()
        mobile.close()
    admin=browser.new_page(viewport={'width':1440,'height':900})
    admin.route('https://**/*',api)
    admin.on('pageerror',lambda e:errors.append(str(e)))
    admin.goto(base+'/admin.html',wait_until='networkidle')
    admin.get_by_label('Email address').fill('test@example.invalid')
    admin.get_by_label('Password').fill('TEST-MOCK-ONLY')
    admin.get_by_role('button',name='Sign in').click()
    admin.get_by_role('heading',name='Publishing desk.').wait_for()
    admin.get_by_role('button',name='Profile & contact',exact=True).click()
    admin.locator('#profile-0-headline').fill('Draft test')
    admin.get_by_role('button',name='Save draft').click()
    admin.get_by_text('Draft saved.',exact=False).wait_for()
    admin.get_by_role('button',name='Projects',exact=True).click()
    assert admin.locator('details.record').count()==14
    admin.get_by_role('button',name='Add item').click()
    assert admin.locator('details.record').count()==15
    admin.locator('details.record').last.locator('[data-key=title]').fill('New demo')
    admin.screenshot(path='/tmp/pr-v2-admin.png')
    admin.get_by_role('button',name='Save draft').click()
    admin.get_by_text('Draft saved.',exact=False).wait_for()
    assert not errors,errors
    print('PASS: desktop and mobile layouts (320/390/768/1024/1440), project filters, modal notes, gallery, empty state, portrait reveal, menu, mocked owner sign-in and CMS draft editing; zero JS exceptions.')
    browser.close()
