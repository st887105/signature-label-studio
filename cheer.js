import { cheerTeams, teams } from './catalog.js?v=1.10.0';
import { newId, readAll, remove, save } from './store.js?v=1.11.0';

const OWN_GROUP = '我新增的';
const el = id => document.getElementById(id);

// 應援團選單、新增／修改面板與隊徽。teamChoice 是上方的球隊隊徽選單。
export function setupCheer({ field, teamChoice, pictures, onChange, onLoading }) {
  const menu = el('cheer-preset');
  const panel = el('cheer-panel');
  const nameInput = el('cheer-name');
  const fileInput = el('cheer-logo');
  const clubMenu = el('cheer-club');
  const thumb = el('cheer-thumb');
  const library = el('cheer-picture');
  const message = el('cheer-message');
  const badge = el('badge');
  let saved = [];
  let logo = '';
  let lastDefault = '';
  let autoClub = '';
  let editing = null;
  let draftLogo = '';
  let draftPicture = '';
  let fileRequest = 0;
  let loading = false;
  let logoRequest = 0;
  let drawn = '';

  for (const team of teams) clubMenu.add(new Option(team.label, team.id));

  function entries() {
    const own = new Map(saved.map(record => [record.id, record]));
    const builtIn = cheerTeams.map(item => ({ ...item, ...own.get(item.id), group: item.group, builtIn: true }));
    const ids = new Set(cheerTeams.map(item => item.id));
    const added = saved.filter(record => !ids.has(record.id)).sort((a, b) => a.at - b.at)
      .map(record => ({ ...record, label: record.name, group: OWN_GROUP }));
    // 大家上傳的應援團圖也列進選單。這台裝置已經存成一團的不重複列。
    const known = new Set(saved.map(record => record.id));
    const uploaded = pictures.options('應援團').filter(item => item.group === '上傳的應援團圖' && !known.has(item.key)
      && !saved.some(record => record.logo && pictures.keyOf(record.logo) === item.key))
      .map(item => ({ id: item.key, name: item.text.length <= field.maxLength ? item.text : '', label: item.name, club: '', group: item.group, remote: true }));
    return [...builtIn, ...added, ...uploaded];
  }

  const clubName = id => teams.find(team => team.id === id)?.text;
  const selected = () => entries().find(item => item.id === menu.value);

  function drawMenu(value = menu.value) {
    drawn = JSON.stringify(entries().map(item => [item.id, item.label]));
    menu.querySelectorAll('optgroup').forEach(group => group.remove());
    const groups = new Map();
    for (const item of entries()) {
      if (!groups.has(item.group)) {
        const group = document.createElement('optgroup');
        group.label = item.group;
        groups.set(item.group, group);
        menu.append(group);
      }
      groups.get(item.group).append(new Option(item.logo ? `${item.label}（有隊徽）` : item.label, item.id));
    }
    menu.value = value;
    if (menu.selectedIndex < 0) menu.value = '';
    drawState();
  }

  function drawState() {
    const item = selected();
    el('cheer-edit').hidden = !item || Boolean(item.remote);
    el('cheer-edit').textContent = item?.logo ? '修改這一團' : '加上這一團的隊徽';
    el('badge-choice').hidden = !logo;
  }

  async function apply(item) {
    const request = ++logoRequest;
    if (item?.name) field.value = item.name;
    else if (field.value === lastDefault) field.value = '';
    lastDefault = item?.name || '';
    logo = item?.logo || '';
    badge.value = 'cheer';
    // 一併帶入所屬球隊的隊徽。已選同一隊的其他年代隊徽，或已上傳自訂隊徽時不更動。
    const { preset, custom } = teamChoice.state();
    const club = item?.club || '';
    if (!custom && (club ? clubName(club) !== clubName(preset) : preset === autoClub)) {
      if (club !== preset) teamChoice.select(club);
      autoClub = club;
    }
    drawState();
    onChange();
    if (!item?.remote) return;
    onLoading(1);
    message.textContent = '圖片載入中，請稍候。';
    try {
      const { image } = await pictures.take(item.id);
      if (request !== logoRequest) return;
      logo = image;
      message.textContent = '';
      drawState();
      onChange();
    } catch (error) {
      if (request === logoRequest) message.textContent = error.message;
    } finally {
      onLoading(-1);
    }
  }

  function drawThumb() {
    thumb.hidden = !draftLogo;
    if (draftLogo) thumb.src = draftLogo;
    else thumb.removeAttribute('src');
    el('cheer-logo-clear').hidden = !draftLogo;
    el('cheer-logo-adjust').hidden = !draftLogo || !pictures.get(draftPicture);
    library.value = draftPicture;
    if (library.selectedIndex < 0) library.value = '';
  }

  function drawLibrary() {
    library.replaceChildren(new Option('不使用', ''), ...pictures.list().map(record => new Option(record.name, record.id)));
    const others = pictures.sharedList();
    if (others.length) {
      const group = document.createElement('optgroup');
      group.label = '共用圖庫';
      group.append(...others.map(item => new Option(item.name, `shared:${item.id}`)));
      library.append(group);
    }
    el('cheer-library').hidden = !pictures.list().length && !others.length;
    drawThumb();
  }

  function usePicture(record) {
    draftPicture = record.id;
    draftLogo = record.image;
    drawThumb();
  }

  function openPanel(item) {
    editing = item || null;
    fileRequest++;
    loading = false;
    draftLogo = item?.logo || '';
    draftPicture = pictures.list().find(record => record.image === draftLogo)?.id || '';
    nameInput.value = item?.name || '';
    clubMenu.value = item?.club || '';
    fileInput.value = '';
    message.textContent = '';
    el('cheer-panel-title').textContent = item ? `修改「${item.name}」` : '新增應援團';
    const stored = item && saved.some(record => record.id === item.id);
    el('cheer-remove').hidden = !stored;
    el('cheer-remove').textContent = item?.builtIn ? '恢復預設' : '刪除這一團';
    drawThumb();
    panel.hidden = false;
    (item ? fileInput : nameInput).focus();
  }

  function closePanel() {
    fileRequest++;
    panel.hidden = true;
    editing = null;
  }

  menu.addEventListener('change', () => {
    closePanel();
    message.textContent = '';
    void apply(selected());
  });
  el('cheer-add').addEventListener('click', () => openPanel());
  el('cheer-edit').addEventListener('click', () => openPanel(selected()));
  el('cheer-cancel').addEventListener('click', closePanel);
  el('cheer-logo-clear').addEventListener('click', () => {
    fileRequest++;
    loading = false;
    message.textContent = '';
    draftLogo = '';
    draftPicture = '';
    fileInput.value = '';
    drawThumb();
  });
  badge.addEventListener('change', onChange);

  fileInput.addEventListener('change', async () => {
    const request = ++fileRequest;
    const file = fileInput.files[0];
    if (!file) return;
    loading = true;
    message.textContent = '圖片去背中，請稍候。';
    try {
      const record = await pictures.add(file, '應援團');
      if (request !== fileRequest) return;
      usePicture(record);
      message.textContent = pictures.describe(record);
    } catch (error) {
      if (request !== fileRequest) return;
      fileInput.value = '';
      message.textContent = error.message;
    } finally {
      if (request === fileRequest) loading = false;
    }
  });

  library.addEventListener('change', async () => {
    const request = ++fileRequest;
    loading = false;
    fileInput.value = '';
    message.textContent = '';
    const record = pictures.get(library.value);
    if (record) return usePicture(record);
    if (library.value.startsWith('shared:')) {
      const choice = library.value;
      loading = true;
      message.textContent = '圖片載入中，請稍候。';
      let image = '';
      try { image = await pictures.sharedImage(choice.slice(7)); } catch (error) { console.error(error); }
      if (request !== fileRequest) return;
      loading = false;
      message.textContent = image ? '' : '這張圖沒有載入，請再選一次。';
      if (image) usePicture({ id: choice, image });
      return;
    }
    draftPicture = '';
    draftLogo = '';
    drawThumb();
  });
  el('cheer-logo-adjust').addEventListener('click', () => pictures.adjust(draftPicture));
  pictures.watch(record => {
    if (record && record.id === draftPicture) draftLogo = record.image;
    drawLibrary();
    if (JSON.stringify(entries().map(item => [item.id, item.label])) !== drawn) drawMenu();
  });

  el('cheer-save').addEventListener('click', async () => {
    const name = nameInput.value.trim();
    if (!name) {
      message.textContent = '請填應援團名稱。';
      nameInput.focus();
      return;
    }
    if (loading) return;
    const record = {
      id: editing?.id || newId(), at: editing?.at || Date.now(),
      name, club: clubMenu.value, logo: draftLogo
    };
    saved = [...saved.filter(item => item.id !== record.id), record];
    closePanel();
    drawMenu(record.id);
    void apply(selected());
    try {
      await save('cheer', record);
      message.textContent = `已儲存「${name}」，下次可直接從選單選。`;
    } catch (error) {
      console.error(error);
      message.textContent = `「${name}」這次可以用，但瀏覽器沒有空間或不允許儲存，關閉頁面後會消失。`;
    }
  });

  el('cheer-remove').addEventListener('click', async () => {
    const { id, name, builtIn } = editing;
    if (!confirm(builtIn ? `確定把「${name}」恢復成預設嗎？你加的隊徽會移除。` : `確定刪除「${name}」嗎？`)) return;
    try {
      await remove('cheer', id);
    } catch (error) {
      console.error(error);
    }
    saved = saved.filter(item => item.id !== id);
    closePanel();
    drawMenu();
    void apply(selected());
    message.textContent = builtIn ? '已恢復預設。' : `已刪除「${name}」。`;
  });

  drawMenu();
  readAll('cheer').then(records => {
    const now = new Set(saved.map(record => record.id));
    saved = [...records.filter(record => !now.has(record.id)), ...saved];
    drawMenu();
  }).catch(error => console.error(error));

  return {
    state: () => ({ cheerId: menu.value, cheerLogo: logo, badge: logo ? badge.value : 'team' }),
    restore(state) {
      closePanel();
      logoRequest++;
      message.textContent = '';
      logo = state.cheerLogo;
      badge.value = state.badge;
      drawMenu(state.cheerId);
      lastDefault = selected()?.name || '';
      autoClub = selected()?.club === state.teamPreset ? state.teamPreset : '';
    }
  };
}
