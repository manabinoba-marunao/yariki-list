// ========================================
// やりきリスト — Google Apps Script
// ========================================

const SHEET_NAME_RECORDS  = '記録';
const SHEET_NAME_STUDENTS = '生徒マスタ';
const SHEET_NAME_PINS     = '暗証番号';
const SHEET_NAME_BOSS     = 'ボス設定';
const SHEET_NAME_DAMAGE   = 'ダメージログ';
const SHEET_NAME_EXP      = 'EXPボーナス';

function formatDate(d) {
  if (!d) return '';
  const date = new Date(d);
  if (isNaN(date.getTime())) return String(d);
  const y = date.getFullYear();
  const m = String(date.getMonth()+1).padStart(2,'0');
  const day = String(date.getDate()).padStart(2,'0');
  return y+'-'+m+'-'+day;
}

function doGet(e) {
  return handleRequest(e);
}
function doPost(e) {
  const _rr = readRangeRoute_(e); if (_rr) return _rr;
  return handleRequest(e);
}

function handleRequest(e) {
  const params = e.parameter || {};
  const body   = (() => {
    try { return JSON.parse(e.postData?.contents || '{}'); } catch { return {}; }
  })();
  const action = params.action || body.action;

  let result;
  try {
    switch (action) {
      case 'getStudents':   result = getStudents();             break;
      case 'saveRecord':    result = saveRecord(body);          break;
      case 'getRecords':    result = getRecords(body);          break;
      case 'verifyPin':     result = verifyPin(body);           break;
      case 'getAllRecords':  result = getAllRecords(body);        break;
      case 'getBoss':       result = getBoss();                 break;
      case 'saveDamage':    result = saveDamage(body);          break;
      case 'getDamageLog':  result = getDamageLog(body);        break;
      case 'getDefeats':    result = getDefeats(body);          break;
      case 'getShield':     result = { ok: true, shield: finalShield_() }; break;
      case 'updateBossHp':  result = updateBossHp(body);        break;
      case 'grantBossExp':  result = grantBossExp(body);        break;
      case 'getExpBonus':   result = getExpBonus(body);         break;
      case 'clearDefeated': result = clearDefeated(body);       break;
      // ── 敵の攻撃・アイテム ──
      case 'getStatuses':   result = getStatuses();             break;
      case 'rollAttack':    result = rollAttack(body);          break;
      case 'breakSpell':    result = breakSpell(body);          break;
      case 'giveCandy':     result = giveCandy(body);           break;
      case 'throwCandy':    result = throwCandy(body);          break;
      case 'sayThanks':     result = sayThanks(body);           break;
      // ── 学習管理(タイマー・目標・期末) ──
      case 'saveStudy':     result = saveStudy_(body);          break;
      case 'getStudy':      result = getStudy_(body);           break;
      case 'getAllStudy':   result = getAllStudy_();            break;
      // ── ガチャ券 ──
      case 'getTickets':    result = getTicketsV2_(body);         break;
      case 'useTickets':    result = useTickets(body);          break;
      default:              result = { ok: false, error: 'unknown action' };
    }
  } catch(err) {
    result = { ok: false, error: err.message };
  }

  return ContentService
    .createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}

// ── スプレッドシート取得 ──
function getSheet(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    // ヘッダ設定
    if (name === SHEET_NAME_RECORDS) {
      sheet.appendRow(['生徒ID','日付','習慣1','習慣2','習慣3','習慣4','習慣5','習慣6','記録日時']);
    } else if (name === SHEET_NAME_STUDENTS) {
      sheet.appendRow(['ID','名前','学年','ニックネーム','習慣1','習慣2','習慣3','習慣4','習慣5','習慣6']);
    } else if (name === SHEET_NAME_PINS) {
      sheet.appendRow(['生徒ID','PIN']);
    } else if (name === SHEET_NAME_DAMAGE) {
      sheet.appendRow(['日付','生徒ID','ニックネーム','ダメージ','会心の一撃','習慣達成数','記録日時']);
    } else if (name === SHEET_NAME_EXP) {
      sheet.appendRow(['生徒ID','ニックネーム','ボーナスEXP','理由','日付']);
    } else if (name === SHEET_NAME_BOSS) {
      sheet.appendRow(['ボス名','HP','期間','レベル','現在HP','画像URL']);
      sheet.appendRow(['8月の大魔王',10000,'2026/8/1〜31',1,10000,'']);
    }
  }
  return sheet;
}

// ── 生徒一覧取得 ──
function getStudents() {
  const sheet = getSheet(SHEET_NAME_STUDENTS);
  const rows  = sheet.getDataRange().getValues();
  if (rows.length <= 1) return { ok: true, students: [] };

  const students = rows.slice(1).map(r => ({
    id:       r[0],
    name:     r[1],
    grade:    r[2],
    nickname: r[3] || r[1],
    habits:   [r[4],r[5],r[6],r[7],r[8],r[9]].filter(h => h !== '' && h !== null),
  }));
  return { ok: true, students };
}

// ── 記録保存 ──
function saveRecord(body) {
  const { studentId, date, records } = body;
  if (!studentId || !date || !records) return { ok: false, error: '必須パラメータ不足' };

  const sheet = getSheet(SHEET_NAME_RECORDS);
  const rows  = sheet.getDataRange().getValues();

  // 同じ生徒・同じ日付の行を探して更新
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === String(studentId) && formatDate(rows[i][1]) === date) {
      sheet.getRange(i+1, 3, 1, 8).setValues([[
        records[0]??'', records[1]??'', records[2]??'',
        records[3]??'', records[4]??'', records[5]??'',
        '', new Date().toLocaleString('ja-JP')
      ]]);
      return { ok: true, updated: true };
    }
  }

  // 新規追加
  sheet.appendRow([
    studentId, date,
    records[0]??'', records[1]??'', records[2]??'',
    records[3]??'', records[4]??'', records[5]??'',
    new Date().toLocaleString('ja-JP')
  ]);
  return { ok: true, updated: false };
}

// ── 特定生徒の記録取得 ──
function getRecords(body) {
  const { studentId, days } = body;
  if (!studentId) return { ok: false, error: '生徒IDが必要です' };

  const sheet = getSheet(SHEET_NAME_RECORDS);
  const rows  = sheet.getDataRange().getValues();

  // 過去N日分のみ返す
  const limit = days || 30;
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - limit);

  const result = {};
  rows.slice(1).forEach(r => {
    if (String(r[0]) !== String(studentId)) return;
    const date = formatDate(r[1]);
    if (!date) return;
    result[date] = [
      r[2]===1?1:r[2]===0?0:null,
      r[3]===1?1:r[3]===0?0:null,
      r[4]===1?1:r[4]===0?0:null,
      r[5]===1?1:r[5]===0?0:null,
      r[6]===1?1:r[6]===0?0:null,
      r[7]===1?1:r[7]===0?0:null,
    ];
  });
  return { ok: true, records: result };
}

// ── 全生徒の記録取得（先生用） ──
function getAllRecords(body) {
  const { days } = body;
  const sheet = getSheet(SHEET_NAME_RECORDS);
  const rows  = sheet.getDataRange().getValues();
  const limit = days || 30;

  const result = {};
  rows.slice(1).forEach(r => {
    const sid  = String(r[0]);
    const date = formatDate(r[1]);
    if (!sid || !date) return;
    if (!result[sid]) result[sid] = {};
    result[sid][date] = [
      r[2]===1?1:r[2]===0?0:null,
      r[3]===1?1:r[3]===0?0:null,
      r[4]===1?1:r[4]===0?0:null,
      r[5]===1?1:r[5]===0?0:null,
      r[6]===1?1:r[6]===0?0:null,
      r[7]===1?1:r[7]===0?0:null,
    ];
  });
  return { ok: true, records: result };
}

// ── 暗証番号確認 ──
function verifyPin(body) {
  const { studentId, pin } = body;
  if (!studentId || !pin) return { ok: false, error: 'パラメータ不足' };

  const sheet = getSheet(SHEET_NAME_PINS);
  const rows  = sheet.getDataRange().getValues();

  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === String(studentId)) {
      return { ok: true, valid: String(rows[i][1]) === String(pin) };
    }
  }
  return { ok: false, error: '生徒が見つかりません' };
}

