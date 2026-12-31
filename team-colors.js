import { teams, cheerTeams } from './catalog.js?v=1.10.0';

// 外框用隊色，文字與緞帶另選深色。底色只混入少量隊色。
const yellow = ['兄弟黃', '#ffcf27', '#162f50', '#264264'];
const orange = ['統一橘', '#fa832b', '#472716', '#953c12'];
const red = ['味全紅', '#e83840', '#551927', '#a01f2b'];
const colors = {
  brothers: yellow, elephants: yellow,
  lions: orange, 'old-lions': orange,
  guardians: ['富邦藍', '#328ad9', '#102e54', '#16538e'],
  monkeys: ['樂天酒紅', '#a42655', '#51152e', '#811839'],
  dragons: red, 'old-dragons': red,
  hawks: ['台鋼綠', '#129873', '#093b32', '#09614c'],
  tigers: ['三商藍', '#3976bc', '#122d4a', '#21487b'],
  bears: ['俊國綠', '#55924b', '#173d24', '#31592d'],
  eagles: ['時報鷹黑', '#435062', '#1a222d', '#313947'],
  'sinon-bears': ['興農綠', '#5e9f4a', '#1b3720', '#315a24'],
  bulls: ['興農綠', '#469954', '#173821', '#245e30'],
  'whales-early': ['和信藍', '#37a4c5', '#133851', '#16566b'],
  'whales-late': ['中信鯨藍', '#286eb5', '#153250', '#204d83'],
  suns: ['太陽橘', '#f59332', '#4b2816', '#8d3815'],
  agan: ['第一金藍', '#2976ad', '#15324b', '#164870'],
  lanew: ['La New 綠', '#44a174', '#153d33', '#215b46'],
  cobras: ['誠泰橘', '#ed7127', '#3d2823', '#883810'],
  dmedia: ['米迪亞紅', '#dc4d42', '#481f1b', '#902722'],
  lamigo: ['Lamigo 藍', '#375ca3', '#1b294a', '#2a4277'],
  rhinos: ['義大紫', '#9062bc', '#352149', '#593678']
};

const aliases = {
  brothers: ['兄弟', '中信', '中信兄弟象', '中信兄弟隊', 'CTBC Brothers', 'Brothers', 'PS'],
  elephants: ['象', '象隊', '兄弟象隊', '黃衫軍', 'Brothers Elephants'],
  lions: ['統一','獅','獅隊','統一7-11獅','Uni-Lions','UG'],
  guardians: ['富邦','悍將','邦邦','Fubon Guardians','FA'],
  monkeys: ['樂天','桃猿','猿','猿隊','Rakuten','Rakuten Monkeys','Rakuten Girls','RG'],
  dragons: ['味全','龍','龍隊','Wei Chuan Dragons','小龍女','DB'],
  hawks: ['台鋼','台鋼雄鷹隊','雄鷹','鷹','鷹隊','TSG Hawks','WS'],
  lamigo: ['Lamigo'], rhinos: ['義大','犀牛'], bulls: ['興農','牛'],
  tigers: ['三商','虎'], lanew: ['La New']
};
const key = value => String(value || '').normalize('NFKC').toLowerCase()
  .replace(/臺/g,'台').replace(/[\s.·_\-/()]+/g,'');
const names = new Map();
for (const { id, label, text } of teams) {
  for (const alias of [id, label, text, ...(aliases[id] || [])]) {
    if (!names.has(key(alias))) names.set(key(alias), id);
  }
}
for (const { id, name, club, label } of cheerTeams) {
  for (const alias of [id, name, label]) names.set(key(alias), club);
}

// 清空隊名只印隊徽時，也要能在 A4、備份及歷史紀錄中還原顏色。
export function clubHint(data) {
  return names.get(key(data.teamPreset)) || names.get(key(data.cheerId))
    || names.get(key(data.colorClub)) || '';
}
function tint(hex, weight) {
  return '#' + hex.slice(1).match(/../g).map(pair =>
    Math.round(255 + (parseInt(pair, 16) - 255) * weight).toString(16).padStart(2,'0')
  ).join('');
}
export function teamColors(data) {
  const id = names.get(key(data.team)) || clubHint(data) || names.get(key(data.cheer));
  const [title, accent, ink, outline] = colors[id] || ['中性灰', '#929dab', '#253447', '#394b5e'];
  return {
    title, accent, ink, outline, top: tint(accent, .045), bottom: tint(accent, .20),
    divider: tint(outline, .48), inner: tint(outline, .68)
  };
}
