import { clubHint, teamColors } from './team-colors.js?v=1.21.0';
import { profile,framed } from './framing.js?v=1.18.0';
import { setupBatch, toItem } from './batch.js?v=1.22.0';
import { setupCheer } from './cheer.js?v=1.12.0';
import { GAS_URL } from './config.js?v=1.9.1';
import { makePdf, makePng } from './exports.js?v=1.7.0';
import { setupHistory } from './history.js?v=1.12.0';
import { makeLabel } from './label.js?v=1.22.0';
import { setupPictures } from './pictures.js?v=1.12.0';
import { describe, getSize, pixelSvg, pixels, sizes, sizeSvg } from './sizes.js?v=1.7.0';
import { removeBackground } from './portrait.js?v=1.17.0';
import { teams, brands, cheerTeams } from './catalog.js?v=1.10.0';

const fields = ['name', 'team', 'source', 'cheer', 'year'].map(id => document.getElementById(id));
const preview = document.getElementById('preview');
const status = document.getElementById('status');
const palette = document.querySelector('.themes');
const initialTheme = new URLSearchParams(location.search).get('theme') === 'stadium' ? 'stadium' : 'team';
if (initialTheme === 'stadium') palette.querySelector('[value=stadium]').checked = true;
const sizePicker = document.querySelector('.sizes');
for (const { id, label, width, height } of sizes) {
  const option = document.createElement('label');
  option.className = 'option';
  option.innerHTML = `<input type="radio" name="size" value="${id}"${id === 'm' ? ' checked' : ''}><span><i class="size-bar" style="width:${width * .32}px;height:${height * .32}px"></i><b>${label}</b><small>${width} × ${height}</small></span>`;
  sizePicker.append(option);
}
const [nameField, teamField, sourceField, cheerField, yearField] = fields;
const pictures = setupPictures({ use: { center: record => teamImages.use(record), left: record => brandImages.use(record) } });
const teamImages = setupImageChoice('team', 'logo', teams, teamField, undefined, '隊徽');
const brandImages = setupImageChoice('brand', 'brand-logo', brands, sourceField, '一日店長', '商家／活動');
let pendingImages = 0;
const cheerChoice = setupCheer({ field: cheerField, teamChoice: teamImages, pictures, onChange: render, onLoading: step => { pendingImages += step; } });