// ── ボス情報取得 ──
function getBoss() {
  const sheet = getSheet(SHEET_NAME_BOSS);
  // 最後の行が討伐済み（先生が手で討伐にした場合など）なら、次の敵をすぐ出す
  const lr = sheet.getLastRow();
  if (lr > 1 && sheet.getRange(lr, 8).getValue() === 'YES') {
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      const lr2 = sheet.getLastRow();
      if (sheet.getRange(lr2, 8).getValue() === 'YES') spawnNextEnemy(sheet, lr2);
    } finally {
      lock.releaseLock();
    }
  }
  const heal = finalNightHeal_(sheet);   // ハロウィンの大魔王:夜のあいだの回復
  const rows  = sheet.getDataRange().getValues();
  if (rows.length <= 1) return { ok: true, boss: null };
  // 最新行（最後の行）をボスとして返す
  const r = rows[rows.length - 1];
  // 直前に討伐されたボスがいれば、演出表示用に情報を返す
  let previousDefeat = null;
  if (rows.length >= 3) {
    const pr = rows[rows.length - 2];
    if (pr[7] === 'YES') {
      previousDefeat = { name: pr[0] || '', hero: pr[8] || '', treasure: pr[6] || '' };
    }
  }
  // ここ10日に倒された大魔王(雑魚以外)。名前が同じでも倒した日時で見分けて、まだ演出を見ていない子に見せる
  const recentBossDefeats = [];
  const since = Date.now() - 10 * 86400000;
  rows.slice(1).forEach(x => {
    if (x[7] !== 'YES' || String(x[9]).indexOf('mob') === 0) return;
    const at = x[11] instanceof Date ? x[11].getTime() : (x[11] ? new Date(x[11]).getTime() : 0);
    const dup = rows.slice(1).filter(y => String(y[0]) === String(x[0])).length > 1;   // 同じ名前の敵が2行以上(復活など)
    if (at && at >= since) recentBossDefeats.push({ name: String(x[0] || ''), hero: String(x[8] || ''), treasure: String(x[6] || ''), at: at, dup: dup });
  });
  return { ok: true, previousDefeat, recentBossDefeats: recentBossDefeats.slice(-3), boss: {
    name:      r[0],
    hp:        r[1],
    period:    r[2],
    level:     r[3],
    currentHp: (r[4] === '' || r[4] === null) ? r[1] : r[4], // 現在HPが空欄なら最大HPとして扱う
    imageUrl:  r[5] || '',
    treasure:  r[6] || '',
    defeated:  r[7] === 'YES',
    hero:      r[8] || '',
    type:      r[9] || 'boss',
    attack:    r[10] || '',   // K列: 攻撃テーマ（例：ハロウィン）
    team:      r[7] !== 'YES' ? teamShield_(r[0], r[2], r[9]) : null,   // みんなの結界(全員で攻撃しないと倒せない)
    shield:    String(r[9]) === FINAL_TYPE && r[7] !== 'YES' ? finalShield_() : null,
    seal:      String(r[9]) === KIMATSU_TYPE && r[7] !== 'YES' ? kimatsuSeals_() : null,   // 期末の誘魔:5つの誘いの盾
    heal:      heal,
    flinch:    bossFlinch_(String(r[0])),
  }};
}

// ── ダメージ記録保存 ──
function saveDamage(body) {
  const { studentId, nickname, damage, isCrit, habitsDone } = body;
  const subject = String(body.subject || '');   // マル単の魔法の教科(英語・数学・国語・理科・社会)。期末の誘魔の盾に使う
  if (!studentId || !damage) return { ok: false, error: 'パラメータ不足' };
  const sheet = getSheet(SHEET_NAME_DAMAGE);
  const now = new Date();
  const date = Utilities.formatDate(now, 'Asia/Tokyo', 'yyyy-MM-dd');

  // 1日1回制限は「やりきリストの習慣(打撃・斬撃)」だけ。
  // マル単の魔法(habitsDone='マル単')と自習室の召喚(habitsDone='召喚')は、1日に何回でも記録できる(上限はアプリ側で管理)
  const isExtra = (habitsDone === 'マル単' || habitsDone === '召喚');
  if (!isExtra) {
    const rows = sheet.getDataRange().getValues();
    const alreadySubmitted = rows.slice(1).some(r =>
      String(r[1]) === String(studentId) && formatDate(r[0]) === date && Number(r[3]) > 0 && r[5] !== 'マル単' && r[5] !== '召喚'
    );
    if (alreadySubmitted) return { ok: false, error: '今日はすでに攻撃済みです' };
  }

  sheet.appendRow([date, studentId, nickname||'', damage, isCrit?'YES':'NO', habitsDone||0, now.toLocaleString('ja-JP'), subject]);

  // 攻撃した日は一定の確率でお菓子をひろう
  let drop = false;
  let candies = null;
  if (isExtra) return { ok: true, drop, candies };   // お菓子は習慣の攻撃のときだけ
  let dropRate = CANDY_DROP_RATE;
  try {
    const st = getStatusSheet();
    const { values } = findStatusRow(st, studentId, nickname);
    if (rowToStatus(values, todayStr()).status === 'ghost') dropRate = Math.min(1, CANDY_DROP_RATE * 2); // おばけはお菓子を見つけやすい
  } catch (e) {}
  if (Math.random() < dropRate) {
    const r = addCandy(studentId, nickname, 1);
    drop = r.added > 0;
    candies = r.candies;
  }
  return { ok: true, drop, candies };
}

// ── 今日のダメージログ取得 ──
function getDamageLog(body) {
  const sheet = getSheet(SHEET_NAME_DAMAGE);
  const rows = sheet.getDataRange().getValues();
  const now = new Date();
  const today = Utilities.formatDate(now, 'Asia/Tokyo', 'yyyy-MM-dd');
  const month = today.slice(0, 7);

  // 全ログを返す（formatDateで正規化）
  const logs = rows.slice(1)
    .filter(r => r[0])
    .map(r => ({
      date:       formatDate(r[0]),
      studentId:  r[1],
      nickname:   r[2],
      damage:     r[3],
      isCrit:     r[4] === 'YES',
      habitsDone: r[5],
      time:       r[6],
      subject:    r[7] || '',
    }))
    .reverse()
    .slice(0, 100);

  // 今月の生徒ごとの合計(打撃・斬撃 / 魔法)— ランキング用
  const monthTotals = {};
  const kStart = kimatsuStart_();
  rows.slice(1).forEach(r => {
    if (kStart && r[5] !== 'マル単' && r[5] !== '召喚' && formatDate(r[0]) >= kStart && kimatsuActive_()) return;   // 期末の誘魔には習慣の攻撃が効かない(ランキングにも入れない)
    if (!r[0] || formatDate(r[0]).slice(0, 7) !== month) return;
    const id = String(r[1]); const t = monthTotals[id] = monthTotals[id] || { hit: 0, magic: 0 };
    if (r[5] === 'マル単') t.magic += Number(r[3]) || 0; else if (r[5] !== '召喚') t.hit += Number(r[3]) || 0;
  });

  // 今日の合計ダメージ（formatDateで正規化して比較）
  const todayTotal = rows.slice(1)
    .filter(r => r[0] && formatDate(r[0]) === today)
    .reduce((sum, r) => sum + (Number(r[3]) || 0), 0);

  // 月間合計ダメージ
  const monthTotal = rows.slice(1)
    .filter(r => r[0] && formatDate(r[0]).slice(0, 7) === month)
    .reduce((sum, r) => sum + (Number(r[3]) || 0), 0);

  return { ok: true, logs, todayTotal, monthTotal, monthTotals };
}

// ── ボスHP更新 ──
function updateBossHp(body) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    return updateBossHpLocked(body);
  } finally {
    lock.releaseLock();
  }
}

