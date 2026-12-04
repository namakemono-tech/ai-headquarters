'use strict';
// 0.6.1 の用語の直し(作戦記録の行の名前と、0.6.0 の行の読み取り。受け入れ基準 3〜6)。
// - 新しい雛形の行(「目標の承認: 未」、Hooks が書き足す「計画の承認: 」)で、目標の承認 → 計画の承認 → unit の起動が通る
// - 0.6.0 の行(「目標の決心: 」「計画の決心: 承認 …」)の作戦記録も、書き直さずに続けられる
// - 0.5.0 の形の見分けと案内は変わらない(案内の文は3つの Hooks で一字も違わない)
// - Hooks が出す文に「発出」が出ず、「決心」を目標や計画に付けない(0.7.0 から、Hooks の文は決心の段に触れる)
// 0.6.0 の Hooks では、新しい行を読めないので落ちる。
const { test, describe, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const H = (n) => path.join(__dirname, '..', 'hooks', n);
fs.mkdirSync(path.join(__dirname, '.tmp'), { recursive: true });
const TMP = fs.mkdtempSync(path.join(__dirname, '.tmp', 'v61-'));
after(() => { try { fs.rmSync(TMP, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* 後始末の失敗では落とさない */ } });

const POLICY = '要旨: unit が src/a.js を直し、inspector が npm test で確かめる\n変更してよい範囲: src/a.js';
// 承認の節の中身と、方針を差し替えられる作戦記録
const OP = (approval, policy = '未作成', extra = '') => `# OP-001
## 企図
src/a.js の誤りを直す
## 目標
必成: src/a.js の誤りが直っている
## 方針
${policy}
## 承認
${approval}
${extra}## いま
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
function fix(text, rows) {
  const root = path.join(TMP, `r${++seq}`);
  fs.mkdirSync(path.join(root, '.ai-headquarters', 'operations'), { recursive: true });
  fs.writeFileSync(opFile(root), text);
  if (rows) {
    fs.mkdirSync(path.join(root, '.ai-headquarters', 'state'), { recursive: true });
    fs.writeFileSync(path.join(root, '.ai-headquarters', 'state', 'approvals.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  }
  return root;
}
function hook(name, root, input, args = []) {
  const r = spawnSync(process.execPath, [H(name), ...args], { input: JSON.stringify({ cwd: root, ...input }), encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: root, CLAUDE_PLUGIN_ROOT: '' } });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim() ? JSON.parse(r.stdout) : {};
}
const ctx = (o) => (o.hookSpecificOutput || {}).additionalContext || '';
const said = [];
const say = (root, s) => { const t = ctx(hook('approval.js', root, { session_id: s, hook_event_name: 'UserPromptSubmit', prompt: '承認' })); said.push(t); return t; };
// 指揮官の決心の入力(0.7.2 から、計画の承認の前に要る。K101)
const decide = (root, s) => hook('approval.js', root, { session_id: s, hook_event_name: 'UserPromptSubmit', prompt: '第1案' });
const ORDER = '【企図】x\n【任務】x\n【状況】なし\n【変更してよいファイル】\nsrc/a.js\n【制約と完了条件】動く\n【報告してほしいこと】なし';
let tu = 0;
function launch(root, s) {
  const o = hook('guard.js', root, { session_id: s, hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_use_id: `t${++tu}`, permission_mode: 'default', tool_input: { subagent_type: 'ai-headquarters:unit', prompt: ORDER, description: 'd' } });
  for (const f of ['unit-lock.json', 'unit-scope.json']) { try { fs.unlinkSync(path.join(root, '.ai-headquarters', 'state', f)); } catch { /* 無い */ } }
  const h = o.hookSpecificOutput || {};
  said.push(h.permissionDecisionReason || '', ctx(o));
  return { d: h.permissionDecision || null, reason: h.permissionDecisionReason || '' };
}
const passes = (r, msg) => assert.ok(r.d !== 'deny' && r.d !== 'ask', `${msg}: ${r.d} ${r.reason}`);
const read = (root) => fs.readFileSync(opFile(root), 'utf8');
const write = (root, t) => fs.writeFileSync(opFile(root), t);
const startLine = (root, s) => { const t = ctx(hook('session-start.js', root, { session_id: s, hook_event_name: 'SessionStart' })); said.push(t); return t; };
function postIma(root, s, line) {
  const before = read(root);
  write(root, before.replace('## いま\nなし', `## いま\n${line}`));
  hook('approval.js', root, { session_id: s, hook_event_name: 'PostToolUse', tool_name: 'Edit', tool_input: { file_path: opFile(root), old_string: 'なし', new_string: line } }, ['post']);
}

describe('0.6.1: 新しい雛形の行(「目標の承認: 未」)', () => {
  test('目標の承認 → 計画の承認 → unit の起動が通る。目標の承認だけでは起動できない。入力は「承認」2回', () => {
    const root = fix(OP(NEW));
    const t1 = say(root, 'S1');
    assert.match(t1, /目標の承認として OP-001 に記録しました/);
    assert.match(t1, /目標の承認: 済/, '書き換え先の行を示す');
    const r1 = launch(root, 'S1');
    assert.equal(r1.d, 'deny', '目標の承認だけでは止まる');
    assert.match(r1.reason, /目標の承認の記録しかありません/);
    write(root, read(root).replace('目標の承認: 未', '目標の承認: 済 2026-12-03 10:00').replace('## 方針\n未作成', `## 方針\n${POLICY}`));
    decide(root, 'S1');
    const t2 = say(root, 'S1');
    assert.match(t2, /計画の承認として/);
    const log = read(root);
    assert.match(log, /^計画の承認: \d{4}-\d\d-\d\d \d\d:\d\d\(指紋 [0-9a-f]{12}\/[0-9a-f]{12}\)$/m, 'Hooks が書き足す行は「計画の承認: 日時(指紋 …)」');
    assert.doesNotMatch(log, /計画の決心/);
    passes(launch(root, 'S1'), '計画の承認のあと');
  });

  for (const w of ['修正 物差しを1つ足した', '省略 指揮官が目標を書いて渡した']) {
    test(`「目標の承認: ${w.split(' ')[0]}」なら、最初の「承認」を計画の承認として記録する`, () => {
      const root = fix(OP(NEW.replace('目標の承認: 未', `目標の承認: ${w}`), POLICY));
      decide(root, 'S1');
      assert.match(say(root, 'S1'), /計画の承認として/);
      passes(launch(root, 'S1'), '1回の「承認」で');
    });
  }

  test('「目標の承認: 」の行があれば、「## 計画」の見出しを足していても 0.5.0 の形と見なさない', () => {
    const root = fix(OP(NEW, POLICY, '## 計画\nメモ\n'));
    assert.match(say(root, 'S1'), /目標の承認として/);
    assert.doesNotMatch(launch(root, 'S1').reason, /0\.5\.0/);
  });

  test('引き継ぎ待ちで、別のセッションが入れ直し0回で起動でき、開始の案内も出る', () => {
    const root = fix(OP(NEW));
    say(root, 'S1');
    write(root, read(root).replace('目標の承認: 未', '目標の承認: 済 2026-12-03 10:00').replace('## 方針\n未作成', `## 方針\n${POLICY}`));
    decide(root, 'S1');
    say(root, 'S1');
    postIma(root, 'S1', '引き継ぎ待ち: 2026-12-03 11:00');
    assert.match(startLine(root, 'S2'), /OP-001 は引き継ぎ待ちです/);
    passes(launch(root, 'S2'), '引き継いだセッション');
  });
});

describe('0.6.1: 0.6.0 の行の作戦記録を、書き直さずに続けられる', () => {
  const OLD060 = (fp) => OP(`目標の決心: 承認 2026-12-01 10:00\n計画の決心: 承認 2026-12-01 10:30(指紋 ${fp})`, POLICY);
  // 0.6.0 の Hooks が残した記録を、いまの指紋で作る
  function old060() {
    const root = fix(OP('目標の決心: 未決心', POLICY));
    say(root, 'S1'); // 0.6.0 では目標の決心
    write(root, read(root).replace('目標の決心: 未決心', '目標の決心: 承認 2026-12-01 10:00'));
    decide(root, 'S1');
    say(root, 'S1'); // 0.6.0 では計画の決心
    // 0.6.0 の Hooks が書き足した行の形に置き直す(新しい Hooks が書く行は消す)
    const fp = /指紋 ([0-9a-f]{12}\/[0-9a-f]{12})/.exec(read(root))[1];
    write(root, OLD060(fp));
    return root;
  }

  test('同じセッションで unit を起動できる', () => {
    passes(launch(old060(), 'S1'), '0.6.0 の記録');
  });

  test('引き継ぎ待ちで、別のセッションが入れ直し0回で起動できる', () => {
    const root = old060();
    postIma(root, 'S1', '引き継ぎ待ち: 2026-12-03 11:00');
    assert.match(startLine(root, 'S2'), /OP-001 は引き継ぎ待ちです/);
    passes(launch(root, 'S2'), '0.6.0 の記録の引き継ぎ');
  });

  test('受け継ぎの申し出のあとの「承認」1回で、別のセッションが起動できる', () => {
    const root = old060();
    assert.match(startLine(root, 'S2'), /受け継ぎの申し出/);
    postIma(root, 'S2', '受け継ぎの申し出: 2026-12-03 11:30');
    assert.match(say(root, 'S2'), /計画の承認として/);
    passes(launch(root, 'S2'), '申し出のあと');
  });

  for (const w of ['修正 物差しを1つ足した', '省略']) {
    test(`「目標の決心: ${w.split(' ')[0]}」の行も読み、最初の「承認」を計画の承認として記録する`, () => {
      const root = fix(OP(`目標の決心: ${w}`, POLICY));
      decide(root, 'S1');
      assert.match(say(root, 'S1'), /計画の承認として/);
      passes(launch(root, 'S1'), '0.6.0 の行で1回の「承認」');
    });
  }

  test('「目標の決心: 未決心」の行は、目標の承認として記録し、0.5.0 の形と見なさない(「## 計画」を足していても)', () => {
    const root = fix(OP('目標の決心: 未決心', POLICY, '## 計画\nメモ\n'));
    assert.match(say(root, 'S1'), /目標の承認として/);
  });
});

describe('0.6.1: 0.5.0 の形は、いまと同じく止まり、同じ案内が出る', () => {
  const OLD050 = `# OP-001
## 企図
x
## 計画
### 時程
### 目標の決心
承認
### 計画の決心
承認
## 結果
未完了
`;
  const MIG = /書き直すより、次の形で移すことを勧めます。[\s\S]*目標の承認と計画の承認で指揮官に示し、それぞれ「承認」とだけ入力してもらう。/;
  test('approval.js は記録せず、案内を出す', () => {
    const root = fix(OLD050);
    const t = say(root, 'S1');
    assert.match(t, /0\.5\.0 までの形/);
    assert.match(t, MIG);
    assert.ok(!fs.existsSync(path.join(root, '.ai-headquarters', 'state', 'approvals.jsonl')));
  });
  test('guard.js は unit を止め、案内を出す', () => {
    const r = launch(fix(OLD050, [{ session_id: 'S1', operation: 'OP-001', kind: 'plan' }]), 'S1');
    assert.equal(r.d, 'deny');
    assert.match(r.reason, /0\.5\.0 までの形/);
    assert.match(r.reason, MIG);
  });
  test('session-start.js は案内を出す', () => {
    const t = startLine(fix(OLD050), 'S9');
    assert.match(t, /0\.5\.0 までの形/);
    assert.match(t, MIG);
  });
  test('案内の文(MIGRATE)は、3つの Hooks で一字も違わない', () => {
    const lines = ['approval.js', 'guard.js', 'session-start.js'].map((n) => fs.readFileSync(H(n), 'utf8').split(/\r?\n/).find((l) => l.startsWith('const MIGRATE = ')));
    assert.ok(lines[0]);
    assert.equal(lines[1], lines[0]);
    assert.equal(lines[2], lines[0]);
  });
});

describe('0.6.1: 製品のファイルの言葉', () => {
  const ROOT = path.join(__dirname, '..');
  const files = [];
  const walk = (p) => {
    let st; try { st = fs.statSync(p); } catch { return; }
    if (st.isDirectory()) { for (const n of fs.readdirSync(p)) walk(path.join(p, n)); return; }
    if (/\.(md|js|json)$/.test(p)) files.push(p);
  };
  for (const n of ['.claude-plugin', 'agents', 'skills', 'hooks', 'templates', 'README.md']) walk(path.join(ROOT, n));
  const lines = () => files.flatMap((f) => fs.readFileSync(f, 'utf8').split(/\r?\n/).map((l) => ({ f: path.relative(ROOT, f), l })));
  test('「目標の決心」「計画の決心」は、Hooks の古い記録を読む正規表現とその説明のコメントにしか無い。「発出」は無い', () => {
    const bad = lines().filter(({ f, l }) => {
      if (/発出/.test(l)) return true;
      if (!/目標の決心|計画の決心/.test(l)) return false;
      if (!f.startsWith('hooks')) return true;
      const t = l.trim();
      return !(t.startsWith('//') || /目標の\(\?:承認\|決心\)|時程\|目標の決心\|計画の決心/.test(t));
    });
    assert.deepEqual(bad, []);
  });
  // 0.7.0 で決心の段を置いたので、「決心」は行動方針を選ぶ段の名前として広く出る。目標や計画には付けない
  test('「決心」を目標や計画に付けない(「目標を決心」「計画を決心」「決心の関門」が無い)', () => {
    const bad = lines().filter(({ l }) => /(目標|計画)を決心|決心の関門/.test(l));
    assert.deepEqual(bad, []);
  });
  test('README: 目標と計画は承認、言葉にできなくても始められること、現実の手順と違う所、0.6.0 の記録がそのまま使えること', () => {
    const R = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
    for (const w of ['**目標の承認**と**計画の承認**の2回', 'うまく言葉にできていなくても始められます', '幕僚長が任務分析で目標の形にし', '現実の手順と違うのは、次の3つです', '0.6.0で作った作戦記録は、書き直さずにそのまま使えます', '命令を下達し']) assert.ok(R.includes(w), w);
  });
});

describe('0.6.1: Hooks が出す文の言葉', () => {
  test('ここまでに Hooks が出した文に「発出」が無く、「決心」を目標や計画に付けていない', () => {
    const bad = said.filter((t) => /発出|(目標|計画)の決心|(目標|計画)を決心/.test(t));
    assert.deepEqual(bad, []);
  });
});
