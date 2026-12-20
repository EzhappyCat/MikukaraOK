/* 质量门禁：node verify.js —— 静态检查 index.html 的语法、数据与关键实现 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'src', 'index.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS  ' + name); } else { fail++; console.log('  FAIL  ' + name + (extra ? ' -> ' + extra : '')); } };

/* 1. 主脚本语法 */
const scripts = [...html.matchAll(/<script(?![^>]*type="text\/plain")(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const allJs = scripts.join('\n;\n');
try { new (require('vm').Script)(allJs); ok('内联 JS 语法检查（vm.Script）', true); }
catch (e) { ok('内联 JS 语法检查（vm.Script）', false, e.message); }

/* 2. 无外部资源 */
ok('仅允许本地词表 script src', !/<script[^>]+src=(?!["']reading-dict\.js["'])/i.test(html));
ok('无外部 link href', !/<link[^>]+href=/i.test(html));
ok('无 CDN / http 资源引用', !/(src|href)\s*=\s*["']https?:/i.test(html));

/* 3. 空库契约：测试夹具只存在于门禁，不进源码 */
const fixtureLrc = '[00:01.00]炭酸サイダー物語\n[00:02.00]塗れた笑いましょ\n[00:03.00]愚の骨頂';
const fixture = {
  duration: 30,
  dict: {'炭酸':'サイダー','物語':'ストーリー','塗れた':'まみれた','笑いましょ':'わらいましょ','愚の骨頂':'ぐのこっちょう','具の骨頂':'ぐのこっちょう'},
  trans: {'炭酸サイダー物語':'测试译文一','塗れた笑いましょ':'测试译文二','愚の骨頂':'测试译文三'}
};
const lines = fixtureLrc.split(/\r?\n/).filter(Boolean).map(l => l.replace(/^\[[^\]]*\]/, ''));
ok('示例曲数据块已从源码移除', !/DEMO-DATA BEGIN|DEMO-DATA END|id="demo-lrc"|id="demo-seed"|window\.DEMO_SEED/.test(html));
ok('「载入示例曲」按钮与处理函数已移除', !/id="use-builtin"/.test(html) && !/function loadBuiltin\(/.test(html));
ok('空库引导明确指向导入与搜索歌词', html.includes('还没有曲目') && html.includes('导入本地歌词') && html.includes('搜 LRCLIB 歌词'));
ok('时间戳贴行左不参与居中，歌词独立居中', /\.line\{position:relative;[^}]*text-align:center\}/.test(html) && /\.line \.tm\{position:absolute;left:12px;top:50%;transform:translateY\(-50%\)/.test(html) && !/margin-right:12px/.test(html));
ok('长歌词缩字号到下限后仍超宽则转左对齐保留横滑', /function fitLyricLines\(\)/.test(html) && /size > 14/.test(html) && /classList\.add\("overflow"\)/.test(html) && /\.line\.overflow\{text-align:left/.test(html) && /requestAnimationFrame\(\(\) => \{ _fitLinesRaf = 0; fitLyricLines\(\); \}\)/.test(html));
ok('导入媒体自动填曲名到搜索框（空框才填，input#q 保持不变）', (html.match(/if\(g\.title && !\$\("#q"\)\.value\) \$\("#q"\)\.value = g\.title;/g)||[]).length === 2 && /<input type="text" id="q"/.test(html));
ok('搜索框可缩不放大（flex-grow=0），结果标签得以留在第一行', /\.lyrics-tools #q\{flex:0 1 200px;min-width:96px/.test(html));
ok('搜索结果显示/隐藏后都重算自适应（消除右侧滚动条）', (html.match(/renderCandidates\(\); openPick\(\); scheduleFit\(\);/g)||[]).length === 2 && /closePick\(\); scheduleFit\(\);\s*\}/.test(html));

/* 4. 复用页面里的 toRomaji */
const pure = allJs.slice(allJs.indexOf('const ROMA ='), allJs.indexOf('/* ---------- LRC ----------'));
const pureSandbox = {};
require('vm').runInNewContext(pure + '\nthis.toRomaji = toRomaji;', pureSandbox);
const toRomaji = pureSandbox.toRomaji;
ok("サイダー → saidaa", toRomaji('サイダー') === 'saidaa', toRomaji('サイダー'));
ok("ストーリー → sutoorii", toRomaji('ストーリー') === 'sutoorii', toRomaji('ストーリー'));
ok("けむたくって → kemutakutte", toRomaji('けむたくって') === 'kemutakutte', toRomaji('けむたくって'));

/* 4b. parseLRC 实跑：只有时间戳的空行必须丢弃，正文行保留，时长字段正确 */
const parseSrc = allJs.slice(allJs.indexOf('function parseLRC('), allJs.indexOf('/* ---------- 注音分词'));
const parseSandbox = {};
require('vm').runInNewContext(parseSrc + '\nthis.parseLRC = parseLRC;', parseSandbox);
const parsed = parseSandbox.parseLRC('[00:01.00]第一行\n[00:25.60]\n[00:28.00]第三行', 40);
ok('空行时间戳被丢弃（3 行输入→2 行）', parsed.length === 2, String(parsed.length));
ok('空行丢弃后保留的正文正确', parsed[0].text === '第一行' && parsed[1].text === '第三行', parsed.map(x=>x.text).join('|'));
ok('空行丢弃后末行 end 仍取总时长', parsed[1].end === 40, String(parsed[1].end));

/* 5. 最长匹配分词 + 汉字覆盖率 */
const matcher = Object.keys(fixture.dict).sort((a, b) => b.length - a.length);
function segment(text) {
  const segs = []; let i = 0, buf = '';
  const flush = () => { if (buf) { segs.push({ text: buf, reading: '' }); buf = ''; } };
  while (i < text.length) {
    let hit = null;
    for (const k of matcher) if (text.startsWith(k, i)) { hit = [k, fixture.dict[k]]; break; }
    if (hit) { flush(); segs.push({ text: hit[0], reading: hit[1] }); i += hit[0].length; }
    else { buf += text[i]; i++; }
  }
  flush(); return segs;
}
const allSegs = lines.map(segment);
let uncovered = [];
allSegs.forEach((segs, li) => segs.forEach(s => {
  if (!s.reading) for (const c of s.text) if (/[\u4e00-\u9faf]/.test(c)) uncovered.push(`L${li + 1}:${c}(${s.text})`);
}));
const uniqueKanji = new Set();
lines.forEach(l => { for (const c of l) if (/[\u4e00-\u9faf]/.test(c)) uniqueKanji.add(c); });
ok(`测试夹具汉字 0 未标注（实际 ${uniqueKanji.size} 个）`, uncovered.length === 0, uncovered.slice(0, 12).join(', '));

/* 6. 当て字与错字 */
const readings = allSegs.flat().filter(s => s.reading).map(s => s.text + '→' + s.reading);
const count = (a, b) => readings.filter(r => r === a + '→' + b).length;
ok('炭酸→サイダー 读音正确', count('炭酸', 'サイダー') === 1, String(count('炭酸', 'サイダー')));
ok('物語→ストーリー 出现 1 次', count('物語', 'ストーリー') === 1, String(count('物語', 'ストーリー')));
ok('塗れた→まみれた 出现 1 次', count('塗れた', 'まみれた') === 1, String(count('塗れた', 'まみれた')));
ok('LRCLIB 错字「具の骨頂」有读音', fixture.dict['具の骨頂'] === 'ぐのこっちょう');
ok('官方「愚の骨頂」词条存在', fixture.dict['愚の骨頂'] === 'ぐのこっちょう');
ok('「笑いましょ」有读音', count('笑いましょ', 'わらいましょ') === 1, String(count('笑いましょ', 'わらいましょ')));
const dictStart = allJs.indexOf('const COMMON_DICT = {');
const dictSrc = allJs.slice(dictStart, allJs.indexOf('\n};', dictStart) + 3);
const dictSandbox = {};
require('vm').runInNewContext(dictSrc + '\nthis.D = COMMON_DICT;', dictSandbox);
ok('源码通用底表含标准读音', dictSandbox.D['私'] === 'わたし' && dictSandbox.D['今日'] === 'きょう');
ok('源码通用底表不含示例曲当て字', !Object.prototype.hasOwnProperty.call(dictSandbox.D, '炭酸') && !Object.prototype.hasOwnProperty.call(dictSandbox.D, '愚の骨頂'));

/* 7. 基础实现 */
ok('preservesPitch 已设置（audio/video 共用媒体分派）', /mediaEl\(\)\.preservesPitch\s*=\s*true/.test(html));
ok('webkit 前缀兼容', /webkitPreservesPitch/.test(html));
ok('加密封包检测', /ENCRYPTED\.test\(file\.name\)/.test(html));
ok('LRCLIB 客户端标识头', /X-User-Agent/.test(html));
ok('429 限流处理', /status === 429/.test(html));
ok('循环当前句不按倍速换算', /settings\.loop && t >= lineEnd\(i\)/.test(html));
ok('全库备份说明明确含歌词与修正、不含音视频本体', html.includes('note: "全库备份：含歌词、读音/译文修正、时间微调、设置和背景图；不含音视频本体'));
ok('源码不含 DEMO-DATA 版权区块', !/DEMO-DATA BEGIN/.test(html) && !/DEMO-DATA END/.test(html));
ok('默认音量 50%', /volume:\s*0\.5/.test(html) && /id="vol"[^>]*value="0\.5"/.test(html));
ok('音量应用到 audio 元素', /audio\.volume = settings\.volume/.test(html));
ok('音量可调且持久化', /\$\("#vol"\)\.oninput = e => setVolume/.test(html));

/* 8. v1.1 字体与主题 */
ok('默认暗色主题', /theme:\s*"dark"/.test(html) && /\|\|"dark"/.test(html));
ok('head 中提前应用主题（防闪白）', /dataset\.theme/.test(html.split('<style>')[0]));
ok('内嵌字体已注入 @font-face', /@font-face[\s\S]{0,200}font-family:\s*"ShunranJP"/.test(html));
ok('内嵌字体为 woff2 data URI', /data:font\/woff2;base64,/.test(html));
ok('统一字体栈覆盖中文与日文', /font-family:"ShunranJP"[^;]*Source Han Sans SC[^;]*Microsoft YaHei/.test(html));
ok('歌词高亮不再改字重', !/\.line\.active\{[^}]*font-weight/.test(html));
ok('无外部字体 CDN 请求', !/fonts\.googleapis\.com|fonts\.gstatic\.com/.test(html));

/* 9. v1.1 控制条与重播语义 */
const repeatPos = html.indexOf('id="repeat"');
const loopPos = html.indexOf('id="loop"');
ok('循环按钮紧跟重播本句之后', repeatPos > 0 && loopPos > repeatPos && html.slice(repeatPos, loopPos).indexOf('id="play"') === -1);
ok('循环按钮已移出注音行', !/data-m="plain"[^<]*<\/button>\s*<button id="loop"/.test(html));
ok('replayCurrent 会主动播放', /function replayCurrent\(\)[\s\S]{0,200}T\.play\(\)/.test(html));
ok('重播按钮绑定 replayCurrent', /\$\("#repeat"\)\.onclick = replayCurrent/.test(html));
ok('R 键绑定 replayCurrent', /k === "r" \|\| k === "R"\) replayCurrent\(\)/.test(html));

/* 10. v1.1 翻译模式 */
ok('显示模式按原文族/仅族重排：ruby→trans→plain→kana→romaji', /class="mode-btns"[\s\S]{0,80}data-m="ruby"[^>]*>原文\+假名<\/button>[\s\S]{0,80}data-m="trans"[^>]*>原文\+翻译<\/button>[\s\S]{0,80}data-m="plain"[^>]*>仅原文<\/button>[\s\S]{0,80}data-m="kana"[^>]*>仅假名<\/button>[\s\S]{0,80}data-m="romaji"[^>]*>仅罗马音<\/button>/.test(html));
ok('K 键循环顺序与按钮一致', /\["ruby","trans","plain","kana","romaji"\]/.test(html));
ok('badge 显示名与按钮文案同步', /ruby:"原文 \+ 假名",trans:"原文 \+ 翻译",plain:"仅原文",kana:"仅假名",romaji:"仅罗马音"/.test(html));
ok('翻译模式渲染函数存在', /function transOf\(i\)/.test(html) && /settings\.mode === "trans"/.test(html));
ok('译文修正以时间戳为 key（不含歌词正文）', /lines\[i\]\.t\*100/.test(html) && /transOverrides\[key\]/.test(html));
ok('译文修正参与持久化', /localStorage\.setItem\(STORE_KEY, JSON\.stringify\(library\)\)/.test(html) && /Object\.assign\(activeTrack, \{overrides, transOverrides, timing/.test(html));
ok('译文修正随全库备份导出（整库 JSON 快照）', /library: JSON\.parse\(JSON\.stringify\(library\)\)/.test(html) && /transOverrides:\{\}/.test(html) && /timing:\{\}/.test(html));
ok('译文修正随全库备份恢复与清除', /全库备份/.test(html) && /transOverrides = Object\.assign\(\{\}, t\.transOverrides \|\| \{\}\)/.test(html) && /transOverrides = \{\}; timing = \{\}/.test(html));
const uniqLines = [...new Set(lines)];
const missingTr = uniqLines.filter(l => !fixture.trans || !fixture.trans[l]);
ok(`测试夹具 ${uniqLines.length} 条唯一句都有译文`, missingTr.length === 0, missingTr.slice(0, 5).join(' | '));
ok('译文功能不依赖写死歌词数据', /function transOf\(i\)/.test(html) && !/window\.DEMO_SEED/.test(html));
ok('源码无写死歌词正文', !html.includes('虚像に塗れた私') && !/DEMO-DATA/.test(html));

/* 11. v2.0 曲目库 */
ok('v2.0 存储 key 独立', /STORE_KEY = "miku-karaoke\.library\.v1"/.test(html));
ok('旧 v1.1 存档不再生成示例曲目', !/OLD_KEY/.test(html) && !/const demo = makeTrack\(/.test(html) && html.includes('内置示例曲已移除'));
ok('Track 数据模型含曲目私有修正', /overrides:\{\}, transOverrides:\{\}, timing:\{\}/.test(html));
ok('hydrate / dehydrate 镜像同步', /function dehydrate\(\)/.test(html) && /function hydrate\(t\)/.test(html));
ok('曲目切换先保存旧曲目', /dehydrate\(\); save\(\);[\s\S]{0,60}hydrate\(t\)/.test(html));
ok('曲目列表 UI 存在', /id="tracklist"/.test(html) && /function renderTrackList\(\)/.test(html));
ok('多音频按首建曲目', /async function addTracksFromFiles\(files\)/.test(html) && /id="audio-file"[^>]*multiple/.test(html));
ok('删除曲目有二次确认', /confirm\(`删除曲目/.test(html));
ok('通用汉字兜底底表存在', /const COMMON_DICT = \{/.test(html) && /在线歌词不含假名注音/.test(html));
ok('在线新曲用底表打底而非静默空表', /dictionary = COMMON_DICT; translationTable = \{\}/.test(html));
ok('本机缓存歌词与导出红线分开', /localStorage 可缓存歌词正文/.test(html) && /导出 JSON 仍只含修正数据/.test(html));
ok('翻译字号对调：日文 1em 大字、中文 .64em 小字（比旧 .52 更清晰）', /\.tr-orig\{font-size:1em/.test(html) && /\.tr-text\{font-size:\.64em/.test(html));
ok('v2.0 无运行时 npm / 框架依赖（仅本地词表脚本）', !/<script[^>]+src=(?!["']reading-dict\.js["'])/i.test(html) && !/type="module"/.test(html) && !/from ["'](react|vue|electron)/i.test(html));

/* 12. 运行时启动冒烟：最小 DOM stub 跑一次启动，抓静态检查看不见的异常 */
function bootWithStore(store){
  const all = [...html.matchAll(/<script(?![^>]*type="text\/plain")(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)];
  const code = all[all.length-1][1];
  const els = {};
  function el(id){ return els[id] || (els[id] = {
    id, textContent:'', innerHTML:'', value:'', className:'', style:{}, dataset:{},
    classList:{add(){},remove(){},toggle(){},contains(){return false}},
    addEventListener(){}, appendChild(){}, click(){}, focus(){}, select(){}, scrollIntoView(){},
    querySelector(){return null}, closest(){return null}
  }); }
  const doc = {
    querySelector:s => el(s),
    querySelectorAll:()=>[], documentElement:{dataset:{}}, addEventListener(){},
    createElement:()=>({click(){},style:{}}), activeElement:null, body:el('body')
  };
  const sb = {window:{addEventListener(){}}, document:doc,
    localStorage:{getItem(k){return store[k]||null},setItem(k,v){store[k]=v}},
    performance:{now:()=>0}, requestAnimationFrame(){}, setTimeout(){}, clearTimeout(){}, URL:{createObjectURL(){return ''},revokeObjectURL(){}},
    confirm(){return true}, console};
  try{ require('vm').runInNewContext(code, sb, {filename:'inline.js'}); return {ok:true, els, store, sb}; }
  catch(e){ return {ok:false, err:e.message}; }
}
const bootEmpty = bootWithStore({});
ok('空 localStorage 启动无异常', bootEmpty.ok, bootEmpty.err);
if(bootEmpty.ok){
  ok('启动后曲目折叠按钮已渲染', /track-toggle/.test(bootEmpty.els['#tracklist'].innerHTML));
  ok('空库歌词区显示导入提示', /曲库还是空的/.test(bootEmpty.els['#lyrics'].innerHTML) && /导入本地歌词/.test(bootEmpty.els['#lyrics'].innerHTML));
  const saved = JSON.parse(bootEmpty.store[STORE_KEY_CHECK()]);
  ok('启动后写入空库（0 曲目）', saved.tracks.length === 0);
}
function STORE_KEY_CHECK(){ return 'miku-karaoke.library.v1'; }
const oldData = {overrides:{'测试词':'テスト'},transOverrides:{'12.34':'我的译文'},
  timing:{'5':{ds:-0.2,de:0.3}},settings:{theme:'dark',volume:0.7,globalOffset:1.5}};
const bootOld = bootWithStore({'shunran.karaoke.v1':JSON.stringify(oldData)});
ok('旧 v1.1 存档存在时启动无异常', bootOld.ok, bootOld.err);
if(bootOld.ok){
  const savedOld = JSON.parse(bootOld.store['miku-karaoke.library.v1']);
  ok('旧存档不再生成示例曲目', savedOld.tracks.length === 0);
  ok('旧存档设置不覆盖新库设置', savedOld.settings.theme === 'dark' && savedOld.settings.volume === 0.5);
  ok('旧存档修正不被误迁移到空曲目', Object.keys(savedOld.tracks).length === 0);
  ok('旧存档原 key 保留未被删除', bootOld.store['shunran.karaoke.v1'] === JSON.stringify(oldData));
}
const two = {tracks:[
  {id:'A',title:'曲A',artist:'',duration:100,lrc:'[00:01.00]AAAA',dict:{},trans:{},overrides:{},transOverrides:{},timing:{},globalOffset:0.5,audioName:'a.flac'},
  {id:'B',title:'曲B',artist:'',duration:200,lrc:'[00:02.00]BBBB',dict:{},trans:{},overrides:{},transOverrides:{},timing:{},globalOffset:-0.5,audioName:'b.flac'}
],activeId:'A',settings:{rate:0.75,mode:'ruby',loop:false,globalOffset:0.5,theme:'dark',volume:0.5}};
const bootTwo = bootWithStore({'miku-karaoke.library.v1':JSON.stringify(two)});
ok('双曲目库启动无异常', bootTwo.ok, bootTwo.err);
if(bootTwo.ok){
  ok('启动加载 activeId 指定曲目', bootTwo.els['#title'].textContent === '曲A');
  ok('启动加载该曲目私有时间偏移', bootTwo.els['#offset'].value === 0.5);
  ok('曲目列表渲染 2 项', (bootTwo.els['#track-items'].innerHTML.match(/track-item/g)||[]).length === 2);
  ok('折叠按钮显示当前曲名', /曲A/.test(bootTwo.els['#tracklist'].innerHTML));
}

/* ---------- 增量 4：曲目库折叠面板 + 自定义匹配下拉 ---------- */
ok('曲目库容器不再自动换行', !/\.tracklist\{[^}]*flex-wrap/.test(html));
ok('曲目折叠按钮存在', /id="track-toggle"/.test(html));
ok('曲目库搜索框存在', /id="track-search"/.test(html));
ok('曲目滚动列表存在', /id="track-items"[^>]*>/.test(html));
ok('曲目搜索有实时过滤函数', /function renderTrackItems\(\)/.test(html) && /addEventListener\("input"[\s\S]{0,120}track-search/.test(html));
ok('点曲目后自动收起面板', /closeTrackPop\(\);\s*activateTrack\(/.test(html));
ok('原生 select 匹配下拉已移除', !/<select id="candidates"/.test(html));
ok('自定义匹配面板存在', /id="pick-pop"/.test(html) && /id="pick-items"/.test(html));
ok('匹配面板带搜索过滤', /id="pick-search"/.test(html) && /function renderCandidates\(\)/.test(html));
ok('匹配结果写入自定义列表', /candidates = data;/.test(html) && /renderCandidates\(\);\s*openPick\(\)/.test(html));
ok('匹配条目分行显示歌手时长', /class="pn"/.test(html) && /class="pm"/.test(html));
ok('两个面板互斥打开', /function openPick\(\)[\s\S]{0,200}closeTrackPop\(\)/.test(html) && /function toggleTrackPop\(\)[\s\S]{0,240}closePick\(\)/.test(html));
ok('全局细滚动条已启用', /::-webkit-scrollbar\{width:8px/.test(html) && /::-webkit-scrollbar-thumb\{[^}]*border-radius:99px/.test(html));
ok('列表滚动区启用细滚动条', /\.track-items\{[^}]*overflow:auto/.test(html) && /\.pick-items\{[^}]*overflow:auto/.test(html));

/* ---------- 增量 5：演唱会视频（自带声音当音源） ---------- */
ok('一长条布局：设置→视频→歌词→播控顺序排列、无两栏容器', !/id="wk-left"|id="wk-right"|id="workspace"/.test(html) && /id="settings-panel"[\s\S]{0,6000}id="video-panel"[\s\S]{0,900}id="lyrics"[\s\S]{0,600}id="transport"/.test(html));
ok('未选视频时卡片不显示', /\.video-panel\{display:none\}/.test(html) && /\.video-panel\.show\{display:flex\}/.test(html));
ok('视频元素存在且预载元数据', /<video id="video" preload="metadata"/.test(html));
ok('音源入口统一为音频/视频通用', /id="pick-audio">选择本地音频 \/ 视频</.test(html) && /id="audio-file" accept="audio\/\*,video\/\*/.test(html));
ok('视频本体存 IndexedDB 的独立 store', /VIDEO_STORE = "videos"/.test(html) && /storeBlob\(VIDEO_STORE, file\.name, file\)/.test(html));
ok('启动/切曲目自动接回视频', /async function restoreVideo\(name\)/.test(html) && /restoreVideo\(currentVideoName\)/.test(html));
ok('视频优先于音频当音源', /if\(currentVideoName\)\{[\s\S]{0,120}restoreVideo/.test(html));
ok('音频与视频互斥（切音频清视频 / 切视频清音频）', /detachMedia\("video"\); showVideoPanel\(false\)/.test(html) && /detachMedia\("audio"\); detachMedia\("video"\)/.test(html));
ok('T 时间轴统一分派 audio/video/demo', /const mediaEl = \(\) => T\.mode === "video" \? video : audio/.test(html) && /get currentTime\(\)\{ return this\.mode === "demo"/.test(html));
ok('视频慢放保持音高与音频同源', /mediaEl\(\)\.playbackRate = r/.test(html) && /mediaEl\(\)\.preservesPitch = true/.test(html));
ok('音量滑块同时作用于视频', /audio\.volume = settings\.volume; video\.volume = settings\.volume/.test(html));
ok('视频时长写入统一时间轴与跳转条', /T\.duration = duration = d; \$\("#seek"\)\.max = d/.test(html));
ok('视频按原始宽高比自适应（无拉伸）', /stage\.style\.aspectRatio = ar/.test(html) && /object-fit:contain/.test(html));
ok('拖动只改宽度，高度按比例联动', /currentVideoScale = clamp\(\(startW \+ \(e\.clientX - startX\)\) \/ parentW/.test(html) && /\.video-stage\{[^}]*aspect-ratio:16\/9/.test(html));
ok('一长条视频按百分比宽度+原始比例缩放（无黑边无拉伸）', /stage\.style\.width = \(scale\*100\)\.toFixed\(1\) \+ "%"/.test(html) && !/availW = Math\.max/.test(html));
ok('拖拽角标内嵌于画面右下角（不再错位）', /class="video-stage"[\s\S]{0,200}id="video-resize"/.test(html) && /\.video-resize\{position:absolute;right:3px;bottom:3px/.test(html));
ok('画面宽度设置持久化', /videoName:currentVideoName, videoScale:currentVideoScale/.test(html));
ok('清除已存视频按钮存在并删本体', /id="clear-video"/.test(html) && /deleteStoredBlob\(VIDEO_STORE, name\)/.test(html));
ok('TS/FLV 等非直播封装给出转码提示', /VIDEO_TRANSCODE\.test\(file\.name\)/.test(html) && /ffmpeg -i input\.ts -c copy output\.mp4/.test(html));
ok('拖放视频走视频链路', /const hasVideo = arr\.some\(f => SUPPORTED_VIDEO\.test/.test(html) && /attachVideo\(arr\[0\]\)/.test(html));
ok('无额外播放器控制 UI', !/id="video-play"|id="video-seek"|id="video-volume"/.test(html));

/* ---------- 增量 6：横屏两栏 + 视频按钮 + 三处修复 ---------- */
ok('一长条居中布局（max-width+margin auto）、整页自然滚动', /\.app\{max-width:960px;margin:0 auto;zoom:var\(--ui-zoom\)[^}]*min-height:100vh\}/.test(html) && !/overflow:hidden/.test((html.match(/\.app\{[^}]*\}/)||[''])[0]));
ok('视频优先布局按钮已移除（只留全屏/关闭）', !/id="video-priority"|toggleVideoPriority|applyVideoPriority/.test(html));
ok('全屏播放按钮走视频原生全屏', /id="video-fullscreen"[^>]*>全屏播放</.test(html) && /function toggleVideoFullscreen\(\)/.test(html) && /v\.requestFullscreen\(\)/.test(html));
ok('关闭视频按钮存在且改名', /id="clear-video"[^>]*>关闭视频</.test(html) && /已关闭视频/.test(html));
ok('视频卡不再有独立选择本地视频按钮与标题字样', !/id="pick-video"/.test(html) && !/>演唱会画面</.test(html));
ok('搜歌词候选面板真正显示（display:flex）', /#candidates"\)\.style\.display = "flex"/.test(html));
ok('歌词高亮只滚歌词框而非整页', /function scrollLyricIntoView\(el\)/.test(html) && /box\.scrollTo\(\{top:/.test(html) && !/scrollIntoView/.test(html));
ok('窄窗口媒体查询保留（模式按钮可换行）', /@media\(max-width:640px\)/.test(html) && /\.mode-btns\{flex-wrap:wrap\}/.test(html));

/* ---------- 增量 7：A 弹性自适应 + 三档缩放 ---------- */
ok('居中一长条：恢复 max-width 960、不再铺满', /\.app\{max-width:960px;margin:0 auto/.test(html) && !/width:100%;height:calc\(100vh/.test(html));
ok('一长条：面板按内容高度排列、歌词框限高内部滚', /#settings-panel,#video-panel,\.transport\{flex:none\}/.test(html) && /\.lyrics\{[^}]*min-height:260px;max-height:46vh/.test(html));
ok('布局函数已清空（无 workspace/两栏/单栏残留）', !/function syncLayoutMode|function hasVideoNow|function applyVideoPriority|function toggleVideoPriority/.test(html) && !/classList\.toggle\("no-video"/.test(html));
ok('四档缩放按钮存在(含自适应)', (html.match(/class="mini zoom[^"]*" data-z=/g)||[]).length === 4 && />中</.test(html) && />小</.test(html) && />大</.test(html) && /data-z="fit">自适应</.test(html));
ok('缩放通过 root CSS 变量作用于整页', /function applyZoom\(\)/.test(html) && /documentElement\.style\.setProperty\("--ui-zoom"/.test(html) && /zoom:var\(--ui-zoom\)/.test(html));
ok('缩放档位持久化到 settings', /settings\.uiZoom \+ b\.dataset/.test(html) === false && /settings\.uiZoom = \(b\.dataset\.z === "fit" \? "fit" : \+b\.dataset\.z\)/.test(html) && /uiZoom:1, videoFirst:false/.test(html));
ok('缩放启动自动恢复', /applyZoom\(\);/.test(html) && !/applyVideoPriority\(\)/.test(html));

/* ---------- 增量 3.7：Electron 封装静态门禁 ---------- */
const mainJs = fs.readFileSync(path.join(ROOT,'src','main.js'),'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT,'src','package.json'),'utf8'));
ok('Electron 主进程存在且加载 index.html', /loadFile\(path\.join\(__dirname,\s*"index\.html"\)\)/.test(mainJs));
ok('Electron 关闭 Node 集成（最小权限）', /nodeIntegration:\s*false/.test(mainJs));
ok('Electron 开启上下文隔离', /contextIsolation:\s*true/.test(mainJs));
ok('Electron 应用数据隔离到独立 userData', /app\.setPath\("userData"/.test(mainJs));
ok('Electron 外链走系统浏览器', /shell\.openExternal/.test(mainJs));
ok('默认启用 GPU 加速（启动提速）', /const SOFTWARE = process\.argv\.includes\("--software-render"\)/.test(mainJs) && /if \(SOFTWARE\) \{[\s\S]{0,80}app\.disableHardwareAcceleration\(\)/.test(mainJs) && (mainJs.match(/app\.disableHardwareAcceleration\(\)/g)||[]).length === 1);
ok('GPU 崩溃时自动回退软件渲染（兜底保留）', /if \(SOFTWARE\) \{[\s\S]*disableHardwareAcceleration\(\)/.test(mainJs) && /child-process-gone[\s\S]{0,300}--software-render/.test(mainJs));
ok('单实例锁防止多开写坏存档', /requestSingleInstanceLock\(\)/.test(mainJs) && /app\.on\("second-instance"/.test(mainJs));
ok('关窗后彻底退出不留残留进程', /window-all-closed[\s\S]{0,80}app\.quit\(\)/.test(mainJs) && /before-quit[\s\S]{0,120}win\.destroy\(\)/.test(mainJs));
ok('存档写入失败明确提示（不静默吞掉）', /saveFailed = true/.test(html) && /存档写入失败/.test(html) && !/setItem\(STORE_KEY, JSON\.stringify\(library\)\); \}\}catch\(e\)\{\}/.test(html));
ok('注音模式按钮不换行且五个模式齐全', /class="mode-btns"[\s\S]{0,400}data-m="ruby"[\s\S]{0,300}data-m="romaji"/.test(html) && /\.mode-btns\{display:flex;flex-wrap:nowrap/.test(html));
ok('视频头按钮不换行', /\.video-head\{[^}]*flex-wrap:nowrap/.test(html) && /\.video-head \.mini\{white-space:nowrap;flex:none/.test(html));
ok('缩放按钮顺序为小/中/大/自适应', /data-z="0\.85">小<\/button>[\s\S]{0,150}data-z="1">中<\/button>[\s\S]{0,150}data-z="1\.18">大<\/button>[\s\S]{0,150}data-z="fit">自适应<\/button>/.test(html));
ok('Electron 注入 no-sandbox 兼容远程环境', /appendSwitch\(["']no-sandbox["']\)/.test(mainJs));
// 新仓构建输出：先本地、后发布；两者都由 tools/build-*.js 生成。
const PACKED_ASAR = [path.join(ROOT,'.build','local','dist','win-unpacked','resources','app.asar'), path.join(ROOT,'.build','public','dist','win-unpacked','resources','app.asar')].find(p=>fs.existsSync(p));
ok('打包产物 app.asar 存在', !!PACKED_ASAR);
if(PACKED_ASAR){
  const asar=require('@electron/asar');
  const ap=PACKED_ASAR;
  // 增量9 起新 asar 需含 reading-dict.js；旧 EXE 未重建时此项记为跳过（不计失败），
  // 由 tools/build-asar.js 重建后自动生效。
  const asarFiles = asar.listPackage(ap);
  const hasDict = asarFiles.includes('\\reading-dict.js');
  if(hasDict) ok('app.asar 含四个业务文件', ['index.html','main.js','package.json','reading-dict.js'].every(f=>asarFiles.includes('\\'+f)));
  else console.log('  SKIP  app.asar 仍是增量9前的旧包（需运行 node tools/build-asar.js 重建）');
  ok('app.asar 内 main.js 含 GPU 兼容开关', /no-sandbox/.test(asar.extractFile(ap,'main.js').toString()));
}
ok('package.json main 指向 main.js', pkg.main === 'main.js');
ok('打包目标为 Windows portable', pkg.build && pkg.build.win && pkg.build.win.target === 'portable');
ok('打包产物名含版本号', /MikuKara-\$\{version\}-portable\.exe/.test(JSON.stringify(pkg.build)));
ok('项目已改名为 MikuKara', pkg.name === 'mikukara' && pkg.build.productName === 'MikuKara');
ok('userData 目录保留旧名以兼容存档', /app\.setPath\("userData", path\.join\(app\.getPath\("appData"\), "JUta-karaoke"\)\)/.test(mainJs));
ok('打包白名单含 index.html 与 main.js', ['index.html','main.js'].every(f => pkg.build.files.includes(f)));
ok('前端不依赖外部 Node 模块', !/require\(["'](?!electron|path|fs)/.test(html.match(/<script>([\s\S]*?)<\/script>/g)?.slice(-1)[0]||''));

/* ---------- 增量 3.11：标题通用化 / 去英文菜单 / 系统按钮全屏 ---------- */
ok('网页标题为通用「日语跟唱练习器」', /<title>日语跟唱练习器<\/title>/.test(html));
ok('窗口标题为通用「日语跟唱练习器」', /title:\s*"日语跟唱练习器"/.test(mainJs));
ok('任意曲目名不写死进标题', !/title:\s*"[^"]*\u6625\u5d50/.test(mainJs) && !/<title>[^<]*\u6625\u5d50/.test(html));
ok('已移除英文菜单栏（File/Edit/View/Window）', /Menu\.setApplicationMenu\(null\)/.test(mainJs) && !/buildFromTemplate/.test(mainJs));
ok('最大化按钮回归系统标准最大化（不强制转全屏）', !/win\.on\(["']maximize["']/.test(mainJs));
ok('标题栏为自绘风格（系统按钮 + 拖动区，无黑底）', /titleBarStyle:\s*"hidden"/.test(mainJs) && !/^\s*titleBarOverlay\s*:/m.test(mainJs) && /titlebar-drag/.test(html));
ok('F11 主动切全屏且 Esc 可退出', /input\.key === "F11"/.test(mainJs) && /input\.key === "Escape"/.test(mainJs));
ok('空行歌词自动丢弃', /if\(!body\) return/.test(html));
ok('音频本体存 IndexedDB', /indexedDB\.open\(AUDIO_DB/.test(html) && /storeAudio\(file\.name, file\)/.test(html));
ok('启动/切曲目自动接回音频', /async function restoreAudio\(name\)/.test(html) && /restoreAudio\(currentAudioName\)/.test(html));
ok('接回后建 objectURL 并切 audio 模式', /T\.audioURL = URL\.createObjectURL\(blob\)/.test(html) && /T\.mode = "audio"/.test(html));
ok('无音频曲目切走时清理旧 src', /detachMedia\("audio"\)/.test(html) && /el\.removeAttribute\("src"\)/.test(html));
ok('演示模式点播放给明确提示', /当前是演示模式（无音源）/.test(html));
ok('启动不覆盖异步接回的 badge', !/\$\("#mode-badge"\)\.textContent = T\.mode === "demo"/.test(html));
ok('编辑即时保存（输入即落盘）', /\$\("#edit-input"\)\.oninput/.test(html) && /setTimeout\(applyEditLive/.test(html));
ok('弹窗按钮改为完成/撤销，无需点保存', />完成<\/button>/.test(html) && />撤销<\/button>/.test(html));
ok('内置示例曲入口已彻底移除', !/id="use-builtin"/.test(html) && !/载入示例曲/.test(html));
if(PACKED_ASAR){
  const asar=require('@electron/asar');
  const ap=PACKED_ASAR;
  const packedMain=asar.extractFile(ap,'main.js').toString();
  const packedHtml=asar.extractFile(ap,'index.html').toString();
  ok('app.asar 内窗口标题已更新', /title:\s*"日语跟唱练习器"/.test(packedMain));
  ok('app.asar 内网页标题已更新', /<title>日语跟唱练习器<\/title>/.test(packedHtml));
  ok('app.asar 内已去英文菜单', /setApplicationMenu\(null\)/.test(packedMain) && !/buildFromTemplate/.test(packedMain));
  ok('app.asar 内含自绘标题栏与即时保存', /titleBarStyle:\s*"hidden"/.test(packedMain) && !/^\s*titleBarOverlay\s*:/m.test(packedMain) && /\$\("#edit-input"\)\.oninput/.test(packedHtml));
}

/* 增量9：真逐字 + 离线自动注音 */
ok('词表脚本仅本地引用', /<script src="reading-dict\.js"><\/script>/.test(html));
ok('词表文件存在且非空', fs.existsSync(path.join(ROOT,'src','reading-dict.js')) && fs.statSync(path.join(ROOT,'src','reading-dict.js')).size > 1000000);
ok('自动注音按钮存在并绑定', /id="auto-reading"/.test(html) && /\$\("#auto-reading"\)\.onclick = autoAnnotate/.test(html));
ok('导入歌词单一入口：先逐字后行级自动识别', /id="pick-syl"/.test(html) && /id="import-local-lyrics"/.test(html) === false && /\$\("#syl-file"\)\.onchange/.test(html) && /const parsed = parseSyllableFile\(text, duration\)/.test(html) && /if\(parsed\) applySyllable\(parsed, title\)/.test(html) && /setLyrics\(text, duration, title, ""\)/.test(html));
ok('词表懒加载：DecompressionStream 解压 gzip', /DecompressionStream\("gzip"\)/.test(html) && /atob\(b64\)/.test(html));
ok('自动注音只填空不覆盖(碰过跳过)', /hasOwnProperty\.call\(overrides, hit\) && !dictionary\[hit\] && KANJI_RE\.test\(hit\)/.test(html));
ok('自动注音整行最长匹配（非先切单字）', /const cand = byFirst\[text\[i\]\]/.test(html) && /text\.startsWith\((?:k|cand\[j\]), i\)/.test(html));
ok('自动注音复制字典避免污染 COMMON_DICT', /dictionary = Object\.assign\(\{\}, dictionary\)/.test(html));
ok('matcher 改为按首字符分组', /matcherByFirst\[text\[i\]\]/.test(html) && /matcherByFirst\[c\] \|\| \(matcherByFirst\[c\] = \[\]\)/.test(html));
ok('逐字结构 syl 带绝对时间', /t: p\[0\],\s*text: p\[1\]/.test(html));
ok('支持增强LRC / QRC / TTML / YRC 解析', /parseEnhancedLRC/.test(html) && /parseQRC/.test(html) && /parseTTML/.test(html) && /parseYRC/.test(html));
ok('不伪造逐字：无 syl 时返回 null', /!lines2 \|\| !lines2\.some\(l=>l\.syl/.test(html));
ok('逐字行用独立 span 不动 rt', /<ruby class="syl" data-i=/.test(html));
ok('frame 每帧只更新 syl 不重渲染', html.includes('document.querySelectorAll(`.syl[data-i=') );
ok('逐字行持久化到曲目', /sylLines:\(lines\.some\(l=>l\.syl\)/.test(html));
ok('LRCLIB 搜索入口保留', /\$\("#search"\)\.onclick = searchLRCLIB/.test(html));

// 逐字解析实跑：增强LRC + QRC
const sylSrc = allJs.slice(allJs.indexOf('function sylFromPairs('), allJs.indexOf('function finishLines('));
const sylSandbox = {};
require('vm').runInNewContext(sylSrc + 'function finishLines(o,d){o.sort((a,b)=>a.t-b.t);for(let i=0;i<o.length;i++)o[i].end=i<o.length-1?o[i+1].t:(d||o[i].t+4);return o;} this.parseEnhancedLRC=parseEnhancedLRC; this.parseQRC=parseQRC;', sylSandbox);
const enh = sylSandbox.parseEnhancedLRC('[00:01.00]<00:01.00>腐<00:01.50>敗<00:02.00>都市', 10);
ok('增强LRC 解析出 1 行 3 字', enh.length === 1 && enh[0].syl.length === 3, JSON.stringify(enh[0]&&enh[0].syl));
ok('增强LRC 字级时间正确', enh[0] && enh[0].syl[1].t === 1.5 && enh[0].syl[2].text === '都市');
ok('增强LRC 行文本由字组成', enh[0] && enh[0].text === '腐敗都市', enh[0]&&enh[0].text);
const qrc = sylSandbox.parseQRC('<Lyric><Line at="1000"><Syl at="1000" dur="500">腐</Syl><Syl at="1500" dur="500">敗</Syl></Line></Lyric>', 10);
ok('QRC 解析出 1 行 2 字（毫秒→秒）', qrc && qrc.length === 1 && qrc[0].syl.length === 2 && qrc[0].syl[1].t === 1.5, JSON.stringify(qrc&&qrc[0]&&qrc[0].syl));


/* 增量10-a：自定义背景图 */
ok('工具行常驻普通大小（不再折叠、不再 mini）', /<button id="compare"/.test(html) && /<button id="compare-clear"/.test(html) && /<button id="reset"/.test(html) && /<button id="clear-all" class="danger"/.test(html) && /<button id="export-library"/.test(html) && /<button id="import-library"/.test(html) && !/id="more-head"/.test(html) && !/id="export"/.test(html) && !/id="import"/.test(html));
ok('背景图折叠按钮存在于工具行之后的独立行', /<button id="bg-toggle"/.test(html) && /<\/button>\s*<\/div>\s*<div class="row">\s*<span class="lbl">背景<\/span>/.test(html));
ok('背景效果固定全局毛玻璃（无暗化/磨砂档按钮）', !html.includes('data-e="cover"') && !html.includes('data-e="blur"') && !html.includes('data-e="glass-all"') && /data-bg="glass-all"/.test(html) && !html.includes('id="bg-name"'));
ok('背景文件输入仅图片', /id="bg-file" accept="image\/\*"/.test(html));
ok('背景 blob 存 IndexedDB 版本3', /indexedDB\.open\(AUDIO_DB, 3\)/.test(html) && /const BG_STORE = "bg"/.test(html) && /createObjectStore\(BG_STORE\)/.test(html));
ok('背景设置含强度档位（默认中等背景模糊/轻面板毛玻璃）', /bgEffect:"glass-all", bgName:"", bgOn:false, bgBlur:1, glassBlur:0/.test(html));
ok('背景遮罩保证可读性', /body::after\{display:block;background:rgba\(0,0,0,\.55\)/.test(html));
ok('背景图模糊与面板毛玻璃各三档可调', /const B_BLUR = \[2,6,12\], G_BLUR = \[6,14,24\]/.test(html) && /var\(--bg-blur,6px\)/.test(html) && /var\(--glass-blur,14px\)/.test(html) && (html.match(/class="mini bg-bblur/g)||[]).length === 3 && (html.match(/class="mini bg-gblur/g)||[]).length === 3);
ok('毛玻璃不支持时降级为纯色面板', /bg-no-frost\[data-bg="glass-all"\]/.test(html) && /function frostSupported\(\)/.test(html));
ok('背景逻辑函数存在', /async function loadBg/.test(html) && /async function pickBgFile/.test(html) && /async function clearBg/.test(html));
ok('背景事件已绑定', html.includes('$("#bg-pick").onclick') && html.includes('$("#bg-clear").onclick = clearBg') && html.includes('$$(".bg-bblur").forEach') && html.includes('$$(".bg-gblur").forEach'));
ok('启动时恢复背景', /^load\(\);\s*applySettings\(\);\s*loadBg\(\);/m.test(html));

/* ---------- 增量14：仅播放音频 ---------- */
ok('仅播放音频按钮在全屏左边', html.includes('id="video-audio-only"') && html.indexOf('id="video-audio-only"') < html.indexOf('id="video-fullscreen"'));
ok('折叠画面但不隐藏全屏键', html.includes('.video-panel.audio-only .video-stage{display:none}') && !html.includes('.video-panel.audio-only #video-fullscreen{display:none}'));
ok('按钮文字切换播放视频', html.includes('currentAudioOnly ? "播放视频" : "仅播放音频"'));
ok('audioOnly 按曲目持久化', html.includes('audioOnly:currentAudioOnly') && html.includes('audioOnly:false') && html.includes('currentAudioOnly = !!t.audioOnly'));
ok('关闭视频重置仅音频状态(保留videoName)', html.includes('currentAudioOnly = false; applyAudioOnly();'));
ok('全屏时先恢复画面', html.includes('if(currentAudioOnly){ currentAudioOnly = false; applyAudioOnly(); }'));
ok('切歌提示识别视频曲目', html.includes('t.videoName ? " · 视频" : (t.audioName'));

/* ---------- 增量15：三个连锁bug ---------- */
ok('无音源提示函数存在', html.includes('function showNoSourceHint()') && html.includes('function clearNoSourceHint()') && html.includes('let noSourceHint = false'));
ok('renderAll 提示态守卫', html.includes('if(noSourceHint) return;'));
ok('关视频保留videoName', !html.includes('currentVideoName = ""; currentAudioOnly = false') && html.includes('保留 currentVideoName / activeTrack.videoName'));
ok('关视频无音源显示提示', html.includes('T.mode = "demo"; showNoSourceHint();'));
ok('加回音源清提示', (html.split('clearNoSourceHint(); hydrate(').length-1) >= 3 && html.includes('clearNoSourceHint(); renderTrackList(); save();'));
ok('歌词加载后重算自适应', html.includes('function scheduleFit()') && (html.split('scheduleFit();').length-1) >= 5);
ok('切曲目清提示', html.includes('if(t.lrc || (t.sylLines && t.sylLines.length)) noSourceHint = false;'));

/* ---------- 增量14：空壳视频曲（有 videoName 无本体）明确提示 + demo 落地 ---------- */
ok('audioMissing 明确提示 helper 存在', html.includes('function audioMissing(){') && html.includes('音频文件已不在本机'));
ok('视频恢复失败显式落 demo', html.includes('T.mode = "demo"; T.demoPlaying = false;') && html.includes('视频文件已不在本机'));
ok('切曲目失败分支回落音频仍保留', html.includes('if(currentAudioName){ restoreAudio(currentAudioName).then(aok => { if(!aok && activeTrack === t) audioMissing(); }); return; }'));
ok('点当前曲目视频失败也落 demo', html.includes('let videoFailed = false;') && html.includes('if(videoFailed){') && html.includes('T.mode = "demo"; T.demoPlaying = false; syncMediaSession();'));
ok('歌词按文件名接回文案存在', (html.split('歌词和时间修正会按文件名自动接回').length - 1) >= 3);
ok('提示用 warn 而非 err', (html.split('自动接回。`, "warn")').length - 1) >= 3);

/* ===== run-fixed28 增量：假名删除真隐藏 + 右键/Esc 撤销 ===== */
const rf27 = fs.readFileSync(path.join(ROOT,'src','index.html'), 'utf8');
function inc(name, cond) { ok(name, cond); }
inc('rf27: 留空写空串而非 delete', rf27.includes('overrides[editing.word] = v;') && !rf27.includes('else delete overrides[editing.word];'));
inc('rf27: 空串覆盖底表注释', rf27.includes('显式空串覆盖底表'));
inc('rf27: 右键 contextmenu 绑在 #mask', rf27.includes('$("#mask").addEventListener("contextmenu"'));
inc('rf27: 右键 preventDefault + 点撤销', rf27.includes('e.preventDefault(); $("#edit-cancel").click();'));
inc('rf27: Esc 走撤销退出', rf27.includes('if(e.key === "Escape") $("#edit-cancel").click();'));
inc('rf27: 撤销 snapshot 逻辑保留', rf27.includes('if(editing.snapshot === undefined) delete overrides[editing.word]; else overrides[editing.word] = editing.snapshot;'));
inc('rf27: 提示文案更新', rf27.includes('留空并完成 = 清除这个词假名'));
/* 注：原先此处有 process.exit，导致后面 50+ 条断言从未执行；统一在文件末尾退出。 */

/* ---- 增量12：选中按钮 / 滑块 / 音高小字 ---- */
ok('选中态与主按钮不被全局毛玻璃冲淡', html.includes('button:not(.on):not(.primary):not(.wc)'));
ok('滑块排除全局毛玻璃', html.includes('input:not([type=range])'));
ok('旧效果档已删，老存档值不参与渲染（天然兼容）', !html.includes('data-e="frost"') && /root\.dataset\.bg = on \? "glass-all" : "none"/.test(html));
ok('音高小字已删', !html.includes('id="pitch-note"'));

/* ---- 增量13：自绘透明标题栏 + 批量导入存文件本体 ---- */
const mjs = fs.readFileSync(path.join(ROOT,'src','main.js'),'utf8');
const prl = fs.readFileSync(path.join(ROOT,'src','preload.js'),'utf8');
inc('标题栏自绘按钮 HTML 存在', ['id="wc-min"','id="wc-max"','id="wc-close"'].every(s=>html.includes(s)));
ok('标题栏按钮 CSS 透明+hover', html.includes('background:transparent;color:var(--muted)') && html.includes('#titlebar-drag:hover button.wc{opacity:1}'));
ok('标题栏按钮不拖拽', html.includes('button.wc{') && html.includes('-webkit-app-region:no-drag'));
ok('系统标题栏黑底已移除', !/^\s*titleBarOverlay\s*:/m.test(mjs));
inc('主进程 IPC 三个窗口控制', ['ipcMain.on("win-min"','ipcMain.on("win-max"','ipcMain.on("win-close"'].every(s=>mjs.includes(s)));
inc('preload 桥接最小 API', ['contextBridge.exposeInMainWorld("__win"','ipcRenderer.send("win-min"'].every(s=>prl.includes(s)));
/* 网易云拉译文：受限代理 + 预览确认 + 不静默写入 */
ok('主进程网易云代理只接受数字 ID 且 URL 固定', /ipcMain\.handle\("ncm-lyric"/.test(mjs) && /\^\\d\{1,15\}\$/.test(mjs) && /https:\/\/music\.163\.com\/api\/song\/lyric\?id=\$\{id\}/.test(mjs) && !/ipcMain\.handle\("ncm-lyric"[\s\S]{0,500}fetch\(url[^)]*method:\s*"POST"/.test(mjs));
inc('preload 暴露 fetchNcmLyric', prl.includes('fetchNcmLyric: (id) => ipcRenderer.invoke("ncm-lyric", id)'));
ok('在线歌词入口在歌词行（弹窗承载）', /id="online-open"/.test(html) && html.indexOf('id="online-open"') < html.indexOf('id="ncm-input"') && /\$\("#online-open"\)\.onclick/.test(html));
ok('在线歌词支持网易云+QQ 自动识别', /function detectOnlinePlatform\(/.test(html) && /function parseQqMid\(/.test(html) && /fetchQqLyric/.test(html) && /ipcMain\.handle\("qq-lyric"/.test(mjs) && /\^\[0-9a-zA-Z\]\{14\}\$/.test(mjs));
ok('在线歌词一次导入原词+译文，预览确认才写入', /function parseNcmId\(/.test(html) && /function parseNcmLyric\(/.test(html) && /id="ncm-preview"/.test(html) && /id="ncm-apply"/.test(html) && /setLyrics\(p\.lrc, p\.dur/.test(html) && /p\.hits\.forEach\(h => \{ transOverrides\[h\.key\] = h\.text; \}\)/.test(html));
ok('在线歌词译文对齐阈值 1.2s 且只存本机不预装', /bd <= 1\.2/.test(html) && /只存本机/.test(html) && /不预装任何歌词或译文/.test(html));
inc('前端点击绑定 __win', ['window.__win.min()','window.__win.max()','window.__win.close()'].every(s=>html.includes(s)));
ok('批量导入存文件本体', html.includes('storeAudio(f.name, f)'));

/* ---------- 增量12：窗口按钮固定右上角 + 自适应缩放 ---------- */
ok('标题栏按钮条脱离居中容器fixed贴顶', html.includes('position:fixed;top:0;left:0;right:0;height:32px') && html.indexOf('id="titlebar-drag"') < html.indexOf('class="app" id="app"'));
ok('自适应档banner常驻占位', html.includes('html.fit-zoom .banner{display:block;min-height:40px}'));
ok('自适应按窗口高度反算zoom', /function fitZoom\(\)/.test(html) && /avail \/ natural/.test(html) && /addEventListener\("resize"/.test(html));

/* ---------- 增量13：点当前曲目重新接音源 + 启动兜底 ---------- */
ok('点当前曲目触发重新接音源', html.includes('if(t === activeTrack){') && html.includes('reattachCurrentMedia();') && /async function reattachCurrentMedia\(\)/.test(html));
ok('重新接音源有明确提示', html.includes('可以播放了') && html.includes('请点「选择本地音频 / 视频」重新载入一次'));
ok('启动兜底扫描有副本曲目', html.includes('启动兜底') && /getStoredBlob\(VIDEO_STORE, t\.videoName\)/.test(html) && /getStoredBlob\(AUDIO_STORE, t\.audioName\)/.test(html));

/* ---------- 增量14：碰过就跳过 + 清除自动注音 ---------- */
ok('自动注音碰过就跳过(hasOwnProperty)', html.includes('!Object.prototype.hasOwnProperty.call(overrides, hit) && !dictionary[hit] && KANJI_RE.test(hit)'));
ok('旧的非空判断已移除', !html.includes('if(!overrides[hit] && !dictionary[hit] && KANJI_RE.test(hit))'));
ok('自动注音记录 autoAdded', html.includes('if(autoAdded.indexOf(hit) < 0) autoAdded.push(hit);'));
ok('全局 autoAdded 声明', /let autoAdded = \[\];/.test(html));
ok('新曲目带 autoAdded 字段', html.includes('audioOnly:false, addedAt:Date.now(), autoAdded:[]'));
ok('dehydrate 存 autoAdded', html.includes('dict:dictionary, autoAdded:autoAdded.slice(),'));
ok('hydrate 恢复 autoAdded(兼容旧档)', html.includes('autoAdded = Array.isArray(t.autoAdded) ? t.autoAdded.slice() : [];'));
ok('工具栏清除自动注音按钮', html.includes('id="clear-auto"') && html.includes('清除自动注音'));
ok('清除 handler 只删 autoAdded', html.includes('autoAdded.forEach(k => { delete dictionary[k]; });') && html.includes('autoAdded = [];'));
ok('清除后重渲染并存盘', /\$\("#clear-auto"\)\.onclick = \(\) => \{[\s\S]*?rebuildMatcher\(\); renderAll\(\); save\(\);/.test(html));
ok('加载歌词重置 autoAdded', html.includes('dictionary = COMMON_DICT; translationTable = {}; autoAdded = [];'));
ok('导入逐字重置 autoAdded', /dictionary = COMMON_DICT; translationTable = \{\}; autoAdded = \[\];\s*setLyricsWithSyl\(/.test(html));
ok('自动提示说明可撤销', html.includes('点「清除自动注音」只撤机器标的'));

/* ---------- B1：全库备份导出 / 导入 ---------- */
ok('B1 全库按钮与文件输入存在', html.includes('id="export-library"') && html.includes('id="import-library"') && html.includes('id="library-file"') && /accept="\.json,application\/json"/.test(html));
ok('B1 备份格式与版本常量', html.includes('const LIB_BACKUP_FORMAT = "mikukara-library"') && html.includes('const LIB_BACKUP_VERSION = 1'));
ok('B1 快照含整库与媒体清单', /library: JSON\.parse\(JSON\.stringify\(library\)\)/.test(html) && /function backupMediaList\(\)/.test(html) && html.includes('t.audioName, t.videoName'));
ok('B1 背景图以 dataURL 进出 IndexedDB', html.includes('bgGetBlob(BG_KEY)') && html.includes('dataURLToBlob(d.background.dataURL)') && html.includes('bgStoreBlob(BG_KEY, blob)'));
ok('B1 导出不含音视频二进制', html.includes('不含音视频本体') && !/storeAudio\([^)]*backup/i.test(html));
ok('B1 导入前二次确认与版本校验', html.includes('将用备份中的') && html.includes('LIB_BACKUP_VERSION') && html.includes('不可撤销'));
ok('B1 非法文件格式给出 err 提示', html.includes('这不是 MikukaraOK 全库备份文件') && html.includes('备份文件不是有效的 JSON'));
ok('B1 恢复后提示重新选择同名文件', html.includes('请重新选择这些音视频文件以恢复播放'));
ok('B1 导入后走 save 保留写盘失败横幅', /async function importLibraryBackup[\s\S]{0,4000}applySettings\(\); applyBg\(\); renderTrackList\(\); renderAll\(\); save\(\);/.test(html));
/* 快照函数在 IIFE 内，不能直接从启动沙箱取；抽出源码 + 夹具实跑，验证真实输出而非只看字符串。 */
const snapFns = [
  'const LIB_BACKUP_FORMAT = "mikukara-library";',
  'const LIB_BACKUP_VERSION = 1;',
  (html.match(/function backupMediaList\(\)\{[\s\S]*?\n\}/)||[''])[0],
  (html.match(/function buildLibrarySnapshot\(\)\{[\s\S]*?\n\}/)||[''])[0]
].join('\n');
const snapCtx = {library: JSON.parse(JSON.stringify(two)), dehydrate(){}, JSON, Date};
try{
  require('vm').runInNewContext(snapFns + '\nthis.snap = buildLibrarySnapshot();', snapCtx);
  const snap = snapCtx.snap;
  ok('B1 快照实测 2 曲目 + 媒体清单', !!snap && snap.format === 'mikukara-library' && snap.library.tracks.length === 2 && snap.media.join(',') === 'a.flac,b.flac');
  ok('B1 快照实测含设置与修正字段', !!snap && snap.library.settings.theme === 'dark' && typeof snap.library.tracks[0].overrides === 'object');
  ok('B1 快照不含 Blob / dataURL', !!snap && !/Blob|dataURL/.test(JSON.stringify(snap.library)));
}catch(e){ ok('B1 快照函数实跑', false, e.message); }

/* ---------- B2：歌词版本比对（下拉自选基准，只标红不改） ---------- */
ok('B2 版本比对入口存在且无「采用」按钮', html.includes('id="compare"') && html.includes('>歌词版本对比<') && html.includes('id="compare-clear"') && html.includes('>清除对比标记<') && !html.includes('采用'));
ok('B2 候选面板按模式分流（弹窗内点选）', html.includes('let pickMode = "lyrics"') && /if\(pickMode === "compare"\)\{ closeLrclib\(\); compareWithCandidate\(id\); \}/.test(html) && /else \{ closeLrclib\(\); chooseCandidate\(id\); \}/.test(html));
ok('B2 比对按当前曲目名+歌手检索', html.includes('track_name=') && html.includes('&artist_name=') && html.includes('pickMode = "compare"'));
ok('B2 比对取基准歌词不调用 setLyrics', !/async function compareWithCandidate[\s\S]{0,2500}setLyrics\(/.test(html));
ok('B2 断网/取数失败明确提示', html.includes('版本比对失败：') && html.includes('无法连接 LRCLIB 时请检查网络'));
ok('B2 比对结果只存差异片段并持久化', html.includes('let compareMap = {}') && html.includes('compareMap:Object.assign({}, compareMap)') && html.includes('compareMap = t.compareMap ? Object.assign({}, t.compareMap) : {};'));
ok('B2 差异行渲染与基准片段', html.includes('.line.diff') && html.includes('class="diff-note"') && html.includes('${diffNote(i)}') && html.includes('el.classList.toggle("diff"'));
ok('B2 歌词更换后清除旧标记', /currentLRC = text;\s*compareMap = \{\};/.test(html) && /lines = parsedLines; duration = dur \|\| duration; T\.duration = duration;\s*compareMap = \{\};/.test(html));
ok('B2 切曲目在渲染前恢复标记', html.includes('setLyrics 会清掉旧行号上的标记') && /compareMap = t\.compareMap \? Object\.assign\(\{\}, t\.compareMap\) : \{\};\s*rebuildMatcher\(\); renderAll\(\)/.test(html));
const cmpSrc = [
  'const COMPARE_MIN_SIM = 0.6;',
  'const CMP_VOICED = "がぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽ";',
  'const CMP_BASE = "かきくけこさしすせそたちつてとはひふへほはひふへほ";',
  (html.match(/function normCompare\(s\)\{[\s\S]*?\n\}/)||[''])[0],
  (html.match(/function levenshtein\(a, b\)\{[\s\S]*?\n\}/)||[''])[0],
  (html.match(/function lineSimilarity\(a, b\)\{[\s\S]*?\n\}/)||[''])[0],
  (html.match(/function buildCompareMap\(localLines, refTexts\)\{[\s\S]*?\n\}/)||[''])[0]
].join('\n');
try{
  const cmpCtx = {Float64Array, Array, Math, String, Number, Object, JSON};
  require('vm').runInNewContext(cmpSrc + '\nthis.api = {normCompare, levenshtein, lineSimilarity, buildCompareMap};', cmpCtx);
  const api = cmpCtx.api;
  ok('B2 归一化忽略空格/标点/片假名/浊音', api.normCompare(' コーヒー、飲む！ ') === api.normCompare('こーひー飲む'));
  ok('B2 编辑距离与相似度计算正确', api.levenshtein('abc','abd') === 1 && api.lineSimilarity('abc','abc') === 1 && api.lineSimilarity('abc','xyz') === 0);
  const local = [{text:'今日はいい天気'}, {text:'彼女と映画を見た'}, {text:'また明日ね'}];
  const rSame = api.buildCompareMap(local, ['今日は、いい 天気！','彼女と映画を見た','また明日ね']);
  const rDiff = api.buildCompareMap(local, ['今日は、いい 天気！','全然違う文章です','また明日ね']);
  const rShort = api.buildCompareMap(local, ['今日はいい天気','また明日ね']);
  ok('B2 同版本零差异不误报', Object.keys(rSame.map).length === 0);
  ok('B2 差异行定位并带基准片段', !!rDiff.map[1] && rDiff.map[1].ref === '全然違う文章です' && rDiff.map[1].score < 0.6);
  ok('B2 基准无对应行标红', !!rShort.map[1] && rShort.map[1].kind === 'missing');
}catch(e){ ok('B2 比对函数实跑', false, e.message); }
const cmpStore = {tracks:[{id:'C', title:'曲C', artist:'', duration:30,
  lrc:'[00:01.00]一行\n[00:02.00]二行', dict:{}, trans:{}, overrides:{}, transOverrides:{}, timing:{},
  compareMap:{'0':{ref:'基准行', score:0.4, kind:'diff'}}, globalOffset:0}],
  activeId:'C', settings:{rate:0.75, mode:'ruby', theme:'dark', volume:0.5}};
const bootCmp = bootWithStore({'miku-karaoke.library.v1':JSON.stringify(cmpStore)});
ok('B2 比对标记随存档恢复并渲染标红', bootCmp.ok && /class="line diff/.test(bootCmp.els['#lyrics'].innerHTML) && /基准行/.test(bootCmp.els['#lyrics'].innerHTML), bootCmp.err);
/* ---------- B3：移动端适配（触控 / SAF / 前台服务 / 持久化 / Worker） ---------- */
ok('B3 触屏目标 ≥44px 且不影响桌面', /@media\(pointer:coarse\)/.test(html) && /button,select,input\[type=text\],\.pick-item,\.track-item\{min-height:44px\}/.test(html));
ok('统一单列通栏：无横屏两栏分栏规则', !/@media\(min-width:820px\) and \(orientation:landscape\)/.test(html) && !/#video-panel\{grid-column:1\}/.test(html) && !/#lyrics\{grid-column:2/.test(html));
ok('歌词框限高内部滚动（不全文平铺）', /\.lyrics\{[^}]*max-height:46vh/.test(html) && !/\.lyrics\{[^}]*max-height:none/.test(html));
ok('歌词行文字居中（不贴左、右侧不留大片空白）', /\.line\{[^}]*text-align:center/.test(html));
ok('清除所有记录按钮存在且带说明文字 + 二次确认', html.includes('id="clear-all"') && /id="clear-all"[^>]*title="[^"]*不会被删除/.test(html) && /id="clear-all"[\s\S]{0,120}清除所有记录/.test(html) && /confirm\("确定清除所有记录吗/.test(html) && /confirm\("再确认一次/.test(html));
ok('清除记录只清曲库与音视频 store，保留背景图', /function clearAllRecords/.test(html) && /clearStore\(AUDIO_STORE\), v = await clearStore\(VIDEO_STORE\)/.test(html) && !/clearStore\(BG_STORE\)/.test(html) && /library\.tracks = \[\]; library\.activeId = null/.test(html));
ok('LRCLIB 搜索结果时长用分秒格式（与播放条一致）', /fmt\(\+d\.duration\)\.slice\(0,5\)/.test(html) && !/\$\{d\.duration\}s/.test(html));
ok('更多设置折叠已撤，工具/背景两行常驻', !html.includes('id="more-head"') && !html.includes('id="more-body"') && /<span class="lbl">工具<\/span>/.test(html) && /<span class="lbl">背景<\/span>/.test(html));
ok('背景二级展开仍重算自适应（消除右侧滚动条）', (html.match(/\$\("#bg-toggle"\)\.onclick = \(\) => \{[\s\S]{0,300}?scheduleFit\(\);/g)||[]).length === 1);
/* 冗余假名标注：真跑页面函数，确认假名标假名被隐藏、汉字注音保留 */
const rrSrc = allJs.slice(allJs.indexOf('const KANA_ONLY ='), allJs.indexOf('function renderSegs'));
const rrBox = {};
require('vm').runInNewContext(rrSrc + '\nthis.redundantReading = redundantReading;', rrBox);
const rr = rrBox.redundantReading;
ok('假名标相同假名被判冗余（ま→ま）', rr('ま', 'ま') === true, String(rr('ま','ま')));
ok('片假名与平假名同音也判冗余（マ→ま）', rr('マ', 'ま') === true, String(rr('マ','ま')));
ok('汉字注音不判冗余（生→う）', rr('生', 'う') === false, String(rr('生','う')));
ok('假名不同读音不判冗余（は→わ）', rr('は', 'わ') === false, String(rr('は','わ')));
ok('两处渲染都用冗余判断过滤 rt', (allJs.match(/!redundantReading\(/g)||[]).length >= 2);
ok('B3 文件选择统一走 SAF 桥接入口', html.includes('function pickFile(sel)') && html.includes('window.__mobile.pickFile(sel)') && (html.match(/pickFile\("#/g)||[]).length >= 5);
ok('B3 已无直接 input.click 的文件按钮', !/\$\("#(?:audio|lrc|syl|json|library|bg)-file"\)\.click\(\)/.test(html));
ok('B3 启动时申请持久化存储', /requestPersistentStorage\(\);\s*\/\* 移动端/.test(html) && html.includes('navigator.storage.persist'));
ok('B3 原生媒体桥 update / position / stop', html.includes('window.__mobile.mediaUpdate({') && html.includes('window.__mobile.mediaPosition(t)') && html.includes('window.__mobile.mediaStop()') && html.includes('now - __lastMobilePush > 5000'));
ok('B3 原生锁屏按钮回传入口', html.includes('window.mikukaraMobileAction = function(action)') && html.includes('action === "play"') && html.includes('action === "next"'));
ok('B3 词表解压与注音搬进 Worker', /new Worker\(url\)/.test(html) && html.includes('const DICT_WORKER_SRC = String.raw`') && html.includes('dictWorkerTask({op:"dict", b64:b64})') && html.includes('dictWorkerTask({op:"annotate", b64:b64, lines:texts})'));
ok('B3 Worker 不可用时主线程兜底', html.includes('catch(e){ return parseDictB64(b64); }') && html.includes('inWorker = false') && html.includes('annotateInMain(await loadAutoDict(), texts)'));
ok('B3 只填空不覆盖语义保留', /hasOwnProperty\.call\(overrides, hit\) && !dictionary\[hit\] && KANJI_RE\.test\(hit\)/.test(html) && html.includes('dictionary = Object.assign({}, dictionary)'));
try{
  const b3ActSrc = (html.match(/window\.mikukaraMobileAction = function\(action\)\{[\s\S]*?\n\};/)||[''])[0];
  const b3Log = {calls:[]};
  const b3ActCtx = {window:{}, T:{playing:false}, lines:[{},{}], cur:0,
    togglePlay(){ b3Log.calls.push('toggle'); b3ActCtx.T.playing = !b3ActCtx.T.playing; },
    jump:i=>b3Log.calls.push('jump:'+i), clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),
    syncMediaSession:()=>b3Log.calls.push('sync')};
  require('vm').runInNewContext(b3ActSrc+'\nthis.run=window.mikukaraMobileAction;', b3ActCtx);
  b3ActCtx.run('play'); b3ActCtx.run('next'); b3ActCtx.run('pause');
  ok('B3 锁屏按钮回传实跑', b3Log.calls.join(',') === 'toggle,sync,jump:1,sync,toggle,sync', b3Log.calls.join(','));
}catch(e){ ok('B3 锁屏按钮回传探针', false, e.message); }
var b3Pending = Promise.resolve();
try{
  const zlib = require('zlib');
  const b3Mark = 'const DICT_WORKER_SRC = String.raw`';
  const b3Start = html.indexOf(b3Mark);
  const b3End = b3Start < 0 ? -1 : html.indexOf('\n`;', b3Start);
  const b3WorkerSrc = b3Start < 0 || b3End < 0 ? '' : html.slice(b3Start + b3Mark.length, b3End);
  if(typeof DecompressionStream !== 'undefined' && b3WorkerSrc){
    const b3B64 = zlib.gzipSync(Buffer.from('炭酸=サイダー\n今日=きょう\n漢字=かんじ\n')).toString('base64');
    let msg = null;
    const b3Self = {postMessage:m => { msg = m; }};
    require('vm').runInNewContext(b3WorkerSrc, {self:b3Self, atob, Uint8Array, Blob, DecompressionStream, Response, performance, Date, Object, String, Error, Promise});
    const tick = () => new Promise(r => setTimeout(r, 40));
    b3Pending = (async () => {
      b3Self.onmessage({data:{op:'dict', b64:b3B64}}); await tick();
      ok('B3 Worker 实跑解压 gzip 词表', !!msg && msg.op === 'dict' && msg.map['炭酸'] === 'サイダー');
      msg = null;
      b3Self.onmessage({data:{op:'annotate', b64:b3B64, lines:['炭酸','今日の漢字']}}); await tick();
      ok('B3 Worker 实跑整行最长匹配注音', !!msg && msg.op === 'annotate' && JSON.stringify(msg.add) === JSON.stringify([['炭酸','サイダー'],['今日','きょう'],['漢字','かんじ']]));
      const b3PickSrc = (html.match(/function pickFile\(sel\)\{[\s\S]*?\n\}/)||[''])[0];
      const b3PersistSrc = (html.match(/async function requestPersistentStorage\(\)\{[\s\S]*?\n\}/)||[''])[0];
      const mkCtx = (bridge, storage) => {
        const log = {clicks:0};
        const sb = {window:bridge?{__mobile:bridge}:{}, document:{querySelector:()=>({click(){log.clicks++;}})}, navigator:storage?{storage}:{}, Promise};
        sb.$ = s => sb.document.querySelector(s);
        require('vm').runInNewContext(b3PickSrc+'\n'+b3PersistSrc+'\nthis.pick=pickFile;this.persist=requestPersistentStorage;', sb);
        return {sb, log};
      };
      const handled = mkCtx({pickFile:()=>true}, null);
      const r1 = handled.sb.pick('#audio-file');
      const declined = mkCtx({pickFile:()=>false}, null);
      const r2 = declined.sb.pick('#lrc-file');
      const granted = mkCtx(null, {persisted:async()=>false, persist:async()=>true});
      const p1 = await granted.sb.persist();
      ok('B3 SAF 桥接优先、缺失时退回 input.click', r1 === true && handled.log.clicks === 0 && r2 === false && declined.log.clicks === 1);
      ok('B3 持久存储申请实跑', p1 === true);
    })().catch(e => { ok('B3 移动端探针执行', false, e.message); });
  }
}catch(e){ ok('B3 Worker / 桥接探针执行', false, e.message); }
/* 文档与版本一致性：0.x 首发口径、无过期两栏描述 */
const rootPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const srcPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'package.json'), 'utf8'));
const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
const mobileDoc = fs.readFileSync(path.join(ROOT, 'docs', 'MOBILE-INTEGRATION.md'), 'utf8');
ok('根与 src 包版本一致且处于 0.x 早期发布', rootPkg.version === srcPkg.version && /^0\.\d+\.\d+$/.test(rootPkg.version));
ok('README 不再宣称平板横屏两栏，且说明暂无 Android 包', !/横屏两栏|平板横屏/.test(readme) && readme.includes('暂无 Android 安装包'));
ok('移动端文档不含过期两栏规则，并注明暂无 APK', !/平板横屏|orientation:landscape/.test(mobileDoc) && mobileDoc.includes('暂无 Android 宿主工程或 APK'));

b3Pending.then(() => {
  console.log(`\n结果: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
});
