"""Mobile tap/focus regression. All operator service requests are mocked."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
ROOT = Path(__file__).resolve().parents[1]
CSS = (ROOT / "arcade-news.css").read_text()
JS = (ROOT / "arcade-news-operator.js").read_text().replace(
    "export function mountArcadeNewsOperator", "function mountArcadeNewsOperator", 1
)
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome', headless=True)
    context = browser.new_context(**pw.devices["iPhone 13"])
    page = context.new_page()
    # Layer the manager over the same fixed public News overlay used in production.
    page.set_content('<html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>'+CSS+'</style></head><body><div id="room"></div><div class="arcade-news-overlay" role="dialog" aria-modal="true"><div class="arcade-news-panel"><div id="arcade-news-admin-slot"></div></div></div></body></html>')
    expect(page.locator('.arcade-manage-news-button')).to_have_count(0)
    page.add_script_tag(content=JS)
    page.evaluate("""() => {
      window.requests=[];
      window.resolveArchive=null;
      window.cleanup=mountArcadeNewsOperator({
        supabase:{functions:{invoke:async(name,{body})=>{
          requests.push(body);
          if(body.action==='list')return await new Promise(resolve=>window.resolveArchive=resolve);
          throw Error('No write allowed during this test');
        }}}
      });
    }""")
    expect(page.locator("#room button")).to_have_count(0)
    expect(page.locator(".arcade-manage-news-button")).to_have_count(1)
    page.locator("#arcade-news-admin-slot button").tap()
    title=page.locator("#news-manager-title")
    message=page.locator("#news-manager-message")
    publish=page.get_by_role("button",name="PUBLISH NEWS")
    expect(page.get_by_role("status")).to_contain_text("Loading published news")
    # The regression: old setBusy() disabled both inputs until the network returned.
    expect(publish).to_be_disabled()
    expect(title).to_be_enabled()
    expect(message).to_be_enabled()
    title.tap()
    expect(title).to_be_focused()
    page.keyboard.insert_text("Test title")
    expect(title).to_have_value("Test title")
    message.tap()
    expect(message).to_be_focused()
    page.keyboard.insert_text("Draft typed while history is still loading")
    expect(message).to_have_value("Draft typed while history is still loading")
    page.evaluate("""resolveArchive({data:{ok:true,bulletins:[{id:'fixture',title:'Existing news',message:'Fixture'}]}})""")
    expect(publish).to_be_enabled()
    expect(message).to_be_focused()
    expect(title).to_have_value("Test title")
    expect(message).to_have_value("Draft typed while history is still loading")
    # Refresh errors must not remove focus or drafts either.
    page.get_by_role("button",name="REFRESH").tap()
    title.tap()
    expect(title).to_be_focused()
    page.evaluate("""resolveArchive({data:{ok:false,error:'Archive unavailable'}})""")
    expect(page.get_by_role("status")).to_contain_text("Archive unavailable")
    expect(title).to_have_value("Test title")
    expect(message).to_have_value("Draft typed while history is still loading")
    expect(publish).to_be_enabled()
    page.get_by_role("button",name="Close news manager").tap()
    expect(page.locator(".arcade-news-manager-overlay")).to_be_hidden()
    page.evaluate("cleanup()")
    expect(page.locator(".arcade-manage-news-button")).to_have_count(0)
    assert page.evaluate("requests.every(r=>r.action==='list')")
    browser.close()
print("Mobile News Manager tap, focus, typing, slow/failing refresh and cleanup passed.")