function updateBossHpLocked(body) {
  const { heroName, heroId } = body;
  const sheet = getSheet(SHEET_NAME_BOSS);
  let lastRow = sheet.getLastRow();
  if (lastRow <= 1) return { ok: false, error: 'ボスが設定されていません' };

  // 最後の行がすでに討伐済み（先生が手で討伐にした／同時にトドメ等）なら、先に次の敵を出す
  if (sheet.getRange(lastRow, 8).getValue() === 'YES') {
    spawnNextEnemy(sheet, lastRow);
    lastRow = sheet.getLastRow();
  }

  // damage が送られてきたら、シート上の現在HPから引き算する（同時に攻撃しても数字がずれない）
  const prevRaw = sheet.getRange(lastRow, 5).getValue();
  const prevHp = (prevRaw === '' || prevRaw === null) ? Number(sheet.getRange(lastRow, 2).getValue()) : Number(prevRaw);
  let currentHp = body.currentHp;
  // 期末の誘魔:心の奥の誘いには、学びの魔法(マル単)と召喚しか届かない。習慣の攻撃(source='habit')は効かない
  const lastType = String(sheet.getRange(lastRow, 10).getValue());
  if (lastType === KIMATSU_TYPE && String(body.source || '') === 'habit') {
    return { ok: true, currentHp: prevHp, defeated: false, immune: true, seal: kimatsuSeals_(), counters: [] };
  }
  if (body.damage !== undefined && body.damage !== null) {
    currentHp = Math.max(0, prevHp - (Number(body.damage) || 0));
  }
  // ハロウィンの大魔王:まだ一度も戦っていない仲間がいる間は「結界」でHPがある所から下がらない
  let shieldInfo = null;
  if (String(sheet.getRange(lastRow, 10).getValue()) === FINAL_TYPE) {
    shieldInfo = finalShield_();
    if (shieldInfo.floor > 0 && currentHp < shieldInfo.floor) currentHp = Math.min(prevHp, shieldInfo.floor);
  }
  // 期末の誘魔:割れていない「誘いの盾」1枚につき KIMATSU_SEAL_FLOOR だけ、HPがそこから下がらない
  let sealInfo = null;
  if (lastType === KIMATSU_TYPE) {
    sealInfo = kimatsuSeals_();
    if (sealInfo.floor > 0 && currentHp < sealInfo.floor) currentHp = Math.min(prevHp, sealInfo.floor);
  }
  // みんなの結界:大魔王はいつも、全員が攻撃しないと倒せない
  //  (答えは shield ではなく team で返す。shield で返すと、古い画面が「結界が消えたら一撃で倒す」処理をしてしまうため)
  const teamInfo = teamShield_(sheet.getRange(lastRow, 1).getValue(), sheet.getRange(lastRow, 3).getValue(), lastType);
  if (teamInfo && teamInfo.floor > 0 && currentHp < teamInfo.floor) currentHp = Math.min(prevHp, teamInfo.floor);
  sheet.getRange(lastRow, 5).setValue(currentHp);

  // 討伐された場合は英雄名と討伐フラグを記録して、次の敵を出す
  if (currentHp <= 0 && heroName) {
    const killedName = String(sheet.getRange(lastRow, 1).getValue());
    const killedTreasure = String(sheet.getRange(lastRow, 7).getValue() || '');
    const killedType = String(sheet.getRange(lastRow, 10).getValue() || '');
    sheet.getRange(lastRow, 8).setValue('YES');    // H列: 討伐フラグ
    sheet.getRange(lastRow, 9).setValue(heroName); // I列: 英雄名
    const defeatedAt = new Date();
    sheet.getRange(lastRow, 12).setValue(defeatedAt); // L列: 討伐した日時(討伐図鑑用)
    if (heroId) sheet.getRange(lastRow, 13).setValue(String(heroId)); // M列: 英雄の生徒ID
    // モブを倒した英雄はお菓子を1個ゲット
    if (killedType.indexOf('mob') === 0 && heroId) addCandy(heroId, heroName, 1);
    // ボス(モブ以外)にとどめを刺した英雄はガチャ券1枚(11/1から)
    if (killedType.indexOf('mob') !== 0 && heroId && gachaToday_() >= GACHA_START) gachaLog_(heroId, heroName, 'とどめ', 1, killedName);
    if (killedType === KIMATSU_TYPE) PropertiesService.getScriptProperties().deleteProperty('KIMATSU_START');
    spawnNextEnemy(sheet, lastRow);
    return { ok: true, currentHp: 0, defeated: true, bossName: killedName, treasure: killedTreasure, defeatedAt: defeatedAt.getTime() };
  }

  // 大魔王は攻撃されるたびに反撃する（モブは反撃しない）
  const counters = [];
  const enemyType = String(sheet.getRange(lastRow, 10).getValue() || 'boss');
  const flinch = bossFlinch_(String(sheet.getRange(lastRow, 1).getValue()));
  if (body.damage !== undefined && body.damage !== null && enemyType.indexOf('mob') !== 0 && !flinch) {   // 飴でひるんでいる間は反撃しない
    for (let i = 0; i < COUNTER_TARGETS; i++) {
      const c = bossCounterAttack(
        String(sheet.getRange(lastRow, 1).getValue()),
        String(sheet.getRange(lastRow, 11).getValue() || ''),
        heroName,
        heroId
      );
      if (c) counters.push(c);
    }
  }
  return { ok: true, currentHp, defeated: false, counter: counters[0] || null, counters, team: teamInfo, shield: shieldInfo, seal: sealInfo, flinch: flinch };
}

// 倒された敵の次を出す：大魔王 → 覚醒した大魔王、それ以外 → ランダムなモブ
function spawnNextEnemy(sheet, lastRow) {
  const period = sheet.getRange(lastRow, 3).getValue();
  const prevLevel = Number(sheet.getRange(lastRow, 4).getValue()) || 1;
  const jakoHp = 3000;
  var prevName = String(sheet.getRange(lastRow, 1).getValue());
  var prevType = String(sheet.getRange(lastRow, 10).getValue());
  var prevAttack = String(sheet.getRange(lastRow, 11).getValue() || '');
  if (prevType.indexOf('mob') !== 0 && prevType !== FINAL_TYPE && prevType !== KIMATSU_TYPE && prevName.indexOf('\u899a\u9192') !== 0) {
    var awkName = '\u899a\u9192\u3057\u305f' + prevName;
    var awkTreasure = '\u9ad8\u7d1a\u30b9\u30a4\u30fc\u30c4\ud83c\udf70';
    var awkImage = String(sheet.getRange(lastRow, 6).getValue()).replace('.png', '_awk.png');
    var spec = AWAKEN_SPEC[prevAttack] || {};   // 月ごとの覚醒ボスのHPとごほうび
    var awkHp = spec.hp || AWAKEN_HP;
    sheet.appendRow([awkName, awkHp, period, prevLevel + 1, awkHp, awkImage, spec.treasure || awkTreasure, '', '', 'boss', prevAttack]);
    return;
  }
  var mobPool = [
    { name: '\u3042\u3084\u3057\u3044\u30b9\u30e9\u30a4\u30e0', key: 'mob_slime' },
    { name: '\u304a\u3053\u308a\u3093\u307c\u30b4\u30d6\u30ea\u30f3', key: 'mob_goblin' },
    { name: '\u3075\u308f\u3075\u308f\u30b4\u30fc\u30b9\u30c8', key: 'mob_ghost' },
    { name: '\u306a\u307e\u3051\u30b3\u30a6\u30e2\u30ea', key: 'mob_bat' }
  ];
  var mob = mobPool[Math.floor(Math.random() * mobPool.length)];
  sheet.appendRow([mob.name, jakoHp, period, prevLevel + 1, jakoHp, '', '', '', '', mob.key]);
}

// ── 討伐図鑑:倒した敵の一覧と、それぞれに攻撃した仲間 ──
function getDefeats(body) {
  const rows = getSheet(SHEET_NAME_BOSS).getDataRange().getValues().slice(1);
  const dmg = getSheet(SHEET_NAME_DAMAGE).getDataRange().getValues().slice(1)
    .filter(r => r[0] && String(r[1]) && String(r[1]) !== 'room')
    .map(r => ({ id: String(r[1]), nick: String(r[2] || '').replace(/\(マル単\)$/, ''), dmg: Number(r[3]) || 0, t: (r[6] instanceof Date) ? r[6].getTime() : new Date(r[6]).getTime() }));
  const out = [];
  rows.forEach((r, i) => {
    if (r[7] !== 'YES') return;
    const at = r[11] instanceof Date ? r[11].getTime() : (r[11] ? new Date(r[11]).getTime() : null);
    // ひとつ前に倒された敵の時刻から数える(「にげた」「復活」の行はとばす)。ハロウィンで復活した大魔王は、その月の初めから数える
    let prev = null;
    if (String(r[9]) === FINAL_TYPE) {
      const m = /(\d{4})\/(\d{1,2})\/(\d{1,2})/.exec(String(r[2] || ''));
      if (m) prev = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime() - 1;
    } else {
      for (let j = i - 1; j >= 0; j--) { if (rows[j][7] === 'YES' && rows[j][11]) { prev = rows[j][11] instanceof Date ? rows[j][11].getTime() : new Date(rows[j][11]).getTime(); break; } }
    }
    let members = null;
    if (at && prev) {
      const m = {};
      dmg.forEach(d => { if (d.t > prev && d.t <= at) { const o = m[d.id] = m[d.id] || { id: d.id, nick: d.nick, dmg: 0 }; o.dmg += d.dmg; } });
      members = Object.values(m).sort((a, b) => b.dmg - a.dmg);
    }
    out.push({ no: i + 1, name: String(r[0] || ''), hp: Number(r[1]) || 0, period: String(r[2] || ''), level: Number(r[3]) || 1, imageUrl: String(r[5] || ''),
      treasure: String(r[6] || ''), hero: String(r[8] || ''), heroId: String(r[12] || ''), type: String(r[9] || 'boss'), at: at, members: members });
  });
  return { ok: true, defeats: out.reverse() };
}

// ── 討伐フラグをリセット ──
function clearDefeated(body) {
  const sheet = getSheet(SHEET_NAME_BOSS);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return { ok: false };
  sheet.getRange(lastRow, 8).setValue('');
  return { ok: true };
}

