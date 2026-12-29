// Generate offline previews from the same translations as the native app.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const help = require('../src/features/settings/model/help.json');
const config = require('../src/shared/config/publication.json');
const folder = path.resolve(__dirname, '../docs/publication');
const store = require('../docs/publication/store.json');
const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const ready = Boolean(config.supportEmail && config.supportURL && config.privacyURL);
if (process.argv.includes('--release')) {
  assert(ready, 'Missing support email or public support and privacy URLs');
  assert(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(config.supportEmail));
  for (const url of [config.supportURL, config.privacyURL]) assert.equal(new URL(url).protocol, 'https:');
  assert.doesNotMatch(JSON.stringify(help), /пока нет|пока не подключён|not available yet/i);
}
for (const language of ['ru', 'en']) {
  const meta = store[language];
  for (const [field, limit] of Object.entries({ name: 30, subtitle: 30, promo: 170, description: 4000, keywords: 100 })) {
    const n = field === 'keywords' ? Buffer.byteLength(meta[field]) : [...meta[field]].length;
    assert(n > 0 && n <= limit, language + '/' + field + ' length ' + n);
  }
  const ru = language === 'ru', other = ru ? 'en' : 'ru', labels = help[language];
  for (const key of ['support', 'privacy']) {
    const { title, intro, items } = labels[key];
    const faq = key === 'support';
    const art = faq ? 'CHEBU-06-tip.png' : 'CHEBU-12-profile.png';
    const image = '../../assets/mascot/app/' + art;
    assert(fs.statSync(path.resolve(folder, image)).size > 0);
    const nav = ['support', 'privacy'].map(page => '<a href="' + page + '-' + language + '.html"' +
      (page === key ? ' aria-current="page"' : '') + '>' + escape(labels[page].title) + '</a>').join('');
    const content = items.map(([q,a], i) => faq
      ? '<details' + (i ? '' : ' open') + '><summary>' + escape(q) + '</summary><p>' + escape(a) + '</p></details>'
      : '<section><h2>' + escape(q) + '</h2><p>' + escape(a) + '</p></section>').join('\n');
    const page = [
      '<!doctype html><html lang="' + language + '"><head><meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width, initial-scale=1">',
      '<title>' + escape(title) + ' · ChebuFit</title><link rel="stylesheet" href="site.css"></head><body>',
      '<header><div class="brand"><i class="fruit" aria-hidden="true"></i>ChebuFit</div>',
      '<nav>' + nav + '<a lang="' + other + '" hreflang="' + other + '" href="' + key + '-' + other + '.html">' + (ru ? 'English' : 'Русский') + '</a></nav></header>',
      '<main><div class="hero"><div><h1>' + escape(title) + '</h1><p>' + escape(intro) + '</p></div>',
      '<div class="sun"><img alt="" src="' + image + '"></div></div>',
      '<article>' + content + '</article></main>',
      '<footer>ChebuFit · ' + config.policyDate,
      config.supportEmail ? '<a href="mailto:' + escape(config.supportEmail) + '">' + escape(config.supportEmail) + '</a>' : '',
      ready ? '' : '<small>' + (ru ? 'Предварительная версия' : 'Preview') + '</small>',
      '</footer></body></html>', ''
    ].join('\n');
    const file = path.join(folder, key + '-' + language + '.html');
    if (process.argv.includes('--write')) fs.writeFileSync(file, page);
    else assert.equal(fs.readFileSync(file, 'utf8'), page, 'Regenerate ' + file);
    console.log(path.basename(file), items.length, 'sections OK');
  }
  console.log(language, Buffer.byteLength(meta.keywords), 'keyword bytes. Metadata OK');
}