// 目前編輯器的完整狀態。紀錄存的就是這份，圖庫圖片只存代號，自訂圖檔存圖片本身。
const byId=id=>document.getElementById(id);
const jersey=byId('jersey');
const drafts=new Map();
let kind=window.self===window.top?'player':'cheer';
function showKind(next){
  kind=next;
  const player=next==='player';
  for(const button of document.querySelectorAll('[data-kind]'))button.setAttribute('aria-pressed',String(button.dataset.kind===kind));
  byId('roster-fields').hidden=byId('squad-fields').hidden=player;
  byId('kind-info').textContent=player?'輸入球員姓名、背號，選擇現役或歷史隊徽。可直接製作純文字標籤，也可上傳照片。':'從名單帶入姓名、背號、人像和隊徽，也可自行輸入。';
  document.querySelector('label[for="name"]').textContent=player?'球員姓名':'姓名';
  document.querySelector('label[for="portrait"]').textContent=player?'球員人像（選填）':'女孩人像（選填）';
  nameField.placeholder=player?'例：陳傑憲':'例：維尼';
}
function switchKind(next){
  if(next===kind)return;
  drafts.set(kind,readState());
  const draft=drafts.get(next);
  restoreState(draft||{kind:next,name:'',team:'',cheer:'',source:'',year:'',jersey:'',portrait:'',original:'',teamPreset:'',brandPreset:'',teamCustom:'',brandCustom:'',cheerId:'',cheerLogo:'',badge:'team',theme:initialTheme,size:sizePicker.querySelector(':checked').value},true);
  if(draft?.resumePhoto && draft.active && !draft.original){
    const row=rows.find(r=>key(r)===draft.active);
    if(row)void window.setLabelGirl(row);
  }else if(draft?.resumePhoto && draft.original)void processPhoto(false,true);
}
for(const button of document.querySelectorAll('[data-kind]'))button.onclick=()=>switchKind(button.dataset.kind);
jersey.oninput=render;
let original='',selection=0,processing=false;
let portrait='', photoRequest=0;
const dropPhoto=document.getElementById('drop-photo');
const note=document.getElementById('photo-note');
const framing=byId('framing');
let crop=[0,0];
function frameControls(value,mode='head'){
  byId('frame-wrap').hidden=!profile(value);
  framing.value=profile(value)?mode:'half';
}
function cachePath(){
  const match=profile(original);
  return match && new URL('./local-cuts/1.18.0-'+match[0]+'-'+framing.value+'-'+byId('trim').value,location.href).href;
}
async function storeCut(path,url,crop){
  if(!path)return;
  try{const cache=await caches.open('label-cutouts');await cache.put(path,new Response(JSON.stringify({url,crop,ai:true})))}catch{}
}
function syncPhoto(value){
  frameControls(value);crop=[0,0];
  photoRequest++;
  processing=false;
  byId('photo-tools').hidden=!value;
  original=value||'';
  portrait=value||'';
  dropPhoto.hidden=!portrait;
  note.textContent=portrait?'已加入人像，文字可自行填寫。':kind==='player'?'可省略照片，保留姓名、背號與隊徽。':'可上傳半身照，或從全中職啦啦隊名單點選照片。';
}
async function processPhoto(manual=false,reuse=false){
  if(!original)return;
  const id=++photoRequest;
  processing=true;
  note.textContent='正在瀏覽器內去背，首次使用需要下載模型…';
  try{
    const path=!manual && cachePath(), source=original, head=framing.value==='head', trim=+byId('trim').value;
    let result;
    if(path && reuse)try{result=await (await (await caches.open('label-cutouts')).match(path))?.json()}catch{}
    if(!result){
      result=path?await framed(source,head,trim):await removeBackground(source,+byId('bg-strength').value,manual,trim);
      if(path)void storeCut(path,result.url,result.crop);
    }
    if(id!==photoRequest)return;
    portrait=result.url;crop=result.crop||[0,0];
    note.textContent=path&&head?'已裁至頸部，可切換半身或手動修邊。':result.ai?'已完成人像去背，可還原原圖。':'已用背景顏色去背，可調整強度或還原原圖。';
    render();
  }catch{
    if(id===photoRequest)note.textContent='未能可靠區分背景，保留目前影像。可調整純色去背強度或上傳透明 PNG。';
  }finally{if(id===photoRequest)processing=false}
}
framing.onchange=()=>processPhoto(false,true);
byId('trim').onchange=()=>processPhoto();
byId('auto-bg').onclick=()=>processPhoto();
byId('bg-strength').onchange=()=>processPhoto(true);
byId('undo-bg').onclick=()=>{syncPhoto(original);render();note.textContent='已還原原圖。'};
window.setLabelPhoto=value=>{selection++;syncPhoto(value);render();if(value)void processPhoto(false,true)};
const codes={PS:'passion',UG:'uni',RG:'rakuten',FA:'fubon',DB:'dragon',WS:'wing'};
const squad=r=>cheerTeams.find(x=>x.id==='cheer-'+codes[r[1]]);
const picker=byId('girl-list'), search=byId('girl-find');
let rows=[], active='';
const key=r=>[r[0],r[1],r[3]].join('|');
function options(){
  const query=search.value.trim().toLowerCase();
  picker.replaceChildren(new Option('選擇女孩與年份',''));
  for(const r of rows){
    const group=squad(r);
    if(!group)continue;
    const label=r[3]+(String(r[2]??'')?' #'+r[2]:'')+' · '+r[0]+' '+group.label;
    if(label.toLowerCase().includes(query))picker.add(new Option(label,key(r)));
  }
  picker.value=active;
  if(picker.selectedIndex<0)picker.selectedIndex=0;
}
search.oninput=options;
async function getData(file){
  const res=await fetch('/cheer-girls/'+file+'.json',{signal:AbortSignal.timeout(12000)});
  if(!res.ok)throw Error();
  return res.json();
}
getData('data').then(d=>{rows=d.people.flatMap(p=>p.r).sort((a,b)=>b[0]-a[0]||a[3].localeCompare(b[3],'zh-TW'));options()})
.catch(()=>picker.replaceChildren(new Option('暫時無法讀取名單，可手動編輯','')));
picker.onchange=()=>{const r=rows.find(r=>key(r)===picker.value);if(r)window.setLabelGirl(r)};
window.setLabelGirl=async(r,photo)=>{
  const group=squad(r);
  if(!group)return;
  switchKind('cheer');
  const id=++selection;
  active=key(r);search.value='';options();
  syncPhoto('');
  nameField.value=r[3];jersey.value=r[2]??'';yearField.value=r[0];
  teamField.value=teams.find(t=>t.id===group.club).text;
  teamImages.restore(group.club,'');
  const menu=byId('cheer-preset');
  menu.value=group.id;menu.dispatchEvent(new Event('change'));
  cheerField.value=group.name;byId('badge').value='team';
  render();
  if(!photo){
    note.textContent='正在讀取該年度照片…';
    processing=true;
    try{const raw=(await getData('half'+String(r[0]).slice(-2)+r[1]).catch(()=>getData('portraits'+String(r[0]).slice(-2))))[key(r)];
      if(raw&&/^[A-Za-z0-9+/=]+$/.test(raw))photo='data:image/webp;base64,'+raw;
    }catch{}
  }
  if(selection!==id)return;
  window.setLabelPhoto(photo||'');
  if(!photo)note.textContent='已帶入名單資料，該年度照片未取得，可自行上傳。';
};
dropPhoto.onclick=()=>window.setLabelPhoto('');
document.getElementById('portrait').onchange=async e=>{
  const file=e.target.files[0];
  if(!file)return;
  e.target.value='';
  selection++; processing=false;
  const id=++photoRequest;
  try{
    const img=await createImageBitmap(file);
    const c=document.createElement('canvas');
    const scale=Math.min(1,480/Math.max(img.width,img.height));
    c.width=Math.max(1,Math.round(img.width*scale));
    c.height=Math.max(1,Math.round(img.height*scale));
    c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    img.close();
    if(id===photoRequest)window.setLabelPhoto(c.toDataURL('image/webp',.94));
  }catch{if(id===photoRequest)note.textContent='無法讀取，請改選 PNG、JPEG 或 WebP。'}
};
function readState() {
  const team = teamImages.state();
  const brand = brandImages.state();
  return {
    kind,active,resumePhoto:processing,frame:framing.value,crop,original, jersey:jersey.value.trim(), portrait, name: nameField.value.trim(),
    team: teamField.value.trim(),
    source: sourceField.value.trim(),
    cheer: cheerField.value.trim(),
    year: yearField.value.trim(),
    teamPreset: team.preset, colorClub: team.colorClub,
    teamCustom: team.custom,
    brandPreset: brand.preset,
    brandCustom: brand.custom,
    ...cheerChoice.state(),
    theme: palette.querySelector(':checked').value,
    size: sizePicker.querySelector(':checked').value
  };
}