// ── ボス討伐EXP付与（参加者限定）──
function grantBossExp(body) {
  const { heroStudentId, heroNickname, bossName } = body;
  // 本当に倒されたボスにだけ討伐EXPを付ける（古いアプリが今のボス名で呼んでも付与しない）
  const bossRows = getSheet(SHEET_NAME_BOSS).getDataRange().getValues().slice(1);
  const isDefeated = bossRows.some(r => String(r[0]) === String(bossName) && r[7] === 'YES');
  if (!isDefeated) return { ok: false, error: 'まだ倒されていないボスです', notDefeated: true };
  const now = new Date();
  const today = Utilities.formatDate(now, 'Asia/Tokyo', 'yyyy-MM-dd');
  const month = today.slice(0, 7);

  // 今月ダメージログに記録がある生徒を取得
  const damageSheet = getSheet(SHEET_NAME_DAMAGE);
  const damageRows = damageSheet.getDataRange().getValues();
  const participantIds = new Set();
  const participantNames = {};

  damageRows.slice(1).forEach(r => {
    const date = formatDate(r[0]).slice(0, 7); // 日付セルがDate型でも正しく比較する
    if (date === month && r[1] && Number(r[3]) > 0) {
      participantIds.add(String(r[1]));
      participantNames[String(r[1])] = String(r[2]).replace(/\(マル単\)$/, '');
    }
  });

  // EXPボーナスシートに記録
  const expSheet = getSheet(SHEET_NAME_EXP);
  let grantCount = 0;

  // 同じボスの討伐EXPは1回だけ（各端末で演出を見るたびに重複して付与しない）
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
  const already = expSheet.getDataRange().getValues().slice(1)
    .some(r => String(r[3]).indexOf(`${bossName}討伐`) === 0);
  if (already) return { ok: true, grantCount: 0, alreadyGranted: true };

  participantIds.forEach(sid => {
    const nickname = participantNames[sid] || sid;
    // 英雄はニックネームで判定（演出を見ている人ではなく、トドメを刺した人）
    const isHero = heroNickname ? String(nickname) === String(heroNickname) : String(sid) === String(heroStudentId);
    const exp = isHero ? 800 : 300; // 英雄は300+500=800
    const reason = isHero
      ? `${bossName}討伐英雄ボーナス(+800)`
      : `${bossName}討伐参加ボーナス(+300)`;
    expSheet.appendRow([sid, nickname, exp, reason, today]);
    grantCount++;
  });
  } finally {
    lock.releaseLock();
  }

  return { ok: true, grantCount, participants: Array.from(participantIds) };
}

// ── EXPボーナス取得 ──
function getExpBonus(body) {
  const sheet = getSheet(SHEET_NAME_EXP);
  const rows = sheet.getDataRange().getValues();
  const result = {};

  rows.slice(1).forEach(r => {
    const sid = String(r[0]);
    if (!result[sid]) result[sid] = 0;
    result[sid] += Number(r[2]) || 0;
  });

  return { ok: true, bonuses: result };
}

// ═══════════════════════════════════════════════
// 敵の攻撃・状態異常・お菓子アイテム
// ═══════════════════════════════════════════════
// 「ステータス」シート（自動作成）
//   A:生徒ID B:ニックネーム C:お菓子 D:状態 E:状態の開始日 F:状態の終了日 G:攻撃した敵 H:最終判定日
// 状態: flinch(ひるみ) / pumpkin(ジャック・オ・ランタン) / bat(コウモリ) / cat(黒猫) / ghost(おばけ) / curse(呪い)

const SHEET_NAME_STATUS = 'ステータス';
const AWAKEN_HP         = 120000; // 覚醒ボスのHP
const AWAKEN_SPEC       = {       // テーマ(K列)ごとの、覚醒ボスのHPとごほうび。書いていない月は AWAKEN_HP と高級スイーツ
  '師走': { hp: 270000, treasure: '新年の希望🌅' },
};
const MOB_ATTACK_RATE   = 0.30;   // モブの攻撃が当たる確率
const BOSS_ATTACK_RATE  = 0.25;   // 大魔王の攻撃が当たる確率
const CANDY_DROP_RATE   = 0.40;   // 攻撃した日にお菓子をひろう確率
const CANDY_MAX         = 5;      // お菓子を持てる最大数
const CANDY_START       = 1;      // 最初に持っているお菓子
const SPELL_DAYS        = 2;      // 変身・呪いが自然に解けるまでの日数（その日を含む）
const BREAK_SPELL_EXP   = 50;     // 自力で解いたときのボーナスEXP
const RESCUE_EXP        = 50;     // お菓子で助けたときのボーナスEXP

function todayStr() {
  return Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd');
}
function addDaysStr(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00+09:00');
  d.setDate(d.getDate() + n);
  return Utilities.formatDate(d, 'Asia/Tokyo', 'yyyy-MM-dd');
}

function getStatusSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME_STATUS);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME_STATUS);
    sheet.appendRow(['生徒ID','ニックネーム','お菓子','状態','状態の開始日','状態の終了日','攻撃した敵','最終判定日','反撃のお知らせ','助けてくれた仲間','ありがとうのお知らせ']);
  } else if (sheet.getRange(1, 11).getValue() === '') {
    sheet.getRange(1, 9, 1, 3).setValues([['反撃のお知らせ', '助けてくれた仲間', 'ありがとうのお知らせ']]);
  }
  return sheet;
}

// 生徒の行を探す（なければ作ってお菓子を1個プレゼント）
function findStatusRow(sheet, studentId, nickname) {
  const rows = sheet.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === String(studentId)) return { row: i + 1, values: rows[i] };
  }
  const values = [studentId, nickname || '', CANDY_START, '', '', '', '', '', ''];
  sheet.appendRow(values);
  return { row: sheet.getLastRow(), values };
}

function rowToStatus(v, today) {
  let status = String(v[3] || '');
  const end = formatDate(v[5]);
  if (status && end && end < today) status = ''; // 期限切れ
  return {
    candies: Number(v[2]) || 0,
    status,
    start: formatDate(v[4]),
    end: status ? end : '',
    enemy: status ? String(v[6] || '') : '',
  };
}

// 全員の状態（ランキング・救出リスト用）
function getStatuses() {
  const sheet = getStatusSheet();
  const rows = sheet.getDataRange().getValues();
  const today = todayStr();
  const statuses = {};
  rows.slice(1).forEach(r => {
    if (r[0] === '' || r[0] === null) return;
    const st = rowToStatus(r, today);
    st.nickname = r[1];
    statuses[String(r[0])] = st;
  });
  return { ok: true, today, statuses };
}

function addCandy(studentId, nickname, n) {
  const sheet = getStatusSheet();
  const { row, values } = findStatusRow(sheet, studentId, nickname);
  const cur = Number(values[2]) || 0;
  const next = Math.min(CANDY_MAX, cur + n);
  sheet.getRange(row, 3).setValue(next);
  return { candies: next, added: next - cur };
}

// その日はじめてログインしたときの攻撃判定（1日1回）
function rollAttack(body) {
  const { studentId, nickname } = body;
  if (!studentId) return { ok: false, error: 'パラメータ不足' };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = getStatusSheet();
    const today = todayStr();
    const { row, values } = findStatusRow(sheet, studentId, nickname);
    const cur = rowToStatus(values, today);

    // 期限切れの状態はここで消しておく
    if (!cur.status && values[3]) sheet.getRange(row, 4, 1, 4).setValues([['', '', '', '']]);

    const base = { ok: true, attacked: false, status: cur.status, end: cur.end, enemy: cur.enemy, candies: cur.candies,
                   helpers: thanksHelpers_(values), thanked: thanksList_(values[10]) };
    if (base.thanked.length) sheet.getRange(row, 11).setValue('');   // 「ありがとう」が届いたお知らせは1回だけ

    // 留守のあいだに大魔王の反撃を受けていたら、ここで知らせる（1回だけ）
    if (values[8]) {
      sheet.getRange(row, 9).setValue('');
      if (cur.status) {
        return { ...base, attacked: true, counter: true, by: String(values[8]), enemyType: 'boss' };
      }
    }

    if (formatDate(values[7]) === today) return base; // 今日はもう判定済み
    sheet.getRange(row, 8).setValue(today);
    if (cur.status) return base;                       // すでに状態異常中なら重ねがけしない

    const boss = readLastEnemy();
    if (!boss || boss.defeated) return base;           // 敵がいない／倒された後

    const type = String(boss.type || 'boss');
    const isMob = type.indexOf('mob') === 0;
    if (!isMob) return base;                           // 大魔王はログイン時ではなく「攻撃されたとき」に反撃する
    const rate = MOB_ATTACK_RATE;
    if (Math.random() >= rate) return base;            // 攻撃は外れた

    let status, end;
    if (isMob) {
      status = 'flinch';
      end = today;                                      // ひるみはその日だけ
    } else {
      const theme = String(boss.attack || '');
      if (theme.indexOf('ハロウィン') >= 0) {
        const pool = ['pumpkin', 'bat', 'cat', 'ghost'];
        status = pool[Math.floor(Math.random() * pool.length)];
      } else {
        status = 'curse';
      }
      end = addDaysStr(today, SPELL_DAYS - 1);
    }
    sheet.getRange(row, 4, 1, 4).setValues([[status, today, end, String(boss.name || '')]]);
    return { ...base, attacked: true, status, end, enemy: String(boss.name || ''), enemyType: type, candies: cur.candies };
  } finally {
    lock.releaseLock();
  }
}

// 習慣を6つ全部やりきって自力で解いた
function breakSpell(body) {
  const { studentId, nickname } = body;
  if (!studentId) return { ok: false, error: 'パラメータ不足' };
  const sheet = getStatusSheet();
  const today = todayStr();
  const { row, values } = findStatusRow(sheet, studentId, nickname);
  const cur = rowToStatus(values, today);
  if (!cur.status) return { ok: true, broken: false };
  sheet.getRange(row, 4, 1, 4).setValues([['', '', '', '']]);
  sheet.getRange(row, 9).setValue('');
  getSheet(SHEET_NAME_EXP).appendRow([studentId, nickname || '', BREAK_SPELL_EXP, `自力で${statusLabel(cur.status)}を打ち破った(+${BREAK_SPELL_EXP})`, today]);
  return { ok: true, broken: true, exp: BREAK_SPELL_EXP };
}

