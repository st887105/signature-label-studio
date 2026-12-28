const history = 'https://www.sportsv.net/articles/12777';
const earlierTeams = 'https://www.sportsv.net/articles/12243';
const archive = 'https://www.ptt.cc/bbs/Baseball/M.1704349131.A.DFA.html';

const activeTeams = [
  ['lions', '統一 7-ELEVEn 獅', '統一獅', 'https://www.thesportsdb.com/team/144301-Uni-President-Lions'],
  ['brothers', '中信兄弟', '中信兄弟', 'https://www.thesportsdb.com/team/144298-CTBC-Brothers'],
  ['guardians', '富邦悍將', '富邦悍將', 'https://stats.cpbl.com.tw/schedule'],
  ['monkeys', '樂天桃猿', '樂天桃猿', archive],
  ['dragons', '味全龍', '味全龍', archive],
  ['hawks', '台鋼雄鷹', '台鋼雄鷹', 'https://cpblstats.com/tsg-hawks-unveil-team-logo/']
];

const historicalTeams = [
  ['old-lions', '統一獅（1990 年版）', '統一獅', earlierTeams],
  ['old-dragons', '味全龍（1994–1999 年版）', '味全龍', history],
  ['elephants', '兄弟象', '兄弟象', archive],
  ['tigers', '三商虎', '三商虎', history],
  ['bears', '俊國熊', '俊國熊', earlierTeams],
  ['eagles', '時報鷹', '時報鷹', history],
  ['sinon-bears', '興農熊', '興農熊', earlierTeams],
  ['bulls', '興農牛（2005–2012 年版）', '興農牛', earlierTeams],
  ['whales-early', '和信鯨／早期中信鯨', '和信鯨', history],
  ['whales-late', '中信鯨（2005–2008 年版）', '中信鯨', history],
  ['suns', '那魯灣太陽／誠泰太陽', '誠泰太陽', history],
  ['agan', '第一金剛', '第一金剛', earlierTeams],
  ['lanew', 'La New 熊（2006–2010 年版）', 'La New 熊', earlierTeams],
  ['cobras', '誠泰 COBRAS', '誠泰 COBRAS', history],
  ['dmedia', '米迪亞暴龍', '米迪亞暴龍', history],
  ['lamigo', 'Lamigo 桃猿', 'Lamigo 桃猿', earlierTeams],
  ['rhinos', '義大犀牛', '義大犀牛', earlierTeams]
];

function groupTeams(entries, group) {
  return entries.map(([id, label, text, source]) => ({ id, label, text, source, group }));
}

export const teams = [
  ...groupTeams(activeTeams, '中職現役六隊'),
  ...groupTeams(historicalTeams, '中職歷史隊徽')
];

// 應援團名稱與所屬球隊依據：https://www.thenewslens.com/article/249316
// 應援團隊徽沒有內建圖檔，由使用者在網站上自行加入。
const cheerSquads = [
  ['cheer-passion', 'Passion Sisters', 'brothers', 'Passion Sisters（中信兄弟）', '中職現役應援團'],
  ['cheer-uni', 'Uni-Girls', 'lions', 'Uni-Girls（統一獅）', '中職現役應援團'],
  ['cheer-rakuten', '樂天女孩', 'monkeys', '樂天女孩 Rakuten Girls（樂天桃猿）', '中職現役應援團'],
  ['cheer-fubon', 'Fubon Angels', 'guardians', 'Fubon Angels（富邦悍將）', '中職現役應援團'],
  ['cheer-dragon', 'Dragon Beauties', 'dragons', 'Dragon Beauties（味全龍）', '中職現役應援團'],
  ['cheer-wing', 'Wing Stars', 'hawks', 'Wing Stars（台鋼雄鷹）', '中職現役應援團'],
  ['cheer-lanew', 'La New Girls', 'lanew', 'La New Girls（La New 熊）', '歷史應援團'],
  ['cheer-lami', 'LamiGirls', 'lamigo', 'LamiGirls（Lamigo 桃猿）', '歷史應援團'],
  ['cheer-rhinos', '犀睛女孩', 'rhinos', '犀睛女孩（義大犀牛）', '歷史應援團'],
  ['cheer-elephants', '象漾女孩', 'elephants', '象漾女孩（兄弟象）', '歷史應援團']
];

export const cheerTeams = cheerSquads.map(([id, name, club, label, group]) => ({ id, name, club, label, group }));

export const brands = [
  // 心碎小狗：圖檔由網站主人提供，已去背。選了會帶出名稱。shared 是共用圖庫裡的同一張，選單不重複列出。
  { id: 'heartbreak-dog', label: '心碎小狗', text: '心碎小狗', group: '圖案', shared: 'P55e3997626ff4dfb' },
  {
    id: 'stancave', label: 'STANCAVE', group: '一日店長商家',
    source: 'https://www.dreammall.com.tw/brand/p/Mu0KY8OpjW07F3SX'
  },
  {
    id: 'familymart', label: '全家便利商店', group: '一日店長商家',
    source: 'https://www.family.com.tw/Marketing/'
  }
];