function labelData(state, teamImage, brandImage) {
  const { name, team, source, cheer, year, theme, badge, cheerLogo } = state;
  return {
    name, team, source, cheer, year, theme, colorClub: clubHint(state),
    kind:state.kind||((state.cheer||state.cheerLogo)?'cheer':'player'),crop:state.crop, frame:state.frame, original:state.original, jersey:state.jersey, portrait: state.portrait, logo: badge === 'cheer' ? '' : teamImage,
    cheerLogo: badge === 'team' ? '' : cheerLogo,
    brandLogo: brandImage,
    brandId: !state.brandCustom && brandImage ? state.brandPreset : ''
  };
}

const currentData = () => ({ ...labelData(readState(), teamImages.image(), brandImages.image()), size: readState().size });

async function stateLabel(state) {
  const [teamImage, brandImage] = await Promise.all([
    state.teamCustom || (state.teamPreset && presetData(state.teamPreset)),
    state.brandCustom || (state.brandPreset && presetData(state.brandPreset))
  ]);
  return labelData(state, teamImage, brandImage);
}

const drawState = async state => makeLabel(await stateLabel(state));

// 標籤內容的代碼：印出來一樣的標籤，不管從哪個選單選的，代碼都相同。
function contentKey(label, size) {
  const { size: listSize, ...content } = toItem(label);
  let a = 0x9e3779b9;
  let b = 0x41c6ce57;
  for (const char of JSON.stringify([content, size || listSize])) {
    a = Math.imul(a ^ char.charCodeAt(0), 2654435761);
    b = Math.imul(b ^ char.charCodeAt(0), 1597334677);
  }
  return `${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`;
}

