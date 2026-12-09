from playwright.sync_api import sync_playwright
import subprocess, time, pathlib, json, mimetypes
from urllib.parse import urlparse
root=pathlib.Path(__file__).resolve().parents[1]
server=subprocess.Popen(['node','scripts/preview.mjs'],cwd=root,stdout=subprocess.DEVNULL)
try:
 time.sleep(.6)
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
  def route(r):
   rel=urlparse(r.request.url).path
   rel='/preview/index.html' if rel=='/' else '/public'+rel if rel.startswith('/brand/') else rel
   f=root / rel.lstrip('/')
   if f.is_file(): r.fulfill(status=200,body=f.read_bytes(),content_type={' .mjs':'text/javascript','.mjs':'text/javascript','.js':'text/javascript'}.get(f.suffix,mimetypes.guess_type(f)[0] or 'application/octet-stream'))
   else: r.fulfill(status=404,body='Not found')
  page=browser.new_page(viewport={'width':1440,'height':1000},device_scale_factor=1)
  page.route('https://axis.test/**',route)
  errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
  page.set_default_timeout(4000)
  page.set_content((root/'preview/standalone.html').read_text());page.get_by_role('heading',name='Your board').wait_for();page.wait_for_timeout(350)
  page.screenshot(path=str(root/'media/01-board-dark.png'),full_page=True)
  page.get_by_role('button',name='Projects',exact=True).click();page.get_by_role('heading',name='Projects',exact=True).wait_for();page.wait_for_timeout(300);page.screenshot(path=str(root/'media/02-projects.png'),full_page=True)
  page.locator('.project-card').filter(has_text='Trace').click();page.get_by_role('heading',name='Trace',exact=True).wait_for();page.wait_for_timeout(300);page.screenshot(path=str(root/'media/03-project-workspace.png'),full_page=True)
  page.locator('.row-title').filter(has_text='Review API error handling').click();page.get_by_role('dialog',name='Task details').wait_for();page.wait_for_timeout(350);page.screenshot(path=str(root/'media/04-task-drawer.png'),full_page=True)
  page.get_by_label('Importance',exact=True).select_option('false');page.get_by_label('Urgency',exact=True).select_option('true');page.get_by_role('button',name='Close task details',exact=True).last.click()
  page.locator('.nav-item').filter(has_text='Board').click();page.get_by_role('button',name='New task',exact=True).click();page.get_by_label('Task title').fill('Browser smoke task');page.get_by_role('button',name='Create task').click();page.locator('.nav-item').filter(has_text='Inbox').click();page.get_by_role('button',name='Browser smoke task',exact=True).wait_for();page.locator('.task-row').filter(has_text='Browser smoke task').get_by_role('button',name='Move to board').click();page.locator('.nav-item').filter(has_text='Board').click();page.get_by_role('button',name='Browser smoke task',exact=True).wait_for();page.evaluate('ReactDOM.unmountComponentAtNode(document.getElementById("root"));mountAxis()');page.get_by_role('button',name='Browser smoke task',exact=True).wait_for()
  page.get_by_role('button',name='Toggle theme').click();page.wait_for_timeout(250);page.screenshot(path=str(root/'media/05-board-light.png'),full_page=True)
  mobile=browser.new_page(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True);mobile.on('pageerror',lambda e:errors.append(str(e)));mobile.route('https://axis.test/**',route);mobile.set_content((root/'preview/standalone.html').read_text());mobile.get_by_role('heading',name='Your board').wait_for();mobile.wait_for_timeout(300);mobile.screenshot(path=str(root/'media/06-mobile-board.png'),full_page=True);assert mobile.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
  mobile.get_by_role('button',name='Open navigation').click();mobile.get_by_role('button',name='Projects',exact=True).click();mobile.wait_for_timeout(300);mobile.screenshot(path=str(root/'media/07-mobile-projects.png'),full_page=True)
  assert not errors,errors
  print('PASS: board, projects, detail, priority edits, capture, inbox promotion, reload persistence, theme, mobile layout; no page errors')
  browser.close()
finally:
 server.terminate();server.wait()
