import asyncio, re
from pathlib import Path
from playwright.async_api import async_playwright, expect
from lovable_playwright_defaults import signed_in_context
OUT = Path('/tmp/browser/solo-screen')
PATTERN = '''() => {
 const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
 window.__audioConstraints=[];
 navigator.mediaDevices.getUserMedia = async (constraints) => {
  if (!constraints.video) { window.__audioConstraints.push(constraints.audio); return original(constraints); }
  const canvas = document.createElement('canvas'); canvas.width=640; canvas.height=480;
  const g=canvas.getContext('2d');
  const draw=()=>{g.fillStyle='#ff2020';g.fillRect(0,0,320,480);g.fillStyle='#20ffff';g.fillRect(320,0,320,480);g.fillStyle='#000000';g.font='40px sans-serif';g.fillText('LEFT',200,260);g.fillText('RIGHT',330,260);};
  draw(); const timer=setInterval(draw,33);const stream=canvas.captureStream(30);
  stream.getVideoTracks()[0].addEventListener('ended',()=>clearInterval(timer));
  return stream;
 };
 window.__qaBlobs=[];const create=URL.createObjectURL.bind(URL);
 URL.createObjectURL=(blob)=>{if(blob instanceof Blob)window.__qaBlobs.push(blob);return create(blob);};
}'''
LAYOUT = '''() => {
 const root=document.querySelector('[data-solo-recording]');const vh=window.innerHeight;
 const box=(el)=>{const r=el.getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,w:r.width,h:r.height};};
 const frame=box(document.querySelector('[data-solo-frame]'));
 const wave=box(document.querySelector('[data-solo-recording] [role="img"], [data-solo-recording] [data-waveform]')||document.querySelector('[data-solo-recording] footer').previousElementSibling);
 const footer=box(document.querySelector('[data-solo-recording] footer'));
 const header=box(document.querySelector('[data-solo-recording] header'));
 const v=document.querySelector('video[aria-label="Camera preview"]');
 return {vh,scroll:root.scrollHeight-root.clientHeight,frame,wave,footer,header,fit:getComputedStyle(v).objectFit,vw:v.videoWidth,vhgt:v.videoHeight};
}'''
async def run(page, w, h):
  await page.set_viewport_size({'width':w,'height':h})
  await page.goto('http://localhost:8080',wait_until='domcontentloaded')
  room=page.get_by_role('button',name='Beat Room').filter(visible=True).first
  await expect(room).to_be_visible(timeout=60000)
  await page.evaluate(PATTERN)
  await room.click()
  await page.get_by_role('button',name='Solo Record a freestyle on your own.',exact=True).click()
  await page.get_by_role('button',name='With camera',exact=True).click()
  group=page.get_by_role('group',name='How are you listening?')
  await group.get_by_role('button',name='Phone speaker',exact=True).click()
  await expect(group.get_by_role('button',name='Phone speaker',exact=True)).to_have_attribute('aria-pressed','true')
  await page.get_by_role('button',name='Start recording',exact=True).click()
  rec=page.locator('[data-solo-recording]')
  await expect(rec.get_by_role('heading',name='Solo Freestyle',exact=True)).to_be_visible(timeout=60000)
  await expect(rec.get_by_label('Audio output: Phone speaker')).to_be_visible()
  status=rec.get_by_role('status').first
  await expect(status).to_contain_text(re.compile(r'REC 00:0[2-9]'),timeout=30000)
  await page.wait_for_function('document.querySelector("video[aria-label=\\"Camera preview\\"]")?.videoWidth > 0')
  L=await page.evaluate(LAYOUT); print(w,h,L)
  assert L['scroll']<=0, 'screen scrolls'
  assert abs(L['frame']['w']/L['frame']['h']-9/16)<.01, 'frame not 9:16'
  assert L['fit']=='cover'
  assert L['header']['bottom']<=L['frame']['top']+1 and L['frame']['bottom']<=L['wave']['top']+1 and L['wave']['bottom']<=L['footer']['top']+1 and L['footer']['bottom']<=L['vh']+.5, 'overlap or cut'
  for n in ['Retake','Stop take','Mix']: await expect(rec.get_by_role('button',name=n,exact=True)).to_be_in_viewport(ratio=1)
  await page.screenshot(path=str(OUT/f'rec-{w}x{h}.png'))
  ac=await page.evaluate('window.__audioConstraints'); print('audio constraints',ac); assert ac[-1].get('echoCancellation') is True
  print(f'ok {w}x{h}: layout fits, 9:16 cover frame, speaker indicator, echo cancellation requested')
  # Mix keeps recording running
  before=await status.inner_text()
  await rec.get_by_role('button',name='Mix',exact=True).click()
  dialog=page.get_by_role('dialog',name='Mix'); await expect(dialog.get_by_text('Hear your voice',exact=True)).to_be_visible()
  await dialog.get_by_role('button',name='Done',exact=True).click()
  await expect(status).not_to_have_text(before,timeout=5000); await expect(status).to_contain_text('REC')
  print('ok: Mix open/close keeps the take running')
  # Retake resets
  await rec.get_by_role('button',name='Retake',exact=True).click()
  await page.get_by_role('dialog',name='Discard this take?').get_by_role('button',name='Discard',exact=True).click()
  await expect(status).to_contain_text(re.compile(r'COUNT-IN|REC 00:00'),timeout=8000)
  await expect(status).to_contain_text(re.compile(r'REC 00:0[5-9]'),timeout=30000)
  print('ok: Retake restarts from zero')
  await rec.get_by_role('button',name='Stop take',exact=True).click()
  await page.get_by_role('button',name='Review',exact=True).click(timeout=20000)
  review=page.locator('[data-solo-review]')
  video=review.get_by_label('Recorded video'); await expect(video).to_be_visible()
  await page.wait_for_function('document.querySelector("video[aria-label=\\"Recorded video\\"]")?.readyState >= 2')
  r=await video.evaluate('(v)=>{const b=v.getBoundingClientRect();return {ratio:b.width/b.height,fit:getComputedStyle(v).objectFit}}'); print('review',r)
  assert abs(r['ratio']-9/16)<.01 and r['fit']=='cover'
  await expect(review.get_by_role('slider',name='Voice volume')).to_be_visible()
  await expect(review.get_by_role('slider',name='Beat volume')).to_be_visible()
  await expect(review.get_by_text('Voice timing',exact=True)).to_be_visible()
  await video.screenshot(path=str(OUT/f'review-{w}x{h}.png'))
  print('ok: Review shows 9:16 video with separate Voice and Beat for a speaker take')

