const { chromium, firefox, webkit } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const pages = ['/', '/page/5/', '/about/', '/archives/', '/categories/', '/categories/数学/', '/tags/', '/posts/site-rebuild-ai/', '/SAS基础学习篇(一).html', '/HMM-隐马尔可夫模型.html', '/404.html'];
for(const file of fs.readdirSync('public')) {
 if(file.endsWith('.html') && !['index.html','404.html'].includes(file) && !pages.includes('/'+file)) pages.push('/'+file);
}
const sizes = [[320,568],[390,844],[568,320],[768,1024],[1024,768],[1440,900],[1920,1080]];
(async () => {
 const engine = process.env.ENGINE;
 const browser = await ({ chromium, firefox, webkit })[engine].launch();
 for (const version of ['before','after']) {
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  const css = fs.readFileSync(version === 'before' ? 'public/css/style.css' : 'static/css/style.css');
  await page.route('**/css/style.css', r => r.fulfill({contentType:'text/css',body:css}));
  await page.route('https://cdn.jsdelivr.net/npm/mathjax@3/es5/**', r => {
   const file = path.join('node_modules/mathjax/es5',new URL(r.request().url()).pathname.split('/es5/')[1]);
   return fs.existsSync(file) ? r.fulfill({path:file}) : r.abort();
  });
  let issues=0, checked=0;
  for(const route of pages) {
   await page.goto('http://127.0.0.1:8765'+route,{waitUntil:'domcontentloaded'});
   await page.evaluate(async()=>{ if(document.querySelector('script[src*=mathjax]')){for(let i=0;i<60&&!window.MathJax?.startup?.promise;i++)await new Promise(r=>setTimeout(r,40));await window.MathJax?.startup?.promise;} });
   if(route==='/about/') await page.locator('.about-scene img').evaluate(img=>img.decode());
   for (const [w,h] of sizes) {
    await page.setViewportSize({width:w,height:h});
    const problems = await page.evaluate(() => {
     const result=[];
     const w=document.documentElement.clientWidth;
     if(document.documentElement.scrollWidth>w+1) {
      const outside=[...document.querySelectorAll('article *')].filter(el=>el.getBoundingClientRect().right>w+1).slice(0,5).map(el=>el.tagName+'.'+el.className).join('|');
      result.push('page overflow '+document.documentElement.scrollWidth+'/'+w+' '+outside);
     }
     const visible = el=>el.getBoundingClientRect().width>0;
     const pagination=[...document.querySelectorAll('.pagination a,.pagination span')];
     if(pagination.some(a=>a.getBoundingClientRect().left<-.5||a.getBoundingClientRect().right>w+1)) result.push('pagination clipped');
     const nav=[...document.querySelectorAll('.site-nav a')];
     if(nav.some(el=>el.getBoundingClientRect().width===0||el.getBoundingClientRect().right>w+1))result.push('navigation clipped');
     for(const el of document.querySelectorAll('.post-content img')) {
      if (el.naturalWidth && visible(el)) {
       const parent=el.parentElement;
       if (parent.tagName==='P' && el.naturalWidth>=parent.clientWidth && el.clientWidth+2<parent.clientWidth){ result.push('double image gutters'); break; }
       const box=el.getBoundingClientRect();
       if(Math.abs(box.height-box.width*el.naturalHeight/el.naturalWidth)>1.5) { result.push('image ratio'); break; }
      }
     }
     const player=document.querySelector('.about-scene audio');
     if(player && (player.clientWidth<200 || player.getBoundingClientRect().right>w+1 || !player.controls || !player.paused)) result.push('player');
     return result;
    });
    checked++;
    if(problems.length){issues++;console.log('LAYOUT',version,route,w,problems.join(', '));}
   }
  }
  console.log('TOTAL',engine,version,checked,issues);
  if(issues && version==='after') process.exitCode=1;
  await page.close();
 }
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});