// A4 清單存的是成品資料，換回編輯器看得懂的狀態：圖片當成自訂圖，內建商家圖保留選項。
function listed(item) {
  return {
    kind:item.kind,crop:item.crop, frame:item.frame, original:item.original, jersey:item.jersey, portrait: item.portrait, name: item.name, team: item.team, source: item.source, cheer: item.cheer, year: item.year,
    teamPreset: '', teamCustom: item.logo, colorClub: item.colorClub,
    brandPreset: item.brandId, brandCustom: item.brandId ? '' : item.brandLogo,
    cheerId: '', cheerLogo: item.cheerLogo,
    badge: !item.cheerLogo ? 'team' : item.logo ? 'both' : 'cheer',
    theme: item.theme, size: item.size
  };
}

const recordItems = (items, format) => remember.add(items.map(item => ({ plain: true, state: listed(item), format, key: contentKey(item) })));

function restoreState(state, switching=false) {
  const next=state.kind||((state.cheer||state.cheerLogo||state.cheerId)?'cheer':'player');
  if(!switching && next!==kind)drafts.set(kind,readState());
  showKind(next);
  selection++;active=state.active||'';search.value='';options();
  syncPhoto(state.portrait);
  original=state.original||portrait;crop=state.crop||[0,0];frameControls(original,state.frame||'half');
  jersey.value=state.jersey??'';
  nameField.value = state.name;
  teamField.value = state.team;
  sourceField.value = state.source;
  cheerField.value = state.cheer;
  yearField.value = state.year;
  for (const input of palette.querySelectorAll('input')) input.checked = input.value === state.theme;
  for (const input of sizePicker.querySelectorAll('input')) input.checked = input.value === getSize(state.size).id;
  teamImages.restore(state.teamPreset, state.teamCustom, state.colorClub);
  brandImages.restore(state.brandPreset, state.brandCustom);
  cheerChoice.restore(state);
  showSize();
  render();
  if(switching){status.textContent='';return}
  status.textContent = '已載入這筆紀錄，可以繼續編輯。';
  const workspace = document.querySelector('.workspace');
  workspace.classList.add('reopened');
  workspace.scrollIntoView({ block: 'start' });
}

