'use strict';
// 0.7.0 決心の段を置く(0.7.0 の設計の受け入れ基準 1〜6、8)。
// - 指揮の流れの文と程度の表が、SKILL.md、README、requirements.md で設計の 3.1 と 3.2 のとおり
// - 「決心と計画の承認を兼ねる」の文と、「決心にあたることは、もう済んでいます」が、製品のファイルに無い
// - SKILL.md に、見積、決心の答え方、決心の記録のしかた、見積の段では「## 方針」を未作成のままにすることがある
// - Hooks の2つの文(目標の承認を記録したとき、「## 方針」が未作成のとき)
// - 目標の承認のあと、「## 方針」が未作成のときの「承認」(決心の段)は計画の承認にならず、unit は起動できない
// - 決心の行が無い 0.6.0 と 0.6.1 の作戦記録でも、計画の承認と unit の起動は今までどおり
// 0.6.1 の製品では、文と表と Hooks の文が違うので落ちる。
const { test, describe, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const H = (n) => path.join(ROOT, 'hooks', n);
const rd = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8').replace(/\r\n/g, '\n');
fs.mkdirSync(path.join(__dirname, '.tmp'), { recursive: true });
const TMP = fs.mkdtempSync(path.join(__dirname, '.tmp', 'v70-'));
after(() => { try { fs.rmSync(TMP, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* 後始末の失敗では落とさない */ } });

// 設計の 3.1(一字も違わないこと)
const FLOW = '> 指揮官の企図を受けて、幕僚が任務を分析し、達成すべき目標を明らかにして、指揮官の承認を受ける。幕僚は見積を行い、行動方針を比べて最良の案を推し、指揮官が決心する。幕僚は決心に基づいて計画を作り、指揮官の承認を受ける。命令を下達し、部隊がこれを実行して任務を達成する。幕僚は実行を監督し、指揮官は報告を受けて任務の達成を確かめる。';
// 設計の 3.2
const ROWS = [
  '| 実行だけ | 依頼 → 幕僚長が実行 → 報告 | 幕僚長だけ。作戦記録は作らない |',
  '| 簡易 | 短い任務分析 → 目標の承認 → 短い見積 → 決心 → 計画 → 計画の承認 → unit → 点検 → 報告 | unit、inspector |',
  '| 完全 | 任務分析 → 目標の承認 → 見積 → 決心 → 計画 → 計画の承認 → unit(中間報告つき) → 点検 → 報告 | 4体 |',
];
// docs/ は公開の一式に入らないので、requirements.md は、あるときだけ確かめる
const HAS_REQ = fs.existsSync(path.join(ROOT, 'docs', 'requirements.md'));
const DOCS = { SKILL: ['skills', 'mission-analysis', 'SKILL.md'], README: ['README.md'], ...(HAS_REQ ? { requirements: ['docs', 'requirements.md'] } : {}) };

describe('0.7.0: 指揮の流れの文と程度の表(受1、受2)', () => {
  for (const [name, p] of Object.entries(DOCS)) {
    test(`${name}: 指揮の流れの文が設計の 3.1 と一字も違わない`, () => {
      const t = rd(...p);
      assert.ok(t.split('\n').includes(FLOW), `${name} に 3.1 の文が無い`);
      assert.doesNotMatch(t, /幕僚は見積を行って計画を作り/);
    });
    test(`${name}: 程度の表が設計の 3.2 の順`, () => {
      const lines = rd(...p).split('\n');
      const at = ROWS.map((r) => lines.indexOf(r));
      assert.ok(at.every((i) => i >= 0), `${name} に表の行が無い: ${ROWS.filter((r, k) => at[k] < 0).join(' / ')}`);
      assert.ok(at[1] === at[0] + 1 && at[2] === at[1] + 1, `${name} の表の行が続いていない`);
    });
  }
});

describe('0.7.0: 消す文(受3)', () => {
  const files = [];
  const walk = (p) => {
    let st; try { st = fs.statSync(p); } catch { return; }
    if (st.isDirectory()) { for (const n of fs.readdirSync(p)) walk(path.join(p, n)); return; }
    if (/\.(md|js|json)$/.test(p)) files.push(p);
  };
  for (const n of ['.claude-plugin', 'agents', 'skills', 'commands', 'hooks', 'templates', 'README.md']) walk(path.join(ROOT, n));
  const lines = () => files.flatMap((f) => fs.readFileSync(f, 'utf8').split(/\r?\n/).map((l) => ({ f: path.relative(ROOT, f), l })));
  test('「決心と計画の承認を兼ねる」の趣旨の文が無い', () => {
    assert.deepEqual(lines().filter(({ l }) => /兼ね/.test(l) && /決心|計画の承認/.test(l)), []);
  });
  test('「決心にあたることは、もう済んでいます」の趣旨の文が無い', () => {
    assert.deepEqual(lines().filter(({ l }) => /もう済んで|決心にあたることは/.test(l)), []);
  });
  test('0.6.1 の表の流れ(「計画(1案)」「案を比べる →」)が戻っていない', () => {
    assert.deepEqual(lines().filter(({ l }) => /計画\(1案\)|案を比べる →/.test(l)), []);
  });
});

describe('0.7.0: 文書どうしの食い違い', () => {
  test('README と requirements.md の伺いの基準(ア)にも決心がある', () => {
    assert.match(rd('README.md'), /\(ア\)承認したもの[^\n]*決心/);
    if (HAS_REQ) assert.match(rd('docs', 'requirements.md'), /\(ア\)承認を受けたもの[^\n]*決心/);
  });
  test('目標の承認の直後に「## 方針」へ書く、と読める文が無い', () => {
    for (const p of Object.values(DOCS)) assert.doesNotMatch(rd(...p), /目標の承認[^\n]*承認のあと「## 方針」に書く/, p.join('/'));
  });
});

describe('0.7.0: SKILL.md の見積と決心(受4)', () => {
  const S = rd('skills', 'mission-analysis', 'SKILL.md');
  test('簡易の短い見積は、幕僚長が成り立つ行動方針を挙げて(0.7.2 から3案まで)推奨を示す。サブエージェントは起動しない', () => {
    for (const w of ['短い見積', '幕僚長が自分で行い', '成り立つ行動方針を挙げ(3案まで)', '推奨の1案と理由']) assert.ok(S.includes(w), w);
  });
  test('完全の見積は4体(intel、plans、inspector と幕僚長)', () => {
    assert.match(S, /intel に状況を調べさせ、plans に2〜3案を作らせ、inspector に各案の弱点を攻めさせ/);
  });
  test('成り立つ案が1つのとき、見積の段では計画を作らないこと', () => {
    assert.ok(S.includes('1つである理由'), '1つである理由');
    assert.match(S, /見積の段では、計画[^\n]*を作らず/);
  });
  test('決心の答え方(案の番号か名前。「承認」だけなら推奨の案への決心)', () => {
    for (const w of ['第2案', '推奨案で', '組み合わせ', '推奨の案への決心']) assert.ok(S.includes(w), w);
  });
  test('決心の記録は「## 方針」の最初の行。見積の段では「## 方針」を未作成のまま', () => {
    assert.ok(S.includes('「## 方針」の最初の行'), '「## 方針」の最初の行');
    assert.ok(S.includes('決心: 第N案(要旨)。日時'), '決心の行の形');
    assert.match(S, /見積の段では[^\n]*「## 方針」を「未作成」のまま/);
  });
  test('決心待ちの引き継ぎと、伺いの基準(ア)に決心', () => {
    assert.ok(S.includes('決心待ち'), '決心待ち');
    assert.match(S, /\(ア\)承認を受けたもの[^\n]*決心/);
  });
});

describe('0.7.0: 作戦記録の雛形(受4)', () => {
  test('「## 方針」の括弧書きが、決心の行と、決心の前は「未作成」を示す', () => {
    const t = rd('templates', 'operations-log.md');
    const m = /## 方針\n([^\n]*)\n/.exec(t);
    assert.ok(m, '## 方針');
    assert.match(m[1], /^\(.*決心: .*決心の前は「未作成」\)$/);
  });
});

// ---- Hooks
const POLICY061 = '要旨: unit が src/a.js を直し、inspector が npm test で確かめる\n変更してよい範囲: src/a.js';
const POLICY070 = `決心: 第2案(src/a.js だけを直す)。2026-12-03 10:20\n${POLICY061}`;
const OP = (approval, policy = '未作成') => `# OP-001
## 企図
src/a.js の誤りを直す
## 目標
必成: src/a.js の誤りが直っている
## 方針
${policy}
## 承認
${approval}
## いま
なし
## 任務の記録
なし
## 処置事項
なし
## 結果
未完了
`;
const NEW = '目標の承認: 未\n(計画の承認は、Hooks が、この下に書き足す)';
let seq = 0;
const opFile = (root) => path.join(root, '.ai-headquarters', 'operations', 'OP-001.md');
function fix(text) {
  const root = path.join(TMP, `r${++seq}`);
  fs.mkdirSync(path.join(root, '.ai-headquarters', 'operations'), { recursive: true });
  fs.writeFileSync(opFile(root), text);
  return root;
}
function hook(name, root, input) {
  const r = spawnSync(process.execPath, [H(name)], { input: JSON.stringify({ cwd: root, ...input }), encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: root, CLAUDE_PLUGIN_ROOT: '' } });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim() ? JSON.parse(r.stdout) : {};
}
const ctx = (o) => (o.hookSpecificOutput || {}).additionalContext || '';
const say = (root, s) => ctx(hook('approval.js', root, { session_id: s, hook_event_name: 'UserPromptSubmit', prompt: '承認' }));
// 指揮官の決心の入力(0.7.2 から、計画の承認の前に要る。K101)
const decide = (root, s) => hook('approval.js', root, { session_id: s, hook_event_name: 'UserPromptSubmit', prompt: '第1案' });
const ORDER = '【企図】x\n【任務】x\n【状況】なし\n【変更してよいファイル】\nsrc/a.js\n【制約と完了条件】動く\n【報告してほしいこと】なし';
let tu = 0;
function launch(root, s) {
  const o = hook('guard.js', root, { session_id: s, hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_use_id: `t${++tu}`, permission_mode: 'default', tool_input: { subagent_type: 'ai-headquarters:unit', prompt: ORDER, description: 'd' } });
  for (const f of ['unit-lock.json', 'unit-scope.json']) { try { fs.unlinkSync(path.join(root, '.ai-headquarters', 'state', f)); } catch { /* 無い */ } }
  const h = o.hookSpecificOutput || {};
  return { d: h.permissionDecision || null, reason: h.permissionDecisionReason || '' };
}
const passes = (r, msg) => assert.ok(r.d !== 'deny' && r.d !== 'ask', `${msg}: ${r.d} ${r.reason}`);
const read = (root) => fs.readFileSync(opFile(root), 'utf8');
const write = (root, t) => fs.writeFileSync(opFile(root), t);
const policy = (root, p) => write(root, read(root).replace('## 方針\n未作成\n', `## 方針\n${p}\n`));

describe('0.7.0: Hooks の文と、決心の段の「承認」(受5)', () => {
  test('目標の承認を記録したときの文は、見積を示して決心を受け、決心と計画を「## 方針」に書いて示す', () => {
    const t = say(fix(OP(NEW)), 'S1');
    assert.match(t, /目標の承認として/);
    assert.ok(t.includes('見積を示して決心を受け、決心と計画を「## 方針」に書いて示し'), t);
  });
  test('「## 方針」が未作成のときの「承認」は、推奨の案への決心として扱ってよいこと、記録していないことを知らせる', () => {
    const root = fix(OP(NEW));
    say(root, 'S1');
    const t = say(root, 'S1');
    assert.match(t, /計画の承認として記録していません/);
    assert.ok(t.includes('推奨の案への決心'), t);
    assert.ok(t.includes('決心と計画を「## 方針」に書いて示し'), t);
    assert.match(t, /改めて「承認」/);
  });
  test('目標の承認 → 決心の段の「承認」(方針は未作成) → unit は起動できない → 決心と計画を書いて「承認」 → 起動できる', () => {
    const root = fix(OP(NEW));
    say(root, 'S1'); // 目標の承認
    assert.equal(launch(root, 'S1').d, 'deny', '目標の承認だけで起動できた');
    say(root, 'S1'); // 決心の段(推奨の案への決心)
    assert.doesNotMatch(read(root), /計画の承認: /, '決心の段の「承認」が計画の承認として書き足された');
    assert.equal(launch(root, 'S1').d, 'deny', '決心の段の「承認」で起動できた');
    write(root, read(root).replace('目標の承認: 未', '目標の承認: 済 2026-12-03 10:00'));
    policy(root, POLICY070);
    const t = say(root, 'S1'); // 計画の承認
    assert.match(t, /計画の承認として/);
    assert.match(read(root), /計画の承認: /);
    passes(launch(root, 'S1'), '計画の承認のあと');
  });
  test('計画の承認のあとに決心の行を書き換えると、起動できない', () => {
    const root = fix(OP(NEW));
    say(root, 'S1');
    decide(root, 'S1');
    policy(root, POLICY070);
    say(root, 'S1');
    passes(launch(root, 'S1'), '計画の承認のあと');
    write(root, read(root).replace('決心: 第2案', '決心: 第1案'));
    assert.equal(launch(root, 'S1').d, 'deny', '決心の行を書き換えても起動できた');
  });
});

describe('0.7.0: 決心の行が無い作戦記録も今までどおり(受6)', () => {
  test('0.6.1 の行(「目標の承認: 」)で、決心の行の無い方針でも、計画の承認と unit の起動が通る', () => {
    const root = fix(OP(NEW));
    say(root, 'S1');
    decide(root, 'S1');
    policy(root, POLICY061);
    assert.match(say(root, 'S1'), /計画の承認として/);
    passes(launch(root, 'S1'), '0.6.1 の形');
  });
  test('0.6.0 の行(「目標の決心: 未決心」)で、決心の行の無い方針でも、計画の承認と unit の起動が通る', () => {
    const root = fix(OP('目標の決心: 未決心'));
    say(root, 'S1');
    decide(root, 'S1');
    policy(root, POLICY061);
    assert.match(say(root, 'S1'), /計画の承認として/);
    passes(launch(root, 'S1'), '0.6.0 の形');
  });
});

// 0.7.1 から、版は 0.7.x のどれか。README と requirements.md は plugin.json と同じ版(0.7.1 の版は v071-goal-coa で確かめる)
describe('0.7.0: 版(受8)', () => {
  test('plugin.json が 0.7.x で、README、requirements.md も同じ版。marketplace.json に別の版を書いていない', () => {
    const v = JSON.parse(rd('.claude-plugin', 'plugin.json')).version;
    assert.match(v, /^0\.7\.\d+$/);
    const mk = JSON.parse(rd('.claude-plugin', 'marketplace.json'));
    for (const p of mk.plugins || []) assert.ok(p.version === undefined || p.version === v, `marketplace.json の版: ${p.version}`);
    assert.ok(rd('README.md').includes(`v${v}`), `README に v${v} が無い`);
    if (HAS_REQ) assert.ok(rd('docs', 'requirements.md').split('\n').some((l) => l.startsWith(`版: ${v}`)), `requirements.md に 版: ${v} が無い`);
  });
});