// 友達にお菓子をあげて助ける（自分には使えない）
function giveCandy(body) {
  const { fromId, fromNickname, toId } = body;
  if (!fromId || !toId) return { ok: false, error: 'パラメータ不足' };
  if (String(fromId) === String(toId)) return { ok: false, error: 'お菓子は友達にしかあげられないよ' };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = getStatusSheet();
    const today = todayStr();
    const from = findStatusRow(sheet, fromId, fromNickname);
    const fromCandies = Number(from.values[2]) || 0;
    if (fromCandies < 1) return { ok: false, error: 'お菓子を持っていないよ' };

    const to = findStatusRow(sheet, toId, '');
    const toSt = rowToStatus(to.values, today);
    if (!toSt.status) return { ok: false, error: 'その子はもう元気になっているよ' };

    sheet.getRange(from.row, 3).setValue(fromCandies - 1);
    sheet.getRange(to.row, 4, 1, 4).setValues([['', '', '', '']]);
    sheet.getRange(to.row, 9).setValue('');
    const helpers = thanksList_(to.values[9]).filter(h => String(h.id) !== String(fromId));
    helpers.push({ id: String(fromId), name: String(fromNickname || ''), date: today });
    sheet.getRange(to.row, 10).setValue(JSON.stringify(helpers));   // 助けてもらった子が「ありがとう」を言えるように
    const toName = String(to.values[1] || toId);
    getSheet(SHEET_NAME_EXP).appendRow([fromId, fromNickname || '', RESCUE_EXP, `🍬${toName}を救出(+${RESCUE_EXP})`, today]);
    return { ok: true, candies: fromCandies - 1, rescued: toName, exp: RESCUE_EXP };
  } finally {
    lock.releaseLock();
  }
}

// ── 飴をボスの口に投げる(のどちんこに当ててひるませる)──
//  ・お菓子を1個つかう。1人1日 CANDY_THROW_PER_DAY 回まで
//  ・ひるんだボスは、その日いっぱい(夜0時まで)反撃しない。モブには投げられない
const CANDY_THROW_PER_DAY = 1;
function isTesterRow_(r) { return String(r[1] || '').indexOf('テスト') === 0 || String(r[3] || '').indexOf('テスト') === 0; }
function bossFlinch_(bossName) {
  let f = null;
  try { f = JSON.parse(PropertiesService.getScriptProperties().getProperty('BOSS_FLINCH') || 'null'); } catch (e) { f = null; }
  if (!f || f.until < todayStr() || String(f.boss) !== String(bossName)) return null;
  return f;
}
function throwCandy(body) {
  const { studentId, nickname } = body;
  if (!studentId) return { ok: false, error: 'パラメータ不足' };
  if (String(nickname || '').indexOf('テスト') === 0) return { ok: false, error: 'テスト用のアカウントは投げられないよ' };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const boss = readLastEnemy();
    if (!boss || boss.defeated) return { ok: false, error: 'いまは敵がいないよ' };
    if (String(boss.type || 'boss').indexOf('mob') === 0) return { ok: false, error: '飴は大魔王にしか投げられないよ' };
    const props = PropertiesService.getScriptProperties();
    const today = todayStr();
    const key = 'CANDY_THROW_' + String(studentId);
    let log = {}; try { log = JSON.parse(props.getProperty(key) || '{}'); } catch (e) { log = {}; }
    if (log.date === today && (log.n || 0) >= CANDY_THROW_PER_DAY) return { ok: false, error: '飴を投げられるのは1日' + CANDY_THROW_PER_DAY + '回までだよ' };
    const sheet = getStatusSheet();
    const me = findStatusRow(sheet, studentId, nickname);
    const candies = Number(me.values[2]) || 0;
    if (candies < 1) return { ok: false, error: 'お菓子を持っていないよ' };
    sheet.getRange(me.row, 3).setValue(candies - 1);
    props.setProperty(key, JSON.stringify({ date: today, n: (log.date === today ? (log.n || 0) : 0) + 1 }));
    const flinch = { boss: String(boss.name || ''), until: today, by: String(nickname || ''), byId: String(studentId), at: new Date().getTime() };
    props.setProperty('BOSS_FLINCH', JSON.stringify(flinch));
    return { ok: true, candies: candies - 1, flinch: flinch };
  } finally {
    lock.releaseLock();
  }
}

// 大魔王の反撃：最近（7日以内）攻撃に参加した生徒から、まだ元気な子を1人ランダムに選んで魔法をかける
const COUNTER_POOL_DAYS = 7;
const COUNTER_TARGETS   = 2;   // 1回の攻撃で反撃される人数
function bossCounterAttack(bossName, theme, attackerName, attackerId) {
  const today = todayStr();
  const since = addDaysStr(today, -(COUNTER_POOL_DAYS - 1));
  // 退塾した生徒は除く
  const active = {};
  getSheet(SHEET_NAME_STUDENTS).getDataRange().getValues().slice(1).forEach(r => {
    if (r[0] !== '' && r[2] !== '退塾' && r[2] !== '退会' && !isTesterRow_(r)) active[String(r[0])] = String(r[3] || r[1]);
  });
  const pool = new Set();
  getSheet(SHEET_NAME_DAMAGE).getDataRange().getValues().slice(1).forEach(r => {
    const d = formatDate(r[0]);
    if (d >= since && Number(r[3]) > 0 && active[String(r[1])]) pool.add(String(r[1]));
  });
  if (pool.size === 0) return null;

  const sheet = getStatusSheet();
  const candidates = [];
  pool.forEach(id => {
    const { values } = findStatusRow(sheet, id, active[id]);
    if (!rowToStatus(values, today).status) candidates.push(id); // すでに魔法にかかっている子は狙わない
  });
  if (candidates.length === 0) return null;
  if (String(theme).indexOf('師走') >= 0) return shiwasuCounter_(sheet, bossName, candidates, active, attackerName, attackerId, today);

  const targetId = candidates[Math.floor(Math.random() * candidates.length)];
  const { row } = findStatusRow(sheet, targetId, active[targetId]);
  let status;
  if (String(theme).indexOf('ハロウィン') >= 0) {
    const p = ['pumpkin', 'bat', 'cat', 'ghost'];
    status = p[Math.floor(Math.random() * p.length)];
  } else if (String(theme).indexOf('霜月') >= 0) {
    status = String(bossName).indexOf('覚醒') === 0 ? 'roast' : 'turkey';   // ターキーの怨念:ターキーにする／覚醒すると丸焼きにする
  } else {
    status = 'curse';
  }
  const end = addDaysStr(today, SPELL_DAYS - 1);
  sheet.getRange(row, 4, 1, 4).setValues([[status, today, end, bossName]]);
  // 次にログインしたときに知らせる（攻撃した本人が狙われた場合は、その場で演出が出るので不要）
  sheet.getRange(row, 9).setValue(String(targetId) === String(attackerId) ? '' : (attackerName || '仲間'));
  return { targetId, targetName: active[targetId], status, end, enemy: bossName };
}

// 今の敵（ボス設定シートの最後の行）を読むだけ（次の敵を出したりはしない）
function readLastEnemy() {
  const sheet = getSheet(SHEET_NAME_BOSS);
  const lr = sheet.getLastRow();
  if (lr <= 1) return null;
  const r = sheet.getRange(lr, 1, 1, 11).getValues()[0];
  return { name: r[0], defeated: r[7] === 'YES', type: r[9] || 'boss', attack: r[10] || '' };
}

function statusLabel(s) {
  return ({ flinch:'ひるみ', pumpkin:'ジャック・オ・ランタンの魔法', bat:'コウモリの魔法', cat:'黒猫の魔法', ghost:'おばけの魔法', curse:'呪い', turkey:'ターキーの呪い', roast:'丸焼きの呪い',
    flash:'赤鼻フラッシュ', shades:'ロックなサングラス', reindeer:'トナカイの魔法', coal:'木炭の呪い', basket:'さらいカゴ', chain:'くさり' })[s] || '魔法';
}


// ════════════════════════════════════
// 学習管理(やりきリストの📚学習タブ)
// 生徒ごとのデータをJSONのまま「学習管理」シートに保存する
// ════════════════════════════════════
const STUDY_SHEET_NAME = '学習管理';

function studySheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(STUDY_SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(STUDY_SHEET_NAME);
    sh.appendRow(['生徒ID', '更新日時', 'データ(JSON)']);
    sh.setFrozenRows(1);
  }
  return sh;
}

function studyFindRow_(sh, id) {
  const last = sh.getLastRow();
  if (last < 2) return -1;
  const ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return i + 2;
  return -1;
}