function setupImageChoice(key, inputId, catalog, field, defaultText, kind) {
  const menu = document.getElementById(`${key}-preset`);
  const input = document.getElementById(inputId);
  const link = document.getElementById(`${key}-link`);
  const groups = new Map();
  const entries = new Map();
  let presetImage = '';
  let customImage = '';
  let customId = '';
  const current = document.getElementById(`${inputId}-current`);
  const find = document.getElementById(`${key}-find`);
  const found = document.getElementById(`${key}-found`);
  const hidden = catalog.map(item => item.shared).filter(Boolean);
  let preset = '';
  let colorClub = '';
  let waiting = '';
  let drawn = '';
  let presetRequest = 0;
  let uploadRequest = 0;
  let lastDefault = '';

  for (const item of catalog) {
    if (!groups.has(item.group)) {
      const group = document.createElement('optgroup');
      group.label = item.group;
      groups.set(item.group, group);
      menu.append(group);
    }
    const option = new Option(item.label, item.id);
    groups.get(item.group).append(option);
    entries.set(item.id, item);
  }

  // 從選單選的就直接用在標籤上，換掉原本上傳的圖。
  menu.addEventListener('change', () => {
    const value = menu.value;
    colorClub = '';
    uploadRequest++;
    input.value = '';
    waiting = '';
    if (value && !entries.has(value)) return void chooseUploaded(value);
    preset = value;
    setCustom('');
    void choosePreset(true);
  });

  // 內建項目後面接著列出上傳的圖。名稱只當文字放進選項。
  function drawUploaded() {
    const all = pictures.options(kind, hidden);
    const note = pictures.state();
    const word = find.value.trim().toLowerCase();
    const using = waiting || (customImage && pictures.keyOf(customImage, customId));
    const shown = word ? all.filter(item => item.key === using || item.name.toLowerCase().includes(word)) : all;
    find.hidden = all.length < 13 && !word;
    found.textContent = word ? `找到 ${all.filter(item => item.name.toLowerCase().includes(word)).length} 張，請打開上方選單選。` : '';
    const next = JSON.stringify([shown, note]);
    if (next !== drawn) {
      drawn = next;
      menu.querySelectorAll('[data-uploaded]').forEach(element => element.remove());
      const uploaded = new Map();
      for (const item of shown) {
        if (!uploaded.has(item.group)) {
          const group = document.createElement('optgroup');
          group.label = item.group;
          group.dataset.uploaded = '';
          uploaded.set(item.group, group);
          menu.append(group);
        }
        uploaded.get(item.group).append(new Option(item.name, item.key));
      }
      if (note) {
        const option = new Option(note, 'note');
        option.disabled = true;
        option.dataset.uploaded = '';
        menu.append(option);
      }
    }
    showChoice(using);
  }

  function showChoice(using = waiting || (customImage && pictures.keyOf(customImage, customId))) {
    menu.value = using || (customImage ? '' : preset);
    if (menu.selectedIndex < 0) menu.value = '';
  }

  function fill(text) {
    const next = text.slice(0, field.maxLength);
    if (!field.value.trim() || field.value === lastDefault) field.value = next;
    lastDefault = next;
  }

  async function chooseUploaded(value) {
    const request = uploadRequest;
    const text = pictures.options(kind).find(item => item.key === value)?.text || '';
    presetRequest++;
    presetImage = '';
    preset = '';
    link.hidden = true;
    waiting = value;
    setCustom('');
    fill(text.length <= field.maxLength ? text : '');
    status.textContent = '圖片載入中，請稍候。';
    render();
    pendingImages++;
    try {
      const record = await pictures.take(value);
      if (request !== uploadRequest) return;
      waiting = '';
      setCustom(record.image, record.id);
      status.textContent = '';
      render();
    } catch (error) {
      if (request !== uploadRequest) return;
      waiting = '';
      showChoice();
      status.textContent = error.message;
    } finally {
      pendingImages--;
    }
  }

  find.addEventListener('input', drawUploaded);

  async function choosePreset(fillText) {
    const request = ++presetRequest;
    const entry = entries.get(preset);
    link.hidden = !entry?.source;
    if (entry?.source) link.href = entry.source;
    presetImage = '';
    const nextDefault = entry ? (entry.text ?? defaultText ?? entry.label) : '';
    if (fillText) fill(nextDefault);
    else lastDefault = nextDefault;
    status.textContent = '';
    render();
    if (!entry) return;
    pendingImages++;
    try {
      const data = await presetData(entry.id);
      if (request !== presetRequest) return;
      presetImage = data;
      render();
    } catch {
      if (request === presetRequest) status.textContent = '無法載入圖庫圖片，請重選或上傳圖檔。';
    } finally {
      pendingImages--;
    }
  }

  input.addEventListener('change', async () => {
    const request = ++uploadRequest;
    const file = input.files[0];
    waiting = '';
    setCustom('');
    status.textContent = '';
    render();
    if (!file) return;
    pendingImages++;
    current.hidden = false;
    current.textContent = '圖片去背中，請稍候。';
    try {
      const record = await pictures.add(file, kind);
      if (request !== uploadRequest) return;
      setCustom(record.image, record.id);
      render();
    } catch (error) {
      if (request !== uploadRequest) return;
      input.value = '';
      current.textContent = error.message;
      status.textContent = error.message;
    } finally {
      pendingImages--;
    }
  });

  function setCustom(image, id = '') {
    customImage = image;
    customId = id;
    pictures.showCurrent(current, image, id, () => {
      uploadRequest++;
      input.value = '';
      setCustom('');
      render();
    });
    showChoice();
  }

  // 調整去背後，正在編輯的標籤同步換圖；改名與刪除只更新說明。
  pictures.watch(record => {
    if (customImage) {
      if (record && record.id === customId) {
        customImage = record.image;
        render();
      }
      setCustom(customImage, pictures.get(customId) ? customId : '');
    }
    drawUploaded();
  });
  drawUploaded();

  return {
    image: () => customImage || presetImage,
    state: () => ({ preset, custom: customImage, colorClub }),
    select(id) {
      colorClub = '';
      preset = id;
      showChoice();
      void choosePreset(true);
    },
    use(record) {
      uploadRequest++;
      waiting = '';
      input.value = '';
      setCustom(record.image, record.id);
      status.textContent = '';
      render();
    },
    restore(id, custom, hint = '') {
      colorClub = hint;
      uploadRequest++;
      input.value = '';
      waiting = '';
      preset = entries.has(id) ? id : '';
      setCustom(custom, pictures.list().find(record => record.image === custom)?.id);
      void choosePreset(false);
    },
    clear() {
      colorClub = '';
      uploadRequest++;
      waiting = '';
      input.value = '';
      setCustom('');
    }
  };
}

