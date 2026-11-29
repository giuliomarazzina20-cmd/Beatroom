"""Authenticated orientation regression; synthetic camera, local captures only.
Run after `lovable auth-session --json --self` with python3.
No stories, posts or recordings are uploaded by this test.
"""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright
from lovable_playwright_defaults import signed_in_context

OUT = Path('/tmp/browser/camera-orientation')
PATTERN = '''() => {
 const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
 navigator.mediaDevices.getUserMedia = async (constraints) => {
  if (!constraints.video) return original(constraints);
  const canvas = document.createElement('canvas'); canvas.width=640; canvas.height=480;
  const g=canvas.getContext('2d');
  const draw=()=>{g.fillStyle='#ff2020';g.fillRect(0,0,320,480);g.fillStyle='#20ffff';g.fillRect(320,0,320,480);g.fillStyle='#000000';g.font='48px sans-serif';g.fillText('LEFT',70,260);g.fillText('RIGHT',370,260);};
  draw(); const timer=setInterval(draw,33);const stream=canvas.captureStream(30);
  stream.getVideoTracks()[0].addEventListener('ended',()=>clearInterval(timer));
  if(constraints.audio){const mic=await original({audio:constraints.audio});mic.getAudioTracks().forEach(t=>stream.addTrack(t));}
  return stream;
 };
 window.__qaBlobs=[];const create=URL.createObjectURL.bind(URL);
 URL.createObjectURL=(blob)=>{if(blob instanceof Blob)window.__qaBlobs.push(blob);return create(blob);};
}'''
PIXELS = '''async (v) => {
 const c=document.createElement('canvas');c.width=v.videoWidth;c.height=v.videoHeight;
 const g=c.getContext('2d');g.drawImage(v,0,0);
 const left=Array.from(g.getImageData(c.width*.25,c.height*.25,1,1).data);
 const right=Array.from(g.getImageData(c.width*.75,c.height*.25,1,1).data);
 let flipped=false;for(let el=v;el;el=el.parentElement){const s=getComputedStyle(el);if(s.scale.split(' ')[0]==='-1'||(s.transform!=='none'&&new DOMMatrix(s.transform).a<0))flipped=true;}
 return {left,right,flipped};
}'''
def assert_native(result):
 assert not result['flipped'], result
 assert result['left'][0]>200 and result['left'][1]<80, result
 assert result['right'][0]<80 and result['right'][1]>200, result