function saveStudy_(b) {
  if (b.studentId == null || !b.data) return { ok: false, error: 'no data' };
  if (String(b.data).length > 45000) return { ok: false, error: 'too large' };
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = studySheet_();
    const row = studyFindRow_(sh, b.studentId);
    const vals = [[String(b.studentId), new Date(), String(b.data)]];
    if (row > 0) sh.getRange(row, 1, 1, 3).setValues(vals);
    else sh.appendRow(vals[0]);
  } finally {
    lock.releaseLock();
  }
  return { ok: true };
}

function getStudy_(b) {
  const sh = studySheet_();
  const row = studyFindRow_(sh, b.studentId);
  return { ok: true, data: row > 0 ? String(sh.getRange(row, 3).getValue()) : null };
}

function getAllStudy_() {
  const sh = studySheet_();
  const last = sh.getLastRow();
  const out = {};
  if (last >= 2) sh.getRange(2, 1, last - 1, 3).getValues().forEach(r => { out[String(r[0])] = String(r[2]); });
  return { ok: true, data: out };
}


// ── ガチャ券(2026/11/1スタート)──
// 券はアプリでためて、教室の「ガチャの日」に本物のガチャを回す。
//  ・累計ダメージ GACHA_DMG ごとに1枚(端数は持ち越し、やりきリスト+マル単)
//  ・ボス(モブ以外)にとどめを刺したら1枚
//  ・1か月に GACHA_DAYS 日以上やったら(攻撃した日)1枚
// 「ガチャ券」シート:種類=とどめ / 使用(ガチャの日に回した分) / 調整(先生が手で足し引き)
const GACHA_START = '2026-11-01';
const GACHA_DMG = 20000;
const GACHA_DAYS = 15;
const SHEET_NAME_GACHA = 'ガチャ券';

function gachaToday_() { return Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd'); }
function gachaSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME_GACHA);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME_GACHA);
    sh.appendRow(['日付', '生徒ID', 'ニックネーム', '種類', '枚数', 'メモ', '記録日時']);
    sh.setFrozenRows(1);
  }
  return sh;
}
function gachaLog_(studentId, nickname, kind, count, memo) {
  gachaSheet_().appendRow([gachaToday_(), String(studentId), nickname || '', kind, count, memo || '', new Date().toLocaleString('ja-JP')]);
}

// ガチャ券を数える(※「ガチャ換算」ファイルにも古い getTickets が残っているので、名前を変えてある。使われるのはこちら)
//  ・2026年12月まで:累計ダメージ GACHA_DMG ごとに1枚
//  ・2027年1月から:その月の1枚目は2万、2枚目は+3万、3枚目は+4万…と1万ずつ増える。月がかわると2万にもどる。あまりは持ち越し
const GACHA_STEP_FROM = '2027-01';
const GACHA_STEP = 10000;
function gachaCount_(byMonth, month) {
  let bank = 0, tickets = 0;
  Object.keys(byMonth).filter(m => m < GACHA_STEP_FROM).forEach(m => { bank += byMonth[m]; });
  tickets += Math.floor(bank / GACHA_DMG); bank = bank % GACHA_DMG;
  let need = GACHA_DMG;
  const ms = Object.keys(byMonth).filter(m => m >= GACHA_STEP_FROM);
  if (month >= GACHA_STEP_FROM && ms.indexOf(month) < 0) ms.push(month);
  ms.sort().forEach(m => {
    need = GACHA_DMG; bank += byMonth[m] || 0;
    while (bank >= need) { bank -= need; tickets++; need += GACHA_STEP; }
  });
  return { tickets: tickets, toNext: need - bank, need: need };
}
function getTicketsV2_(body) {
  const today = gachaToday_();
  const month = today.slice(0, 7);
  const per = {};
  const P = id => (per[id] = per[id] || { dmg: 0, conv: 0, mon: {}, days: {}, hero: 0, used: 0, adj: 0 });
  const add = (o, m, v) => { o.dmg += v; o.mon[m] = (o.mon[m] || 0) + v; };
  getSheet(SHEET_NAME_DAMAGE).getDataRange().getValues().slice(1).forEach(r => {
    if (!r[0] || !String(r[1])) return;
    const d = formatDate(r[0]);
    if (d < GACHA_START) return;
    const o = P(String(r[1])), m = d.slice(0, 7);
    add(o, m, Number(r[3]) || 0);
    (o.days[m] = o.days[m] || {})[d] = 1;
  });
  // 期末の誘魔ですり抜けた習慣の攻撃(「ガチャ換算」ファイルの表)
  const conv = (typeof GACHA_KIMATSU_CONV !== 'undefined') ? GACHA_KIMATSU_CONV : {};
  Object.keys(conv).forEach(id => {
    const c = conv[id], o = P(id);
    add(o, '2026-11', Number(c.dmg) || 0); o.conv += Number(c.dmg) || 0;
    (c.days || []).forEach(d => { const m = d.slice(0, 7); (o.days[m] = o.days[m] || {})[d] = 1; });
  });
  gachaSheet_().getDataRange().getValues().slice(1).forEach(r => {
    const id = String(r[1] || ''); if (!id) return;
    const n = Number(r[4]) || 0, kind = String(r[3]);
    if (kind === 'とどめ') P(id).hero += n;
    else if (kind === '使用') P(id).used += n;
    else if (kind === '調整') P(id).adj += n;
  });
  const out = {};
  Object.keys(per).forEach(id => {
    const o = per[id];
    const dayTickets = Object.keys(o.days).filter(m => Object.keys(o.days[m]).length >= GACHA_DAYS).length;
    const g = gachaCount_(o.mon, month);
    const earned = g.tickets + o.hero + dayTickets + o.adj;
    out[id] = {
      dmg: o.dmg, conv: o.conv, dmgTickets: g.tickets, toNext: g.toNext, perNext: g.need, hero: o.hero, dayTickets: dayTickets, adj: o.adj,
      monthDays: Object.keys(o.days[month] || {}).length, earned: earned, used: o.used, available: Math.max(0, earned - o.used),
    };
  });
  let tickets = out;
  if (body && body.studentId != null && body.studentId !== '') {
    tickets = {}; tickets[String(body.studentId)] = out[String(body.studentId)] || null;
  }
  return { ok: true, start: GACHA_START, today: today, perDmg: GACHA_DMG, step: month >= GACHA_STEP_FROM ? GACHA_STEP : 0, needDays: GACHA_DAYS, tickets: tickets };
}