const presets = new Map();

// 圖庫圖片只載入一次，編輯器與紀錄預覽共用。失敗不留快取，下次會重試。
function presetData(id) {
  if (!presets.has(id)) {
    const loading = (async () => {
      const response = await fetch(`assets/${id}.webp?v=1.3.2`, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error('Image unavailable');
      return imageData(await response.blob());
    })();
    loading.catch(() => presets.delete(id));
    presets.set(id, loading);
  }
  return presets.get(id);
}

async function imageData(file) {
  const bitmap = await createImageBitmap(file);
  try {
    const ratio = Math.min(1, 600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } finally {
    bitmap.close();
  }
}

function render() {
  const data = currentData();
  const colors = teamColors(data);
  palette.style.setProperty('--club-accent', colors.accent);
  palette.style.setProperty('--club-face', colors.bottom);
  palette.style.setProperty('--club-ink', colors.ink);
  const tone = byId('club-tone');
  if (tone.textContent !== colors.title) tone.textContent = colors.title;
  preview.innerHTML = makeLabel(data);
}

function showSize() {
  const size = getSize(sizePicker.querySelector(':checked').value);
  document.getElementById('size-caption').textContent = `${size.width} × ${size.height} mm`;
  document.getElementById('batch-add').textContent = `＋ 加入 A4 清單（${size.label} ${size.width} × ${size.height} mm）`;
  document.getElementById('size-detail').textContent = `${size.label}：${describe(size)}。`
    + (size.id === 'xs' ? '列印後隊名與應援團名會很小，建議先試印。' : '');
}

async function loadThemes() {
  if (!GAS_URL) return;
  try {
    const response = await fetch(GAS_URL, { credentials: 'omit', signal: AbortSignal.timeout(8000) });
    if (!response.ok) return;
    const settings = await response.json();
    if (!settings.ok || !Array.isArray(settings.themes)) return;
    for (const item of settings.themes) {
      const label = [...palette.querySelectorAll('b')].find(element => element.dataset.theme === item.id);
      if (label && typeof item.title === 'string' && item.title.trim()) label.textContent = item.title;
    }
    palette.dataset.source = 'sheets';
  } catch {
    // Local defaults stay available when Google Sheets cannot be reached.
  }
}

async function rasterize(svg, size) {
  const { width, height } = pixels(size);
  const source = pixelSvg(svg, size);
  const url = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').drawImage(image, 0, 0, width, height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function download(blob, type, size) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `signature-label-${size.width}x${size.height}.${type}`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

async function exportState(state, type, button) {
  const size = getSize(state.size);
  button.disabled = true;
  status.textContent = '';
  try {
    const svg = await drawState(state);
    let output;
    if (type === 'svg') {
      output = new Blob([sizeSvg(svg, size)], { type: 'image/svg+xml;charset=utf-8' });
    } else {
      const canvas = await rasterize(svg, size);
      output = type === 'png' ? await makePng(canvas) : await makePdf(canvas, size);
    }
    download(output, type, size);
    status.textContent = `${type.toUpperCase()} 已產生（${size.label} ${size.width} × ${size.height} mm）。`;
    return true;
  } catch (error) {
    console.error(error);
    status.textContent = '匯出失敗，請重新下載。';
    return false;
  } finally {
    button.disabled = false;
  }
}

async function exportLabel(event) {
  const button = event.currentTarget;
  const type = button.dataset.export;
  if (pendingImages || processing) {
    status.textContent = '圖片載入中，請稍候再下載。';
    return;
  }
  const state = readState();
  if (!await exportState(state, type, button)) return;
  await remember.add([{ state, format: type, key: contentKey(await stateLabel(state), state.size) }]);
}

fields.forEach(field => field.addEventListener('input', render));
palette.addEventListener('change', render);
sizePicker.addEventListener('change', showSize);
document.getElementById('clear-images').addEventListener('click', () => {
  teamImages.clear();
  brandImages.clear();
  status.textContent = '';
  render();
});
document.querySelectorAll('[data-export]').forEach(button => button.addEventListener('click', exportLabel));
const remember = setupHistory({ restore: restoreState, download: exportState });
const list = setupBatch(currentData, pictures, {
  isLoading: () => processing || pendingImages > 0,
  onAdd: item => remember.add([{ state: readState(), format: 'a4', key: contentKey(item) }]),
  onPrint: (items, format) => recordItems(items, `a4-${format}`)
});
void bringOldList();

// 之前加入 A4 清單的標籤沒有留下紀錄：第一次開啟新版且紀錄是空的時，補上清單最後 20 張。
async function bringOldList() {
  const done = 'signature-label-history-from-list';
  try {
    if (localStorage.getItem(done)) return;
    await remember.ready;
    if (!remember.count() && list.length) await recordItems(list, 'a4-before');
    localStorage.setItem(done, 'yes');
  } catch (error) {
    console.error(error);
  }
}
showKind(kind);
syncPhoto('');
showSize();
render();
void loadThemes();


// 修邊只修改透明度，補回時使用原照。
{
 const dialog=byId('retouch'),c=byId('brush'),ctx=c.getContext('2d',{willReadFrequently:true});
 const undo=[];let restore=false,prev=null,src,id;
 function mode(on){
   restore=on;byId('rub').textContent=on?'擦除':'✓ 擦除';byId('paint').textContent=on?'✓ 補回':'補回';
 }
 byId('touchup').onclick=async()=>{
   if(processing){note.textContent='請等照片處理完再修邊。';return}
   id=photoRequest;
   const pic=new Image();src=new Image();src.src=original;pic.src=portrait;
   await Promise.all([pic.decode(),src.decode()]);
   if(id!==photoRequest)return;
   c.width=pic.naturalWidth;c.height=pic.naturalHeight;
   c.style.width=Math.min(390,innerWidth*.8,innerHeight*.48*c.width/c.height)+'px';
   ctx.drawImage(pic,0,0);undo.length=0;prev=null;mode(false);dialog.showModal();
 };
 function draw(e){
   const box=c.getBoundingClientRect(),x=(e.clientX-box.left)*c.width/box.width,y=(e.clientY-box.top)*c.height/box.height;
   const r=Math.max(.7,+byId('pen').value*c.width/200);
   const steps=prev?Math.ceil(Math.hypot(x-prev.x,y-prev.y)/(r*.5))+1:1;
   ctx.save();ctx.beginPath();
   for(let i=1;i<=steps;i++){
     const a=prev?prev.x+(x-prev.x)*i/steps:x,b=prev?prev.y+(y-prev.y)*i/steps:y;
     ctx.moveTo(a+r,b);ctx.arc(a,b,r,0,Math.PI*2);
   }
   ctx.clip();ctx.clearRect(0,0,c.width,c.height);
   if(restore)ctx.drawImage(src,-crop[0],-crop[1]);
   ctx.restore();prev={x,y};
 }
 c.onpointerdown=e=>{
   if(!e.isPrimary)return;
   c.setPointerCapture(e.pointerId);
   undo.push(ctx.getImageData(0,0,c.width,c.height));if(undo.length>16)undo.shift();prev=null;draw(e);
 };
 c.onpointermove=e=>{if(prev&&c.hasPointerCapture(e.pointerId))draw(e)};
 c.onlostpointercapture=()=>{prev=null};
 byId('rub').onclick=()=>mode(false);byId('paint').onclick=()=>mode(true);
 byId('backstep').onclick=()=>{if(undo.length)ctx.putImageData(undo.pop(),0,0)};
 byId('cancel-edit').onclick=()=>dialog.close();
 byId('save-edit').onclick=()=>{
   if(id===photoRequest){portrait=c.toDataURL('image/png');void storeCut(cachePath(),portrait,crop);render();note.textContent='已套用修邊。重新去背將從原圖開始。'}
   dialog.close();
 };
}

byId('save-portrait').onclick=()=>{
  if(processing){note.textContent='請等人像處理完成。';return}
  if(!portrait.startsWith('data:image/png;base64,')){
    note.textContent='請先完成人像去背，再下載透明 PNG。';return;
  }
  const link=document.createElement('a');
  link.href=portrait;
  link.download=[yearField.value,nameField.value,framing.value==='head'?'頭像':'人像']
    .filter(Boolean).join('_').replace(/[^\p{L}\p{N}_-]/gu,'_')+'.png';
  link.click();
};
