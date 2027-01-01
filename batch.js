import { clubHint } from './team-colors.js?v=1.21.0';
import { makeWord } from './word.js?v=1.7.0';
import { makeLabel } from './label.js?v=1.22.0';
import { setupBackups } from './backups.js?v=1.12.0';
import { arrange, countSizes, grid, PAPER, sizeName } from './layout.js?v=1.12.0';
import { getSize, sizes } from './sizes.js?v=1.7.0';

const STORAGE='signature-label-batch-v1';
const {width:PW,height:PH}=PAPER;
const keys=['top','right','bottom','left','gapX','gapY'];
let items=[],page=0,busy=false,backups=null,current=()=>({}),loading=()=>false,added=()=>{},printed=()=>{};
const el=id=>document.getElementById(id);
const limits=n=>Number.isFinite(Number(n))?Math.max(0,Math.min(50,Number(n))):5;
const opts=()=>Object.fromEntries(keys.map(k=>[k,limits(el('a4-'+k).value)]));
const layout=()=>arrange(items,opts());
const mm=id=>{const {width,height}=getSize(id);return `${width}x${height}mm`;};
const normalize=o=>({
 kind:o.kind||((o.cheer||o.cheerLogo)?'cheer':'player'),
 frame:o.frame==="head"?"head":"half", crop:Array.isArray(o.crop)?o.crop.slice(0,2):[0,0],
 original:typeof o.original==='string'?o.original:'',jersey:String(o.jersey??'').slice(0,8),
 portrait:typeof o.portrait==="string"?o.portrait:"",
 name:String(o.name||'').slice(0,24),team:String(o.team||'').slice(0,24),
 cheer:String(o.cheer||'').slice(0,24),source:String(o.source||'').slice(0,32),
 year:String(o.year||'').slice(0,4),theme:THEMES.some(([id])=>id===o.theme)?o.theme:'black',
 ...(o.colorClub ? {colorClub:clubHint(o)} : {}),
 logo:typeof o.logo==='string'&&o.logo.startsWith('data:image/')?o.logo:'',
 brandLogo:typeof o.brandLogo==='string'&&o.brandLogo.startsWith('data:image/')?o.brandLogo:'',
 cheerLogo:typeof o.cheerLogo==='string'&&o.cheerLogo.startsWith('data:image/')?o.cheerLogo:'',
 brandId:String(o.brandId||'').slice(0,40),
 // 舊清單沒有尺寸，都是 75 × 18 mm。
 size:getSize(o.size).id
});
function backup(){
  backups?.changed();
  try{localStorage.setItem(STORAGE,JSON.stringify({items,margins:opts()}));return true;}
  catch{return false;}
}
function download(blob,name){
  const u=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=u;a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(u),30000);
}
function btn(label,cb){
  const b=document.createElement('button');b.type='button';b.className='batch-small';b.textContent=label;
  b.addEventListener('click',cb);return b;
}
// 全部同一種尺寸時多說明每頁幾欄幾列。
function summary({pages,misfits}){
  if(misfits.length){
    const names=misfits.slice(0,3).map(i=>`第 ${i+1} 張（${sizeName(items[i].size)}）`).join('、');
    return `${names}${misfits.length>3?`等 ${misfits.length} 張`:''}放不進邊界內，請把邊界調小，或把尺寸改小。`;
  }
  const total=`共 ${items.length} 張`,end=`共 ${pages.length} 頁`;
  if(!items.length)return `${total}｜${end}`;
  const [{size}]=items;
  if(items.some(item=>item.size!==size))return `${total}（${countSizes(items)}）｜第 ${page+1} 頁 ${pages[page].length} 張｜${end}`;
  const {cols,rows}=grid(getSize(size),opts());
  return `${total}（${sizeName(size)}）｜每頁 ${cols} 欄 × ${rows} 列（最多 ${cols*rows} 張）｜${end}`;
}
// 清單一張一行。改文字、版型或尺寸時只更新那一行，正在輸入的欄位、捲動位置和游標都不會被打斷。
const opened=new WeakSet(),rows=new Map();
const THEMES=[['team','跟隨隊伍'],['stadium','橘黑球場'],['black','黑金'],['pink','粉金'],['white','白金']];
const FIELDS=[['name','姓名',24],['jersey','背號',8],['team','隊伍',24],['cheer','應援團名',24],['source','來源／活動',32],['year','年份',4]];
function rowButton(label,name,cb){
  const b=btn(label,cb);b.dataset.act=name;b.title=name;b.setAttribute('aria-label',name);return b;
}
function say(text,undo){
  const message=el('batch-message');message.textContent=text;
  if(undo)message.append(btn('復原',undo));
}
function move(item,step){
  const from=items.indexOf(item),to=from+step;
  if(to<0||to>=items.length)return;
  items.splice(from,1);items.splice(to,0,item);redraw(item);
}
function drop(item){
  const at=items.indexOf(item);
  void backups.keep(false);
  items.splice(at,1);redraw();
  say(`已刪除第 ${at+1} 張（${item.name||'空白標籤'}）。`,()=>{
    items.splice(Math.min(at,items.length),0,item);redraw();say(`已放回${item.name||'空白標籤'}。`);
  });
}
function makeRow(item){
  const row=document.createElement('article');row.className='batch-item';
  const line=document.createElement('div');line.className='batch-row';
  const number=document.createElement('span');number.className='batch-number';
  const visual=document.createElement('div');visual.className='batch-item-preview';
  const text=document.createElement('div');text.className='batch-text';
  const title=document.createElement('strong'),team=document.createElement('span');text.append(title,team);
  const sizeRow=document.createElement('label'),sizeMenu=document.createElement('select');
  sizeRow.className='batch-size';sizeMenu.dataset.act='尺寸';
  for(const size of sizes)sizeMenu.add(new Option(`${size.label} ${size.width} × ${size.height}`,size.id));
  sizeMenu.addEventListener('change',()=>{item.size=getSize(sizeMenu.value).id;update(true);});
  sizeRow.append(sizeMenu);
  const editor=document.createElement('div');editor.className='batch-edit';
  const edit=rowButton('編輯','編輯這張標籤',()=>{
    if(opened.has(item))opened.delete(item);else opened.add(item);
    showEditor();
    // An editor opened near the bottom of the list would unfold out of sight.
    const list=el('batch-list').getBoundingClientRect(),row=editor.parentElement.getBoundingClientRect();
    if(!editor.hidden&&row.bottom>list.bottom)el('batch-list').scrollTop+=Math.min(row.bottom-list.bottom,row.top-list.top);
  });
  const showEditor=()=>{
    const open=opened.has(item);
    editor.hidden=!open;edit.setAttribute('aria-expanded',String(open));edit.textContent=open?'收合':'編輯';
  };
  const controls=document.createElement('div');controls.className='batch-actions';
  controls.append(
    rowButton('↑','上移',()=>move(item,-1)),
    rowButton('↓','下移',()=>move(item,1)),
    edit,
    rowButton('複製','複製',()=>{items.splice(items.indexOf(item)+1,0,{...item});redraw();}),
    rowButton('刪除','刪除',()=>drop(item))
  );
  const grid=document.createElement('div');grid.className='batch-edit-grid';
  for(const [key,name,max] of FIELDS){
    const label=document.createElement('label'),input=document.createElement('input');
    label.textContent=name;input.value=item[key];input.maxLength=max;
    input.addEventListener('change',()=>{item[key]=input.value.trim();update();});
    label.append(input);grid.append(label);
  }
  const label=document.createElement('label'),select=document.createElement('select');
  label.textContent='版型';
  for(const [value,name] of THEMES)select.add(new Option(name,value));
  select.value=item.theme;
  select.addEventListener('change',()=>{item.theme=select.value;update();});
  label.append(select);grid.append(label);
  editor.append(grid,btn('以目前上方設計取代這張（含圖檔與尺寸）',()=>{
    if(waiting())return;
    const next=normalize(current());items[items.indexOf(item)]=next;opened.add(next);redraw();
  }));
  // sized：尺寸改了，A4 預覽跟著翻到這張所在的頁。
  function update(sized){
    show();
    if(sized)showPageOf(item);
    drawSheet();
  }
  function show(){
    const i=items.indexOf(item)+1;
    number.textContent=i;
    title.textContent=item.name||'空白標籤';team.textContent=item.team||'未填隊伍';
    text.title=[item.name,item.team,item.cheer].filter(Boolean).join(' · ');
    visual.innerHTML=makeLabel(item);
    sizeMenu.value=item.size;sizeMenu.setAttribute('aria-label',`第 ${i} 張的尺寸（mm）`);
  }
  line.append(number,visual,text,sizeRow,controls);row.append(line,editor);
  show();showEditor();
  return row;
}
function showPageOf(item){
  const i=items.indexOf(item),at=layout().pages.findIndex(part=>part.some(place=>place.index===i));
  if(at>=0)page=at;
}
// 重畫清單後停在原本的捲動位置。moved：排序中的那張留在畫面上同一個高度，可以連續按上移或下移。
function redraw(moved){
  const list=el('batch-list'),top=list.scrollTop,focus=document.activeElement?.dataset?.act;
  const [focused]=[...rows].find(([,row])=>row.contains(document.activeElement))||[];
  const height=()=>rows.get(moved)?.offsetTop||0;
  const before=height();
  rows.clear();
  if(!items.length){const p=document.createElement('p');p.className='hint';p.textContent='尚未加入標籤。請先設計單張，再按「加入 A4 清單」。';list.replaceChildren(p);}
  else{
    items.forEach(item=>rows.set(item,makeRow(item)));
    list.replaceChildren(...rows.values());
  }
  list.classList.toggle('filled',items.length>0);
  list.scrollTop=top+(moved?height()-before:0);
  if(focus)rows.get(focused)?.querySelector(`[data-act="${focus}"]`)?.focus({preventScroll:true});
  drawSheet();
}
function drawSheet(){
  const ok=backup(),d=layout(),total=d.pages.length,ready=items.length>0&&!d.misfits.length;
  page=Math.max(0,Math.min(page,total-1));
  const sheet=el('a4-paper');sheet.replaceChildren();
  for(const {index,x,y,width,height} of d.pages[page]){
    const span=document.createElement('div');span.className='a4-placed-label';
    span.style.left=`${x/PW*100}%`;span.style.top=`${y/PH*100}%`;
    span.style.width=`${width/PW*100}%`;span.style.height=`${height/PH*100}%`;
    span.innerHTML=makeLabel(items[index]);sheet.append(span);
  }
  el('a4-stats').textContent=summary(d);
  el('a4-stats').classList.toggle('warning',d.misfits.length>0);
  el('a4-page-label').textContent=`第 ${page+1}／${total} 頁`;
  el('a4-prev').disabled=page===0;el('a4-next').disabled=page>=total-1;
  el('a4-download').disabled=busy||!ready;
  el('a4-download-word').disabled=busy||!ready;
  el('a4-message').textContent=ok?'清單與排版設定會自動保存，並自動備份在這個瀏覽器。':'清單太大，這個瀏覽器記不住。重新開啟後請從自動備份還原，或先下載 JSON 備份。';
}
function pt(mm){return (mm*72/25.4).toFixed(5);}
function toPdf(images){
  const parts=['%PDF-1.4\n'],offsets=[0];let bytes=parts[0].length;
  function obj(pieces){
    const number=offsets.length;offsets.push(bytes);
    for(const p of [`${number} 0 obj\n`,...pieces,'\nendobj\n']){parts.push(p);bytes+=typeof p==='string'?p.length:p.byteLength;}
  }
  obj(['<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>']);
  obj([`<< /Type /Pages /Kids [${images.map((_,i)=>`${3+3*i} 0 R`).join(' ')}] /Count ${images.length} >>`]);
  images.forEach((jpg,i)=>{
    const page=3+i*3,content=page+1,img=page+2;
    const draw=`q\n${pt(PW)} 0 0 ${pt(PH)} 0 0 cm\n/Pic Do\nQ\n`;
    obj([`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pt(PW)} ${pt(PH)}] /Resources << /XObject << /Pic ${img} 0 R >> >> /Contents ${content} 0 R >>`]);
    obj([`<< /Length ${draw.length} >>\nstream\n${draw}endstream`]);
    obj([`<< /Type /XObject /Subtype /Image /Width 2480 /Height 3508 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.byteLength} >>\nstream\n`,jpg,'\nendstream']);
  });
  parts.push(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`,...offsets.slice(1).map(v=>`${String(v).padStart(10,'0')} 00000 n \n`),`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${bytes}\n%%EOF\n`);
  return new Blob(parts,{type:'application/pdf'});
}
async function paintSvg(ctx,svg,x,y,w,h){
  const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
  try{const image=new Image();image.src=url;await image.decode();ctx.drawImage(image,x,y,w,h);}
  finally{URL.revokeObjectURL(url);}
}
async function makePrint(format='pdf'){
  const {pages,misfits}=layout();if(misfits.length||!items.length||busy)return;
  busy=true;drawSheet();
  try{
    const jpgs=[],copies=items.map(o=>({...o}));
    for(let p=0;p<pages.length;p++){
      const canvas=document.createElement('canvas');canvas.width=2480;canvas.height=3508;
      const ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);
      const sx=mm=>mm/PW*canvas.width,sy=mm=>mm/PH*canvas.height;
      for(const {index,x,y,width,height} of pages[p])await paintSvg(ctx,makeLabel(copies[index]),sx(x),sy(y),sx(width),sy(height));
      const b=await new Promise((resolve,reject)=>canvas.toBlob(v=>v?resolve(v):reject(Error('無法編碼頁面')),'image/jpeg',.98));
      jpgs.push(new Uint8Array(await b.arrayBuffer()));
      canvas.width=0;canvas.height=0;
      el('a4-message').textContent=`正在產生 A4：${p+1}／${pages.length} 頁`;
    }
    const isWord=format==='docx';
    download(isWord?makeWord(jpgs):toPdf(jpgs),`signature-label-A4-${copies.every(o=>o.size===copies[0].size)?mm(copies[0].size):'mixed'}.${format}`);
    el('a4-message').textContent=`已產生 ${jpgs.length} 頁 A4 ${isWord?'Word':'PDF'}，列印時請選「實際大小／100%」，不要符合頁面。`;
    void printed(copies,format);
  }catch(e){console.error(e);el('a4-message').textContent='A4 PDF 產生失敗，請檢查圖示來源後重試。';}
  finally{busy=false;el('a4-download').disabled=false;el('a4-download-word').disabled=false;}
}
// 圖片還沒載入完就加入清單，會少一張圖。
function waiting(){
  if(loading())el('a4-message').textContent='圖片載入中，請稍候再加入。';
  return loading();
}
function setupBatch(getData,pictures,{isLoading,onAdd,onPrint}){
  current=getData;loading=isLoading;added=onAdd;printed=onPrint;
  const setMargins=margins=>{for(const k of keys)if(margins?.[k]!==undefined)el('a4-'+k).value=limits(margins[k]);};
  try{
    const old=JSON.parse(localStorage.getItem(STORAGE)||'null');
    if(old&&Array.isArray(old.items))items=old.items.map(normalize);
    if(old)setMargins(old.margins);
  }catch{}
  const saveList=(list,saved)=>{
    const blob=new Blob([JSON.stringify({version:1,...list,pictures:saved},null,2)],{type:'application/json'});
    download(blob,'signature-label-list.json');
    return blob;
  };
  backups=setupBackups({
    read:()=>({items:items.map(o=>({...o})),margins:opts()}),
    download:({items,margins})=>saveList({items,margins},[]),
    restore:record=>{
      const kept=backups.works()?'現在的清單會先留一份在自動備份。':'';
      if(items.length&&!confirm(`還原會用這份備份（${record.items.length} 張）取代現在的 ${items.length} 張標籤。${kept}確定還原嗎？`))return;
      void backups.keep();
      items=record.items.map(normalize);setMargins(record.margins);page=0;redraw();
      say(`已還原 ${items.length} 張標籤。`);
    }
  });
  el('batch-add').addEventListener('click',()=>{
    if(waiting())return;
    const item=normalize(current());items.push(item);void added(item);
    page=layout().pages.length-1;redraw();
    el('batch-list').scrollTop=el('batch-list').scrollHeight;
    say(`已加入第 ${items.length} 張：${sizeName(item.size)}。`);
  });
  el('batch-clear').addEventListener('click',()=>{
    const kept=backups.works()?'清空前的內容會留在自動備份。':'自動備份沒有成功，建議先下載 JSON 備份。';
    if(!items.length||!confirm(`確定清空 A4 標籤清單嗎？${kept}`))return;
    void backups.keep();
    items=[];page=0;redraw();say('清單已清空。');
  });
  el('batch-save').addEventListener('click',()=>{
    const saved=pictures.backup();
    const blob=saveList({items,margins:opts()},saved);
    el('a4-message').textContent=`已下載備份：標籤 ${items.length} 張、圖庫圖片 ${saved.length} 張（${(blob.size/1e6).toFixed(1)} MB）。`;
  });
  el('batch-import').addEventListener('change',async event=>{
    const file=event.target.files?.[0];if(!file)return;
    try{
      const data=JSON.parse(await file.text());
      if(!Array.isArray(data.items)||data.items.length>5000)throw Error('清單格式錯誤或超過 5,000 張');
      const incoming=Array.isArray(data.pictures)?data.pictures:[];
      // 只有圖庫的備份不動現有清單。
      if(data.items.length||!incoming.length){
        if(items.length&&!confirm('匯入會取代現有標籤清單，確定繼續嗎？'))return;
        void backups.keep();
        items=data.items.map(normalize);page=0;setMargins(data.margins);redraw();say(`已匯入 ${items.length} 張標籤。`);
      }
      if(incoming.length){
        const added=await pictures.merge(incoming);
        el('a4-message').textContent=`匯入完成，圖庫新增 ${added} 張圖片。`;
      }
    }catch(e){el('a4-message').textContent='匯入失敗：'+e.message;}
    finally{event.target.value='';}
  });
  keys.forEach(k=>el('a4-'+k).addEventListener('input',()=>{page=0;drawSheet();}));
  el('a4-prev').addEventListener('click',()=>{page--;drawSheet();});
  el('a4-next').addEventListener('click',()=>{page++;drawSheet();});
  el('a4-download').addEventListener('click',()=>makePrint('pdf'));
  el('a4-download-word').addEventListener('click',()=>makePrint('docx'));
  redraw();
  return items;
}

export { setupBatch, normalize as toItem };