// ガチャの日に回した分を記録(count=1で1枚使う、-1で押しまちがいを1枚もどす)
function useTickets(body) {
  const id = String(body.studentId || '');
  const n = Number(body.count) === -1 ? -1 : Math.max(1, Math.min(4, Number(body.count) || 1));
  if (!id) return { ok: false, error: '生徒が選ばれていません' };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const t = getTicketsV2_({ studentId: id }).tickets[id];
    if (n > 0 && (!t || t.available < n)) return { ok: false, error: 'ガチャ券が足りません' };
    if (n < 0 && (!t || t.used < 1)) return { ok: false, error: 'もどせる券がありません' };
    gachaLog_(id, body.nickname, '使用', n, n > 0 ? 'ガチャの日' : '取り消し');
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

// ========================================
// ハロウィンの大魔王(10月の最終決戦)
//  ・GASの画面で「ハロウィンの大魔王を出す」を選んで ▶実行 すると登場
//  ・今月の合計ダメージが FINAL_JOIN_MIN に届いていない仲間がいる間は「結界」:1人につき FINAL_SHIELD_PER だけHPが残る(全員そろって初めて倒せる)
//  ・毎晩(日付が変わると)回復:FINAL_HEAL_BASE + 未参加の人数×FINAL_HEAL_PER。ハロウィン前夜(10/31になる夜)は2倍
//  ・数字は下の定数で調整できます
// ========================================
const FINAL_TYPE       = 'boss_final';
const FINAL_NAME       = '覚醒した10月の大魔王';
const FINAL_HP         = 90000;
const FINAL_SHIELD_PER = 2000;
const FINAL_HEAL_BASE  = 3000;
const FINAL_HEAL_PER   = 1000;
const FINAL_JOIN_MIN   = 1000;   // 今月の合計ダメージ(やりきリスト+マル単)がこれ以上で「参加した」と数える
const FINAL_EXCLUDE_GRADES = ['退塾', '塾長', '休塾'];   // 生徒マスタの学年がこれなら「全員」に数えない

function ハロウィンの大魔王を出す() {
  const sheet = getSheet(SHEET_NAME_BOSS);
  const rows = sheet.getDataRange().getValues();
  const last = rows[rows.length - 1];
  if (String(last[9]) === FINAL_TYPE && last[7] !== 'YES') { Logger.log('もう出ています'); return; }
  // 見た目・攻撃テーマは「覚醒した10月の大魔王」から借りる
  let src = last;
  for (let i = rows.length - 1; i >= 1; i--) { if (String(rows[i][9]).indexOf('mob') !== 0 && String(rows[i][0]).indexOf('覚醒') === 0) { src = rows[i]; break; } }
  if (String(last[9]).indexOf('mob') === 0 && last[7] !== 'YES') sheet.getRange(rows.length, 8).setValue('にげた');   // いまの雑魚は逃げる
  sheet.appendRow([FINAL_NAME, FINAL_HP, src[2] || last[2], (Number(last[3]) || 1) + 1, FINAL_HP, src[5] || '', '伝説のお菓子🎃', '', '', FINAL_TYPE, src[10] || 'ハロウィン']);
  PropertiesService.getScriptProperties().setProperty('FINAL_HEAL_DATE', Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd'));
  Logger.log(FINAL_NAME + ' 登場！ HP ' + FINAL_HP + ' / 結界 ' + JSON.stringify(finalShield_()));
}

// 今月まだ一度も戦っていない(ダメージログに名前がない)在籍生
function finalShield_() {
  const month = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM');
  const sum = {};
  getSheet(SHEET_NAME_DAMAGE).getDataRange().getValues().slice(1).forEach(r => {
    if (r[0] && r[5] !== '召喚' && formatDate(r[0]).slice(0, 7) === month) sum[String(r[1])] = (sum[String(r[1])] || 0) + (Number(r[3]) || 0);
  });
  const missing = [];
  getSheet(SHEET_NAME_STUDENTS).getDataRange().getValues().slice(1).forEach(r => {
    if (!r[0] || FINAL_EXCLUDE_GRADES.indexOf(String(r[2])) >= 0 || isTesterRow_(r)) return;
    const d = sum[String(r[0])] || 0;
    if (d < FINAL_JOIN_MIN) missing.push({ id: String(r[0]), name: String(r[3] || r[1]), dmg: d });
  });
  return { missing: missing.length, names: missing.map(m => m.name), list: missing, need: FINAL_JOIN_MIN, floor: missing.length * FINAL_SHIELD_PER };
}

// 日付が変わってから最初に開かれたとき、夜の回復をまとめて入れる
function finalNightHeal_(sheet) {
  const lr = sheet.getLastRow(); if (lr <= 1) return null;
  if (String(sheet.getRange(lr, 10).getValue()) !== FINAL_TYPE || sheet.getRange(lr, 8).getValue() === 'YES') return null;
  const props = PropertiesService.getScriptProperties();
  const today = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd');
  const lastHeal = () => { try { return JSON.parse(props.getProperty('FINAL_HEAL_LAST') || 'null'); } catch (e) { return null; } };
  const last = props.getProperty('FINAL_HEAL_DATE') || today;
  if (last >= today) return lastHeal();
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    if ((props.getProperty('FINAL_HEAL_DATE') || today) >= today) return lastHeal();
    const sh = finalShield_();
    let total = 0, d = new Date(last + 'T12:00:00+09:00');
    while (true) {
      d = new Date(d.getTime() + 86400000);
      const ds = Utilities.formatDate(d, 'Asia/Tokyo', 'yyyy-MM-dd'); if (ds > today) break;
      let h = FINAL_HEAL_BASE + sh.missing * FINAL_HEAL_PER;
      if (ds.slice(5) === '10-31') h *= 2;   // ハロウィン前夜は魔力が高まる
      total += h;
    }
    const max = Number(sheet.getRange(lr, 2).getValue()) || FINAL_HP;
    const cur = Number(sheet.getRange(lr, 5).getValue()) || 0;
    const next = Math.min(max, cur + total);
    sheet.getRange(lr, 5).setValue(next);
    props.setProperty('FINAL_HEAL_DATE', today);
    const info = { amount: next - cur, date: today, halloween: today.slice(5) === '10-31', missing: sh.missing };
    props.setProperty('FINAL_HEAL_LAST', JSON.stringify(info));
    return info;
  } finally { lock.releaseLock(); }
}

// ========================================
// 期末の誘魔 ― 心の奥にささやく者(11月・期末テストのボス)
//  ・GASの画面で「期末の誘魔を出す」を選んで ▶実行 すると登場(いまの雑魚は逃げる)
//  ・ダメージが入るのは マル単の魔法 と 自習室の召喚 だけ。やりきリストの習慣(打撃・斬撃)は効かない
//  ・5つの「誘いの盾」:その教科の魔法を、登場してからみんなで KIMATSU_SEAL_NEED ダメージ当てると1枚割れる
//      英語(風)「あと1本だけ」/ 数学(雷)「もう1回だけ」/ 国語(水)「ちょっとだけ見る」/ 理科(炎)「おなかすいた」/ 社会(大地)「あとでやる」
//    割れていない盾1枚につき KIMATSU_SEAL_FLOOR だけHPが残る(5科目そろって初めて倒せる)
//  ・倒したら、塾で全員に本物の「季節のおやつ」
//  ・数字は下の定数で調整できます
// ========================================
const KIMATSU_TYPE       = 'boss_kimatsu';
const KIMATSU_NAME       = '期末の誘魔';
const KIMATSU_HP         = 150000;
const KIMATSU_PERIOD     = '2026/11/1〜2026/11/17';
const KIMATSU_IMAGE      = 'boss_kimatsu.png';
const KIMATSU_TREASURE   = '季節のおやつ🍠(塾で全員に！)';
const KIMATSU_SEAL_NEED  = 6000;    // 1枚の盾を割るのに必要な、その教科の魔法ダメージ(みんなの合計)
const KIMATSU_SEAL_FLOOR = 10000;   // 割れていない盾1枚あたり、HPがここから下がらない量
const KIMATSU_SEALS = [
  { subject: '英語', elem: 'wind',    icon: '🌀', el: '風',   word: 'あと1本だけ' },
  { subject: '数学', elem: 'thunder', icon: '⚡', el: '雷',   word: 'もう1回だけ' },
  { subject: '国語', elem: 'water',   icon: '💧', el: '水',   word: 'ちょっとだけ見る' },
  { subject: '理科', elem: 'fire',    icon: '🔥', el: '炎',   word: 'おなかすいた' },
  { subject: '社会', elem: 'earth',   icon: '🪨', el: '大地', word: 'あとでやる' },
];

function 期末の誘魔を出す() {
  const sheet = getSheet(SHEET_NAME_BOSS);
  const rows = sheet.getDataRange().getValues();
  const last = rows[rows.length - 1];
  if (String(last[9]) === KIMATSU_TYPE && last[7] !== 'YES') { Logger.log('もう出ています'); return; }
  if (String(last[9]).indexOf('mob') === 0 && last[7] !== 'YES') sheet.getRange(rows.length, 8).setValue('にげた');   // いまの雑魚は逃げる
  sheet.appendRow([KIMATSU_NAME, KIMATSU_HP, KIMATSU_PERIOD, (Number(last[3]) || 1) + 1, KIMATSU_HP, KIMATSU_IMAGE, KIMATSU_TREASURE, '', '', KIMATSU_TYPE, '誘惑']);
  PropertiesService.getScriptProperties().setProperty('KIMATSU_START', Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm:ss'));
  Logger.log(KIMATSU_NAME + ' 登場！ HP ' + KIMATSU_HP + ' / 盾 ' + JSON.stringify(kimatsuSeals_()));
}

function kimatsuStart_() { return (PropertiesService.getScriptProperties().getProperty('KIMATSU_START') || '').slice(0, 10); }
let KIMATSU_ACTIVE_CACHE = null;
function kimatsuActive_() {
  if (KIMATSU_ACTIVE_CACHE !== null) return KIMATSU_ACTIVE_CACHE;
  const sh = getSheet(SHEET_NAME_BOSS); const lr = sh.getLastRow();
  KIMATSU_ACTIVE_CACHE = lr > 1 && String(sh.getRange(lr, 10).getValue()) === KIMATSU_TYPE && sh.getRange(lr, 8).getValue() !== 'YES';
  return KIMATSU_ACTIVE_CACHE;
}

// 登場してからの、教科ごとの魔法ダメージ(みんなの合計)と盾の状態
function kimatsuSeals_() {
  const startStr = PropertiesService.getScriptProperties().getProperty('KIMATSU_START') || '';
  const start = startStr ? new Date(startStr.replace(' ', 'T') + '+09:00').getTime() : 0;
  const sum = {}; const who = {};
  getSheet(SHEET_NAME_DAMAGE).getDataRange().getValues().slice(1).forEach(r => {
    if (!r[0] || r[5] !== 'マル単' || !r[7] || /\(紙\)$/.test(String(r[2]))) return;
    const t = r[6] instanceof Date ? r[6].getTime() : new Date(r[6]).getTime();
    if (start) { if (isNaN(t) ? formatDate(r[0]) < startStr.slice(0, 10) : t < start) return; }   // 登場する前の魔法は数えない
    const k = String(r[7]); sum[k] = (sum[k] || 0) + (Number(r[3]) || 0);
    const nm = String(r[2] || '').replace(/\(マル単\)$/, ''); (who[k] = who[k] || {})[nm] = (who[k][nm] || 0) + (Number(r[3]) || 0);
  });
  const seals = KIMATSU_SEALS.map(x => {
    const d = sum[x.subject] || 0;
    const top = Object.keys(who[x.subject] || {}).sort((a, b) => who[x.subject][b] - who[x.subject][a]).slice(0, 3);
    return Object.assign({}, x, { dmg: d, need: KIMATSU_SEAL_NEED, broken: d >= KIMATSU_SEAL_NEED, top: top });
  });
  const left = seals.filter(x => !x.broken).length;
  return { seals: seals, left: left, need: KIMATSU_SEAL_NEED, floor: left * KIMATSU_SEAL_FLOOR };
}

// ========================================
// ありがとうボタン
//  ・お菓子(アメ)で助けてもらった子は、助けてくれた仲間に「🙏 ありがとう」を伝えられる
//  ・伝えると、助けた子と助けられた子の両方に THANKS_EXP
//  ・「ステータス」シートのJ列に助けてくれた仲間、K列に届いた「ありがとう」のお知らせ
// ========================================
const THANKS_EXP  = 30;
const THANKS_DAYS = 7;   // 助けてもらってから何日まで「ありがとう」を言えるか

function thanksList_(v) {
  if (!v) return [];
  try { const a = JSON.parse(String(v)); return Array.isArray(a) ? a : []; } catch (e) { return []; }
}
function thanksHelpers_(values) {
  const since = addDaysStr(todayStr(), -(THANKS_DAYS - 1));
  return thanksList_(values[9]).filter(h => h && h.id && String(h.date || '') >= since);
}
function sayThanks(body) {
  const { studentId, nickname } = body;
  if (!studentId) return { ok: false, error: 'パラメータ不足' };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = getStatusSheet();
    const today = todayStr();
    const me = findStatusRow(sheet, studentId, nickname);
    const helpers = thanksHelpers_(me.values);
    sheet.getRange(me.row, 10).setValue('');
    if (!helpers.length) return { ok: true, thanked: [], exp: 0 };
    const myName = String(nickname || me.values[1] || '');
    const expSheet = getSheet(SHEET_NAME_EXP);
    helpers.forEach(h => {
      expSheet.appendRow([h.id, h.name || '', THANKS_EXP, `🙏${myName}から「ありがとう」(+${THANKS_EXP})`, today]);
      const hr = findStatusRow(sheet, h.id, h.name);
      const notes = thanksList_(hr.values[10]);
      notes.push({ name: myName, exp: THANKS_EXP, date: today });
      sheet.getRange(hr.row, 11).setValue(JSON.stringify(notes.slice(-10)));
    });
    const names = helpers.map(h => h.name).join('・');
    expSheet.appendRow([studentId, myName, THANKS_EXP * helpers.length, `🙏${names}に「ありがとう」(+${THANKS_EXP * helpers.length})`, today]);
    return { ok: true, thanked: helpers.map(h => h.name), exp: THANKS_EXP * helpers.length, each: THANKS_EXP };
  } finally {
    lock.releaseLock();
  }
}

// ========================================
// みんなの結界(2026/12/17〜 大魔王はいつもこれ)
//  ・大魔王(type が boss のもの)は、全員が攻撃しないと倒せない
//  ・大魔王が出た月の合計ダメージ(習慣でもマル単でもOK)が TEAM_NEED に届いていない仲間1人につき、HPが TEAM_FLOOR_PER 残る
//  ・通常の姿は500、覚醒は1500。長く休む子は、生徒マスタの学年を「休塾」にすると数えない
// ========================================
const TEAM_NEED       = 500;
const TEAM_NEED_AWAKE = 1500;
const TEAM_FLOOR_PER  = 5000;
function teamShield_(bossName, period, type) {
  if (String(type || 'boss') !== 'boss') return null;   // 雑魚・ハロウィン・期末の誘魔は対象外
  const now = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM');
  const pm = String(period || '').match(/(\d{4})\/(\d{1,2})/);
  let from = pm ? pm[1] + '-' + ('0' + pm[2]).slice(-2) : now;
  if (from > now) from = now;
  const need = String(bossName).indexOf('覚醒') === 0 ? TEAM_NEED_AWAKE : TEAM_NEED;
  const sum = {};
  getSheet(SHEET_NAME_DAMAGE).getDataRange().getValues().slice(1).forEach(r => {
    if (r[0] && r[5] !== '召喚' && formatDate(r[0]).slice(0, 7) >= from) sum[String(r[1])] = (sum[String(r[1])] || 0) + (Number(r[3]) || 0);
  });
  const list = []; let total = 0;
  getSheet(SHEET_NAME_STUDENTS).getDataRange().getValues().slice(1).forEach(r => {
    if (!r[0] || FINAL_EXCLUDE_GRADES.indexOf(String(r[2])) >= 0 || isTesterRow_(r)) return;
    total++;
    const d = sum[String(r[0])] || 0;
    if (d < need) list.push({ id: String(r[0]), name: String(r[3] || r[1]), dmg: d });
  });
  return { missing: list.length, total: total, list: list, need: need, floor: list.length * TEAM_FLOOR_PER };
}

// ========================================
// 師走の大魔王(12月のボス)
//  ・通常=ルドルフ(サンタに反逆して自立したロックなトナカイ)/ 覚醒=クランプス
//  ・攻撃:赤鼻フラッシュ(0.1倍)・ロックなサングラス(0.2倍)・トナカイ化(ダメージ1)
//         覚醒:木炭(0.1倍)・さらいカゴ(ダメージ1)・くさり(0.3倍)
//  ・強い魔法なので、効くのは次の攻撃の日1日だけ。ねらわれるのは1日 SHIWASU_MAX_PER_DAY 人まで、同じ子が2日続けてねらわれることはない
//  ・覚醒は、前の日に習慣を6つやりきった子をねらわない
// ========================================
const SHIWASU_NAME     = '師走の大魔王';
const SHIWASU_HP       = 120000;
const SHIWASU_PERIOD   = '2026/12/17〜2026/12/31';
const SHIWASU_IMAGE    = 'boss_shiwasu.png';
const SHIWASU_TREASURE = 'ロックトナカイのフード🎸';
const SHIWASU_THEME    = '師走';
const SHIWASU_MAX_PER_DAY = 4;

function shiwasuCounter_(sheet, bossName, candidates, active, attackerName, attackerId, today) {
  const awake = String(bossName).indexOf('覚醒') === 0;
  const yesterday = addDaysStr(today, -1);
  const props = PropertiesService.getScriptProperties();
  let log = {}; try { log = JSON.parse(props.getProperty('SHIWASU_LOG') || '{}'); } catch (e) { log = {}; }
  const hitToday = log[today] || [], hitYesterday = log[yesterday] || [];
  if (hitToday.length >= SHIWASU_MAX_PER_DAY) return null;
  let pool = candidates.filter(id => hitToday.indexOf(id) < 0 && hitYesterday.indexOf(id) < 0);
  if (awake) {
    const good = {};
    getSheet(SHEET_NAME_RECORDS).getDataRange().getValues().slice(1).forEach(r => {
      if (formatDate(r[1]) === yesterday && [2, 3, 4, 5, 6, 7].every(i => Number(r[i]) === 1)) good[String(r[0])] = 1;
    });
    pool = pool.filter(id => !good[id]);
  }
  if (!pool.length) return null;
  const targetId = pool[Math.floor(Math.random() * pool.length)];
  const kinds = awake ? ['coal', 'basket', 'chain'] : ['flash', 'shades', 'reindeer'];
  const status = kinds[Math.floor(Math.random() * kinds.length)];
  // 今日の習慣の攻撃がもう終わっている子は、明日の攻撃に効く
  const done = getSheet(SHEET_NAME_DAMAGE).getDataRange().getValues().slice(1).some(r =>
    String(r[1]) === targetId && r[5] !== 'マル単' && r[5] !== '召喚' && Number(r[3]) > 0 && formatDate(r[0]) === today);
  const start = done ? addDaysStr(today, 1) : today;
  const row = findStatusRow(sheet, targetId, active[targetId]).row;
  sheet.getRange(row, 4, 1, 4).setValues([[status, today, start, bossName]]);
  sheet.getRange(row, 9).setValue(String(targetId) === String(attackerId) ? '' : (attackerName || '仲間'));
  const next = {}; next[yesterday] = hitYesterday; next[today] = hitToday.concat([targetId]);
  props.setProperty('SHIWASU_LOG', JSON.stringify(next));
  return { targetId, targetName: active[targetId], status, end: start, enemy: bossName };
}

function 師走の大魔王を出す() {
  const sheet = getSheet(SHEET_NAME_BOSS);
  const rows = sheet.getDataRange().getValues();
  const last = rows[rows.length - 1];
  if (String(last[0]).indexOf(SHIWASU_NAME) >= 0 && last[7] !== 'YES') { Logger.log('もう出ています'); return; }
  if (last[7] !== 'YES') sheet.getRange(rows.length, 8).setValue('にげた');   // いまの雑魚は逃げる
  sheet.appendRow([SHIWASU_NAME, SHIWASU_HP, SHIWASU_PERIOD, (Number(last[3]) || 1) + 1, SHIWASU_HP,
                   SHIWASU_IMAGE, SHIWASU_TREASURE, '', '', 'boss', SHIWASU_THEME]);
  Logger.log(SHIWASU_NAME + ' 登場！ HP ' + SHIWASU_HP + ' / みんなの結界 ' + JSON.stringify(teamShield_(SHIWASU_NAME, SHIWASU_PERIOD, 'boss')));
}
