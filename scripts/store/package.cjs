// Validate the local asset pack without uploading it or exporting support pages.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const store = require('../../docs/publication/store.json');
const root = fs.realpathSync(process.argv[2]);
const folder = p => path.join(root, p);
const write = (p, contents) => fs.writeFileSync(folder(p), contents, { flag: 'wx' });
const scenes = ['today', 'food', 'library', 'timer', 'progress'];
const sums = [], seen = new Set();
const devices = { iphone: [1320, 2868], ipad: [2064, 2752] };
for (const [device, dimensions] of Object.entries(devices)) {
  for (const locale of ['ru', 'en']) {
    for (const [index, scene] of scenes.entries()) {
      const screen = device + '/' + locale + '/0' + (index + 1) + '-' + scene + '.png';
      for (const file of [screen, 'captures/' + device + '/' + locale + '-' + scene + '.png',
        'preview/' + device + '-' + locale + '-' + scene + '.png']) {
        const bytes = fs.readFileSync(folder(file));
        assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', file);
        const size = [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
        if (file.startsWith('preview/')) assert.equal(size[0], 400);
        else assert.deepEqual(size, dimensions, file);
        if (!file.startsWith('captures/')) {
          assert.equal(bytes[24], 8);
          assert.equal(bytes[25], 2, 'Expected opaque RGB in ' + file);
        }
        const digest = crypto.createHash('sha256').update(bytes).digest('hex');
        assert(!seen.has(digest), 'Duplicate capture or page ' + file);
        sums.push(digest + '  ' + file);
        seen.add(digest);
      }
    }
    console.log(device, locale, dimensions.join(' × '), '5 unique screens and 5 RGB pages');
  }
}
write('SHA256.txt', sums.join('\n') + '\n');
write('store.json', JSON.stringify(store, null, 2) + '\n');
for (const locale of ['ru', 'en']) {
  const { name, subtitle, keywords, promo, description } = store[locale];
  const titles = locale === 'ru'
    ? ['Название', 'Подзаголовок', 'Ключевые слова', 'Промотекст', 'Описание']
    : ['Name', 'Subtitle', 'Keywords', 'Promotional text', 'Description'];
  write(locale + '.txt', [name, subtitle, keywords, promo, description]
    .map((text, i) => titles[i] + '\n' + text).join('\n\n') + '\n');
}
write('index.html', `<!doctype html>
<html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>ChebuFit · App Store</title>
<style>
*{box-sizing:border-box}body{max-width:1760px;margin:auto;padding:clamp(16px,3vw,54px);font:17px/1.5 system-ui;color:#392419;background:#fff8ed}
header,nav,form,fieldset{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
header{justify-content:space-between;margin-bottom:24px}h1{font-size:clamp(28px,4vw,48px);letter-spacing:-.04em;margin:0}
nav,small{font-size:15px}a{color:#8e3809;text-underline-offset:4px}form{gap:20px;margin-bottom:18px}
fieldset{padding:4px;border:0;background:#f3e5d4;border-radius:22px;gap:0;margin:0}
label{cursor:pointer;position:relative}input{position:absolute;opacity:0}
span{display:block;padding:9px 17px;border-radius:18px}input:checked+span{background:#462a1c;color:white}
input:focus-visible+span{outline:3px solid #197469}
main{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:clamp(10px,1.3vw,22px);margin:18px 0}
img{display:block;width:100%;border-radius:14px}main a{align-self:start}
@media(max-width:980px){main{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:460px){main{grid-template-columns:1fr}}
</style>
<header><h1>ChebuFit · App Store</h1><nav><a href="ru.txt">Тексты RU</a><a href="en.txt">Copy EN</a></nav></header>
<form>
<fieldset aria-label="Устройство"><label><input type="radio" name="device" value="iphone" checked><span>iPhone</span></label><label><input type="radio" name="device" value="ipad"><span>iPad</span></label></fieldset>
<fieldset aria-label="Язык"><label><input type="radio" name="locale" value="ru" checked><span>Русский</span></label><label><input type="radio" name="locale" value="en"><span>English</span></label></fieldset>
<fieldset aria-label="Вариант"><label><input type="radio" name="mode" value="poster" checked><span>С заголовками</span></label><label><input type="radio" name="mode" value="raw"><span>Снимки</span></label></fieldset>
</form>
<output aria-live="polite"></output><main></main>
<small>Локальный просмотр · Тестовые данные · Нажмите на снимок, чтобы открыть его в полном размере.</small>
<script>
const form=document.querySelector('form')
function show(){
  const {device,locale,mode}=Object.fromEntries(new FormData(form))
  const names=locale==='ru'?['Сегодня','Питание','Упражнения','Таймер отдыха','Прогресс']:['Today','Nutrition','Exercise library','Rest timer','Progress']
  const gallery=document.querySelector('main')
  gallery.lang=locale
  gallery.replaceChildren(...${JSON.stringify(scenes)}.map((key,i)=>{
    const link=document.createElement('a'),img=document.createElement('img')
    const prefix=device+'-'+locale+'-'+key+'.png'
    link.href=mode==='raw'?'captures/'+device+'/'+locale+'-'+key+'.png':device+'/'+locale+'/0'+(i+1)+'-'+key+'.png'
    img.src=mode==='raw'?link.href:'preview/'+prefix
    img.alt=names[i];link.append(img);return link
  }))
  document.querySelector('output').textContent=(device==='iphone'?'iPhone · 1320 × 2868':'iPad · 2064 × 2752')+' · '+locale.toUpperCase()
}
form.onchange=show;show()
</script></html>`);