EXPORT = '''async () => {
 const blob=window.__qaBlobs.filter(b=>b.type.startsWith('video/')).at(-1);
 const m=await import('/src/components/beatroom/solo-video.ts');
 const mixed=new AudioBuffer({length:48000*3,sampleRate:48000,numberOfChannels:2});
 const out=await m.renderSoloVideo(blob,mixed,{trimStart:0,trimEnd:3,timingMs:0,voice:.85,beat:.7},.5);
 const v=document.createElement('video');v.muted=true;v.src=URL.createObjectURL(out);
 await new Promise((res,rej)=>{v.onloadeddata=res;v.onerror=()=>rej(new Error('load'));});
 v.currentTime=1.5;await new Promise(res=>v.onseeked=res);
 const c=document.createElement('canvas');c.width=v.videoWidth;c.height=v.videoHeight;const g=c.getContext('2d');g.drawImage(v,0,0);
 return {type:out.type,w:v.videoWidth,h:v.videoHeight,duration:v.duration,left:Array.from(g.getImageData(c.width*.2,c.height*.25,1,1).data),right:Array.from(g.getImageData(c.width*.8,c.height*.25,1,1).data)};
}'''
async def main():
 async with async_playwright() as p:
  b=await p.chromium.launch(headless=True,args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
  c=await signed_in_context(b,viewport={'width':375,'height':667},permissions=['camera','microphone'])
  page=await c.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  try:
   await run(page,375,667)
   e=await page.evaluate(EXPORT); print('export',e)
   assert abs(e['w']/e['h']-9/16)<.01, 'export not 9:16'
   assert e['left'][0]>180 and e['left'][1]<100 and e['right'][0]<100 and e['right'][1]>180, 'export flipped or wrong crop'
   print('ok: exported video is 9:16, centered crop, not mirrored')
   await run(page,1280,1800)
   assert not errors, errors
   print('ALL OK')
  except Exception:
   print('URL',page.url); print(await page.locator('body').aria_snapshot()); await page.screenshot(path=str(OUT/'failure.png')); raise
  finally:
   await b.close()
asyncio.run(main())