async def main():
 OUT.mkdir(parents=True,exist_ok=True)
 async with async_playwright() as p:
  b=await p.chromium.launch(headless=True,args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
  c=await signed_in_context(b,viewport={'width':390,'height':844},permissions=['camera','microphone'])
  page=await c.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  await page.goto('http://localhost:8080',wait_until='domcontentloaded')
  await page.get_by_role('button',name='Profile',exact=True).wait_for(timeout=60000)
  await page.evaluate(PATTERN)
  await page.get_by_role('button',name='Add to your story',exact=True).last.click()
  story=page.get_by_label('Live story camera');await story.wait_for()
  await page.wait_for_function('document.querySelector("video[aria-label=\\"Live story camera\\"]")?.videoWidth > 0')
  assert_native(await story.evaluate(PIXELS));await page.wait_for_timeout(600);await page.screenshot(path=str(OUT/'story-native.png'))
  await page.get_by_role('button',name='Capture photo or hold for video').click()
  await page.wait_for_function('window.__qaBlobs.some(b=>b.type.startsWith("image/"))')
  photo=await page.evaluate('''async()=>{const b=window.__qaBlobs.find(b=>b.type.startsWith('image/'));const img=await createImageBitmap(b);const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const g=c.getContext('2d');g.drawImage(img,0,0);return {flipped:false,left:Array.from(g.getImageData(c.width*.25,c.height*.25,1,1).data),right:Array.from(g.getImageData(c.width*.75,c.height*.25,1,1).data)};}''')
  assert_native(photo);print('PASS story preview and actual captured JPEG: LEFT red / RIGHT cyan')
  await page.reload();await page.get_by_role('button',name='Record',exact=True).wait_for(timeout=60000)
  await page.evaluate(PATTERN)
  await page.get_by_role('button',name='Record',exact=True).click()
  await page.get_by_role('button',name='With camera',exact=True).click()
  await page.get_by_role('button',name='Start recording',exact=True).click()
  preview=page.get_by_label('Camera preview');await preview.wait_for(timeout=60000)
  await page.wait_for_function('document.querySelector("video[aria-label=\\"Camera preview\\"]")?.videoWidth > 0')
  assert_native(await preview.evaluate(PIXELS));await page.screenshot(path=str(OUT/'solo-native.png'))
  await page.wait_for_timeout(6000)
  await page.get_by_role('button',name='Stop take',exact=True).click()
  await page.wait_for_timeout(2000)
  await page.screenshot(path=str(OUT/'after-stop.png'))
  await page.get_by_role('button',name='Review',exact=True).click(timeout=10000)
  review=page.get_by_label('Recorded video');await review.wait_for()
  await page.wait_for_function('document.querySelector("video[aria-label=\\"Recorded video\\"]")?.readyState >= 2')
  assert_native(await review.evaluate(PIXELS));await page.screenshot(path=str(OUT/'review-native.png'))
  await page.set_viewport_size({'width':1280,'height':1800});assert_native(await review.evaluate(PIXELS))
  await page.screenshot(path=str(OUT/'review-desktop.png'))
  print('PASS solo preview and actual recorded video: LEFT red / RIGHT cyan; desktop Review retained')
  await page.set_viewport_size({'width':390,'height':844})
  await page.reload();await page.get_by_role('button',name='Beat Room',exact=True).wait_for(timeout=60000)
  await page.evaluate(PATTERN)
  await page.get_by_role('button',name='Beat Room',exact=True).click()
  await page.get_by_role('button',name='Random Find a freestyler right away.',exact=True).click()
  await page.get_by_role('button',name='Allow',exact=True).or_(page.get_by_role('button',name='Invite Simon',exact=True)).wait_for()
  if await page.get_by_role('button',name='Allow',exact=True).count():
   await page.get_by_role('button',name='Allow',exact=True).click()
  await page.get_by_role('button',name='Invite Simon',exact=True).click(timeout=30000)
  await page.locator('[data-active-call]').wait_for(timeout=30000)
  await page.get_by_role('button',name='Turn on camera',exact=True).click()
  local=page.locator('[data-active-call] video').first
  await page.wait_for_function('document.querySelector("[data-active-call] video")?.videoWidth > 0')
  assert_native(await local.evaluate(PIXELS));await page.screenshot(path=str(OUT/'call-native.png'))
  print('PASS call camera: LEFT red / RIGHT cyan')
  # Inspect actual recorder output without saving/uploading it.
  await page.evaluate('''() => {window.__qaCallChunks=[];const M=window.MediaRecorder;window.MediaRecorder=class extends M {constructor(...args){super(...args);this.addEventListener('dataavailable',e=>{if(e.data.size)window.__qaCallChunks.push(e.data);});}};}''')
  await page.locator('[data-call-video]').click(position={'x':200,'y':200})
  await page.locator('[data-active-call]').get_by_role('button',name='Record',exact=True).click()
  await page.locator('button[aria-label="Stop recording"]').wait_for(timeout=30000)
  await page.wait_for_timeout(2000)
  if not await page.get_by_role('button',name='Stop recording',exact=True).count():
   await page.locator('[data-call-video]').click(position={'x':200,'y':200})
  await page.get_by_role('button',name='Stop recording',exact=True).click()
  await page.wait_for_function('window.__qaCallChunks.length>0')
  output=await page.evaluate('''async()=>{const b=new Blob(window.__qaCallChunks,{type:window.__qaCallChunks[0].type});const v=document.createElement('video');v.muted=true;v.src=URL.createObjectURL(b);await new Promise((resolve,reject)=>{v.onloadeddata=resolve;v.onerror=reject;});await v.play();await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('No decoded call frame')),8000);const frame=(now,meta)=>{if(meta.mediaTime>=.5){clearTimeout(timer);resolve();}else v.requestVideoFrameCallback(frame);};v.requestVideoFrameCallback(frame);});v.pause();const c=document.createElement('canvas');c.width=v.videoWidth;c.height=v.videoHeight;const g=c.getContext('2d');g.drawImage(v,0,0);return {flipped:false,left:Array.from(g.getImageData(c.width*.25,c.height*.1,1,1).data),right:Array.from(g.getImageData(c.width*.75,c.height*.1,1,1).data)};}''')
  assert_native(output);print('PASS actual call compositor video: LEFT red / RIGHT cyan; no upload')
  assert not errors, errors
  await b.close()
asyncio.run(main())
