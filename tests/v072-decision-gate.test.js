'use strict';
// 0.7.2 決心の入力を Hooks で支える(0.7.2 の設計の受け入れ基準 1〜7、9)。
// - approval.js は、目標の承認のあと、計画の承認の前の指揮官の入力を、決心の入力(kind: decision)として記録する。入力の文は残さない
// - 決心の入力が無ければ、「承認」を計画の承認として記録せず、知らせる(受け継ぎの申し出のあと、記録し直しは見ない)
// - guard.js の unit の関門は、decision の行があっても無くても、いまと同じ
// - SKILL.md、plans.md、README、requirements.md、decisions.md の文と、版
// 0.7.1 の製品では、決心の入力を記録せず、文も違うので落ちる。
const { test, describe, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const H = (n) => path.join(ROOT, 'hooks', n);
const rd = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8').replace(/\r\n/g, '\n');
fs.mkdirSync(path.join(__dirname, '.tmp'), { recursive: true });
const TMP = fs.mkdtempSync(path.join(__dirname, '.tmp', 'v72-'));
after(() => { try { fs.rmSync(TMP, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* 後始末の失敗では落とさない */ } });
// docs/ は公開の一式に入らないので、あるときだけ確かめる
const HAS_DOCS = fs.existsSync(path.join(ROOT, 'docs', 'requirements.md'));

// ---- 作戦記録と Hooks の呼び出し
const POLICY = '決心: 第1案(src/a.js だけを直す)。2026-12-04 10:20\n要旨: unit が src/a.js を直し、inspector が npm test で確かめる\n変更してよい範囲: src/a.js';
const OP = (approval, policy = '未作成', result = '未完了') => `# OP-001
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
## 片付け
なし
## 結果
${result}
`;
const NEW = '目標の承認: 未\n(計画の承認は、Hooks が、この下に書き足す)';
let seq = 0;
const opFile = (root) => path.join(root, '.ai-headquarters', 'operations', 'OP-001.md');
const apFile = (root) => path.join(root, '.ai-headquarters', 'state', 'approvals.jsonl');
function fix(text) {
  const root = path.join(TMP, `r${++seq}`);
  fs.mkdirSync(path.join(root, '.ai-headquarters', 'operations'), { recursive: true });
  if (text !== null) fs.writeFileSync(opFile(root), text);
  return root;
}
function hook(name, root, input, args = []) {
  const r = spawnSync(process.execPath, [H(name), ...args], { input: JSON.stringify({ cwd: root, ...input }), encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: root, CLAUDE_PLUGIN_ROOT: '' } });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim() ? JSON.parse(r.stdout) : {};
}
const ctx = (o) => (o.hookSpecificOutput || {}).additionalContext || '';
const say = (root, s, prompt = '承認') => ctx(hook('approval.js', root, { session_id: s, hook_event_name: 'UserPromptSubmit', prompt }));
const rows = (root) => { try { return fs.readFileSync(apFile(root), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
const kinds = (root) => rows(root).map((r) => r.kind);
const read = (root) => fs.readFileSync(opFile(root), 'utf8');
const write = (root, t) => fs.writeFileSync(opFile(root), t);
const policy = (root, p = POLICY) => write(root, read(root).replace('## 方針\n未作成\n', `## 方針\n${p}\n`));
const goalLine = (root, w) => write(root, read(root).replace(/^目標の承認: .*$/m, `目標の承認: ${w}`));
// 作戦記録の「## いま」に書き足す(Edit のあとの PostToolUse を、approval.js post に渡す)
function addNow(root, s, line) {
  write(root, read(root).replace('## いま\nなし\n', `## いま\n${line}\n`));
  hook('approval.js', root, { session_id: s, hook_event_name: 'PostToolUse', tool_name: 'Edit', tool_input: { file_path: opFile(root), old_string: '## いま\nなし', new_string: `## いま\n${line}` } }, ['post']);
}
const ORDER = '【企図】x\n【任務】x\n【状況】なし\n【変更してよいファイル】\nsrc/a.js\n【制約と完了条件】動く\n【報告してほしいこと】なし';
let tu = 0;
function launch(root, s) {
  const o = hook('guard.js', root, { session_id: s, hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_use_id: `t${++tu}`, permission_mode: 'default', tool_input: { subagent_type: 'ai-headquarters:unit', prompt: ORDER, description: 'd' } });
  for (const f of ['unit-lock.json', 'unit-scope.json']) { try { fs.unlinkSync(path.join(root, '.ai-headquarters', 'state', f)); } catch { /* 無い */ } }
  const h = o.hookSpecificOutput || {};
  return { d: h.permissionDecision || null, reason: h.permissionDecisionReason || '' };
}
const passes = (r, msg) => assert.ok(r.d !== 'deny' && r.d !== 'ask', `${msg}: ${r.d} ${r.reason}`);
const NO_DECISION = '決心の入力がまだありません';

describe('0.7.2: 決心の入力が無ければ、計画の承認を記録しない(受1、受2)', () => {
  test('(a) E1 の形: 目標の承認 → 方針を書く → 「承認」は、計画の承認にならず、知らせが出て、unit は起動できない', () => {
    const root = fix(OP(NEW));
    say(root, 'S1');
    goalLine(root, '済 2026-12-04 10:00');
    policy(root);
    const t = say(root, 'S1');
    assert.ok(t.includes(NO_DECISION), t);
    assert.ok(t.includes('行動方針の案と推奨を指揮官に示し、案の番号か名前で答えてもらってください'), t);
    assert.ok(t.includes('改めて「承認」とだけ入力してもらってください'), t);
    assert.deepEqual(kinds(root), ['goals']);
    assert.doesNotMatch(read(root), /計画の承認: /);
    assert.equal(launch(root, 'S1').d, 'deny');
  });
  test('(b) そのあと「第1案」→「承認」で、計画の承認が記録され、unit を起動できる(方針は未作成に戻さない)', () => {
    const root = fix(OP(NEW));
    say(root, 'S1');
    goalLine(root, '済 2026-12-04 10:00');
    policy(root);
    say(root, 'S1');
    say(root, 'S1', '第1案');
    assert.deepEqual(kinds(root), ['goals', 'decision']);
    assert.match(say(root, 'S1'), /計画の承認として/);
    assert.deepEqual(kinds(root), ['goals', 'decision', 'plan']);
    assert.match(read(root), /計画の承認: /);
    passes(launch(root, 'S1'), '決心と計画の承認のあと');
  });
  test('(c) E2 の形: 目標の承認 → 「推奨案で」(方針は未作成) → 方針を書く → 「承認」は通る', () => {
    const root = fix(OP(NEW));
    say(root, 'S1');
    goalLine(root, '済 2026-12-04 10:00');
    say(root, 'S1', '推奨案で');
    policy(root);
    assert.match(say(root, 'S1'), /計画の承認として/);
    assert.deepEqual(kinds(root), ['goals', 'decision', 'plan']);
    passes(launch(root, 'S1'), 'E2 の形');
  });
  test('(d) 方針が未作成のときの「承認」は、決心の入力になる(推奨の案への決心)。計画の承認にはならない', () => {
    const root = fix(OP(NEW));
    say(root, 'S1');
    goalLine(root, '済 2026-12-04 10:00');
    const t = say(root, 'S1');
    assert.match(t, /計画の承認として記録していません/);
    assert.ok(t.includes('推奨の案への決心'), t);
    assert.ok(!t.includes('Hooksは決心を記録しません'), t);
    assert.deepEqual(kinds(root), ['goals', 'decision']);
    policy(root);
    assert.match(say(root, 'S1'), /計画の承認として/);
    passes(launch(root, 'S1'), '「承認」で決心したあと');
  });
  test('目標の承認になる「承認」そのものは、決心の入力にならない。目標の承認の前の入力も、決心の入力にならない', () => {
    const root = fix(OP(NEW));
    say(root, 'S1', '目標の物差しを直してください');
    assert.deepEqual(kinds(root), []);
    say(root, 'S1');
    assert.deepEqual(kinds(root), ['goals']);
  });
  test('(e) 目標の承認を「省略」した作戦: 決心の入力のあとの「承認」は計画の承認。決心の入力が無ければ記録しない', () => {
    const a = fix(OP('目標の承認: 省略 企図で目標がすべて示された'));
    say(a, 'S1', '第2案');
    policy(a);
    assert.match(say(a, 'S1'), /計画の承認として/);
    assert.deepEqual(kinds(a), ['decision', 'plan']);
    const b = fix(OP('目標の承認: 省略 企図で目標がすべて示された', POLICY));
    assert.ok(say(b, 'S1').includes(NO_DECISION));
    assert.deepEqual(kinds(b), []);
  });
  test('(e) 目標の承認を「修正」で受けた作戦も同じ', () => {
    const a = fix(OP('目標の承認: 修正 物差しを1つ足した'));
    say(a, 'S1', '推奨案で');
    policy(a);
    assert.match(say(a, 'S1'), /計画の承認として/);
    assert.deepEqual(kinds(a), ['decision', 'plan']);
    const b = fix(OP('目標の承認: 修正 物差しを1つ足した', POLICY));
    assert.ok(say(b, 'S1').includes(NO_DECISION));
    assert.deepEqual(kinds(b), []);
  });
  test('(f) 決心待ちでセッションを替えた作戦: 新しいセッションの最初の「承認」が決心の入力になり、方針を書いたあとの「承認」が計画の承認になる', () => {
    const root = fix(OP(NEW));
    say(root, 'S1');
    goalLine(root, '済 2026-12-04 10:00');
    say(root, 'S2'); // 新しいセッションの最初の「承認」(決心)
    assert.deepEqual(kinds(root), ['goals', 'decision', 'goals']);
    policy(root);
    assert.match(say(root, 'S2'), /計画の承認として/);
    passes(launch(root, 'S2'), 'セッションを替えたあと');
  });
  test('(f) 決心待ちでセッションを替え、新しいセッションで案の名前で答えたときも、決心の入力になる', () => {
    const root = fix(OP(NEW));
    say(root, 'S1');
    goalLine(root, '済 2026-12-04 10:00');
    say(root, 'S2', '第2案');
    assert.deepEqual(kinds(root), ['goals', 'decision']);
  });
  test('(g) 受け継ぎの申し出のあとの「承認」は、決心の入力が無くても計画の承認になる', () => {
    // 0.7.1 までに計画の承認を受けた作戦(decision の行が無い)を、別のセッションで受け継ぐ
    const root = fix(OP('目標の承認: 済 2026-12-04 10:00', POLICY));
    fs.mkdirSync(path.dirname(apFile(root)), { recursive: true });
    const { fingerprints } = require('./fingerprint-helper');
    const fp = fingerprints(read(root));
    fs.writeFileSync(apFile(root), [{ ts: '2026-12-04T01:00:00Z', session_id: 'S1', operation: 'OP-001', kind: 'goals' }, { ts: '2026-12-04T01:10:00Z', session_id: 'S1', operation: 'OP-001', kind: 'plan', ...fp }].map((r) => JSON.stringify(r)).join('\n') + '\n');
    addNow(root, 'S2', '受け継ぎの申し出: 2026-12-04 11:00');
    const t = say(root, 'S2');
    assert.ok(!t.includes(NO_DECISION), t);
    assert.match(t, /計画の承認として/);
    assert.deepEqual(kinds(root), ['goals', 'plan', 'claim', 'plan']);
    passes(launch(root, 'S2'), '受け継いだあと');
  });
  test('(h) 記録し直し(milestone)は、決心の入力を見ない', () => {
    const root = fix(OP('目標の承認: 済 2026-12-04 10:00', POLICY));
    fs.mkdirSync(path.dirname(apFile(root)), { recursive: true });
    const { fingerprints } = require('./fingerprint-helper');
    const fp = fingerprints(read(root));
    fs.writeFileSync(apFile(root), `${JSON.stringify({ ts: '2026-12-04T01:10:00Z', session_id: 'S1', operation: 'OP-001', kind: 'plan', ...fp })}\n`);
    write(root, read(root).replace('変更してよい範囲: src/a.js', '変更してよい範囲: src/a.js、src/b.js'));
    const t = say(root, 'S1');
    assert.ok(!t.includes(NO_DECISION), t);
    assert.match(t, /記録し直しました/);
    assert.deepEqual(kinds(root), ['plan', 'milestone']);
  });
  test('すでに計画の承認がある作戦(0.7.1 までに承認を受けた作戦)を、別のセッションが方針を直して承認し直すときは、決心の入力を見ない', () => {
    const root = fix(OP('目標の承認: 済 2026-12-01 10:00', POLICY));
    fs.mkdirSync(path.dirname(apFile(root)), { recursive: true });
    const { fingerprints } = require('./fingerprint-helper');
    const fp = fingerprints(read(root));
    fs.writeFileSync(apFile(root), [{ session_id: 'S1', kind: 'goals' }, { session_id: 'S1', kind: 'plan', ...fp }].map((r) => `${JSON.stringify({ ts: '2026-12-01T01:00:00Z', operation: 'OP-001', ...r })}\n`).join(''));
    write(root, read(root).replace('変更してよい範囲: src/a.js', '変更してよい範囲: src/a.js、src/b.js'));
    assert.match(say(root, 'S2'), /目標の承認として/);
    const t = say(root, 'S2');
    assert.ok(!t.includes(NO_DECISION), t);
    assert.match(t, /計画の承認として/);
    assert.deepEqual(kinds(root), ['goals', 'plan', 'goals', 'plan']);
    passes(launch(root, 'S2'), '承認し直したあと');
  });
  test('前の作戦の決心の入力は、新しい作戦の計画の承認を通さない', () => {
    const root = fix(OP('目標の承認: 省略 企図で目標がすべて示された', POLICY));
    fs.mkdirSync(path.dirname(apFile(root)), { recursive: true });
    fs.writeFileSync(apFile(root), `${JSON.stringify({ ts: '2026-12-01T01:00:00Z', session_id: 'S1', operation: 'OP-000', kind: 'decision' })}\n`);
    assert.ok(say(root, 'S1').includes(NO_DECISION));
    assert.deepEqual(kinds(root), ['decision']);
  });
  test('計画の承認のあとの入力は、決心の入力にならない', () => {
    const root = fix(OP(NEW));
    say(root, 'S1');
    goalLine(root, '済 2026-12-04 10:00');
    say(root, 'S1', '第1案');
    policy(root);
    say(root, 'S1');
    say(root, 'S1', '進めてください');
    assert.deepEqual(kinds(root), ['goals', 'decision', 'plan']);
  });
});

describe('0.7.2: 決心の入力にならないもの(受4ほか)', () => {
  const ready = () => { const root = fix(OP(NEW)); say(root, 'S1'); goalLine(root, '済 2026-12-04 10:00'); return root; };
  test('(i) <task-notification> で始まる入力は、決心の入力にならない', () => {
    const root = ready();
    say(root, 'S1', '<task-notification>\n<task-id>x</task-id>\n<status>completed</status>\n</task-notification>');
    say(root, 'S1', '  <task-notification><status>completed</status></task-notification>');
    assert.deepEqual(kinds(root), ['goals']);
  });
  test('空の入力、空白だけの入力は、決心の入力にならない', () => {
    const root = ready();
    say(root, 'S1', '');
    say(root, 'S1', ' 　\n');
    assert.deepEqual(kinds(root), ['goals']);
  });
  test('セッションを見分けられない入力は、決心の入力にならない', () => {
    const root = ready();
    say(root, '', '第1案');
    assert.deepEqual(kinds(root), ['goals']);
  });
  test('(j) 閉じた作戦、作戦記録なし、0.5.0 の形の作戦では、何も足さない', () => {
    const closed = fix(OP('目標の承認: 済 2026-12-04 10:00', '未作成', '済: 直した'));
    fs.mkdirSync(path.dirname(apFile(closed)), { recursive: true });
    fs.writeFileSync(apFile(closed), `${JSON.stringify({ ts: '2026-12-04T01:00:00Z', session_id: 'S1', operation: 'OP-001', kind: 'goals' })}\n`);
    assert.equal(say(closed, 'S1', '第1案'), '');
    assert.deepEqual(kinds(closed), ['goals']);
    const none = fix(null);
    assert.equal(say(none, 'S1', '第1案'), '');
    assert.equal(fs.existsSync(apFile(none)), false);
    const old = fix('# OP-001\n## 企図\nx\n## 計画\n### 時程\nx\n## 結果\n未完了\n');
    fs.mkdirSync(path.dirname(apFile(old)), { recursive: true });
    fs.writeFileSync(apFile(old), `${JSON.stringify({ ts: '2026-12-04T01:00:00Z', session_id: 'S1', operation: 'OP-001', kind: 'goals' })}\n`);
    assert.equal(say(old, 'S1', '第1案'), '');
    assert.deepEqual(kinds(old), ['goals']);
  });
  test('決心の入力の行は、ts、session_id、operation、kind だけで、入力の文が入っていない(受4)', () => {
    const root = ready();
    say(root, 'S1', '第2案で。ただし秘密の言葉XYZZYを入れないで');
    const d = rows(root).find((r) => r.kind === 'decision');
    assert.ok(d, 'decision の行が無い');
    assert.deepEqual(Object.keys(d).sort(), ['kind', 'operation', 'session_id', 'ts']);
    assert.equal(d.operation, 'OP-001');
    assert.equal(d.session_id, 'S1');
    assert.ok(!fs.readFileSync(apFile(root), 'utf8').includes('XYZZY'));
  });
  test('決心の入力を記録しても、指揮官への知らせは足さない', () => {
    const root = ready();
    assert.equal(say(root, 'S1', '第1案'), '');
  });
  test('決心の入力は、作戦に1行あれば足りる(重ねて記録しても、計画の承認は1回で済む)', () => {
    const root = ready();
    say(root, 'S1', '第1案と第2案の違いは?');
    say(root, 'S1', '第1案');
    policy(root);
    assert.match(say(root, 'S1'), /計画の承認として/);
  });
});

describe('0.7.2: guard.js の unit の関門は、decision の行があっても無くても同じ(k)', () => {
  const { fingerprints } = require('./fingerprint-helper');
  const base = (extra) => {
    const root = fix(OP('目標の承認: 済 2026-12-04 10:00', POLICY));
    fs.mkdirSync(path.dirname(apFile(root)), { recursive: true });
    const fp = fingerprints(read(root));
    const all = extra(fp);
    fs.writeFileSync(apFile(root), all.map((r) => `${JSON.stringify({ ts: '2026-12-04T01:00:00Z', operation: 'OP-001', ...r })}\n`).join(''));
    return root;
  };
  const cases = [
    ['目標の承認だけ', () => [{ session_id: 'S1', kind: 'goals' }], 'deny'],
    ['計画の承認あり', (fp) => [{ session_id: 'S1', kind: 'goals' }, { session_id: 'S1', kind: 'plan', ...fp }], 'pass'],
    ['別のセッションの計画の承認', (fp) => [{ session_id: 'S2', kind: 'goals' }, { session_id: 'S2', kind: 'plan', ...fp }], 'deny'],
    ['記録なし', () => [], 'deny'],
  ];
  for (const [name, mk, want] of cases) {
    test(`${name}: decision の行の有無で結果が変わらない`, () => {
      const without = launch(base(mk), 'S1');
      const withDec = launch(base((fp) => [{ session_id: 'S1', kind: 'decision' }, ...mk(fp), { session_id: 'S1', kind: 'decision' }]), 'S1');
      assert.equal(withDec.d, without.d, `${withDec.reason} / ${without.reason}`);
      assert.equal(withDec.reason, without.reason);
      if (want === 'deny') assert.equal(without.d, 'deny');
      else passes(without, name);
    });
  }
});

describe('0.7.2: Hooks の文(2.3)', () => {
  test('目標の承認を記録したときの知らせに、次の応答では計画を示さず見積だけを示すこと、決心の入力が無いと計画の承認は記録されないこと', () => {
    const t = say(fix(OP(NEW)), 'S1');
    assert.match(t, /目標の承認として/);
    assert.ok(t.includes('次の応答では、計画を示さず、見積(案と推奨)だけを示して決心を受けてください'), t);
    assert.ok(t.includes('決心の入力が無いと、計画の承認は記録されません'), t);
  });
  test('approval.js に「Hooksは決心を記録しません」の文が無い', () => {
    assert.ok(!rd('hooks', 'approval.js').includes('決心を記録しません'));
  });
});

// ---- 文(2.4〜2.6)
const S = rd('skills', 'mission-analysis', 'SKILL.md');
const section = (text, head, next) => {
  const lines = text.split('\n');
  const a = lines.indexOf(head);
  assert.ok(a >= 0, `「${head}」の行が無い`);
  const b = lines.indexOf(next, a + 1);
  assert.ok(b > a, `「${head}」のあとに「${next}」の行が無い`);
  return lines.slice(a + 1, b).join('\n');
};

describe('0.7.2: SKILL.md(受5)', () => {
  test('「決心はHooksでは止めません」「Hooksは記録しません」「2案以上」が無い', () => {
    for (const w of ['決心はHooksでは止めません', 'Hooksは記録しません', '2案以上']) assert.ok(!S.includes(w), w);
  });
  test('核1: 決心の入力が無ければ、計画の承認は記録されない', () => {
    assert.ok(S.includes('(決心の入力が無ければ、計画の承認は記録されません)'));
  });
  test('見積: 成り立つ行動方針を挙げ(3案まで)、案ごとに', () => {
    assert.ok(S.includes('成り立つ行動方針を挙げ(3案まで)、案ごとに'));
  });
  test('決心: 決心を受けたら「## いま」も直す', () => {
    const D = section(S, '決心', '計画の承認で示すもの');
    assert.match(D, /決心を受けたら[^\n]*「## いま」/);
  });
  test('最終報告と estimates.md: 使用量の数字を作らない。見込みとの差は時間と起動の回数', () => {
    assert.ok(S.includes('見込みとの差(時間、起動の回数)'));
    assert.ok(!S.includes('見込みとの差(時間、使用量)'));
    const line = S.split('\n').find((l) => l.includes('estimates.md') && l.includes('1行足します'));
    assert.ok(line, 'estimates.md に1行足す文が無い');
    assert.ok(!/1行足します\([^)]*使用量/.test(line), line);
    assert.match(S, /使用量は[^\n]*測れない[^\n]*数字を作りません/);
  });
  test('本文が 6,000字以内', () => {
    const body = S.replace(/^---\n[\s\S]*?\n---\n/, '');
    assert.ok([...body].length <= 6000, `${[...body].length}字`);
  });
});

describe('0.7.2: agents/plans.md(受6)', () => {
  const P = rd('agents', 'plans.md');
  test('案ごとに、要旨、狙い、利点、弱点、広さ、戻せない操作、見込みを書かせる', () => {
    const line = P.split('\n').find((l) => l.startsWith('- 案ごとに'));
    assert.ok(line, '「- 案ごとに」の行が無い');
    for (const w of ['要旨', '狙い', '利点', '弱点', '広さ', '戻せない操作', '見込み']) assert.ok(line.includes(w), w);
  });
  test('手順と、変えるファイルの一覧は書かせない。案は必成目標と物差しを満たせるものに限る', () => {
    assert.ok(!/手順\(誰が、何を\)/.test(P), '手順(誰が、何を)');
    assert.ok(!P.includes('変更する範囲'), '変更する範囲');
    assert.match(P, /手順と、変えるファイルの一覧は書きません/);
    assert.match(P, /どれも必成目標と物差しを満たせるもの/);
  });
  test('例の文に、手順と範囲(ファイル名)が無い', () => {
    const ex = P.split('\n').find((l) => l.startsWith('案A'));
    assert.ok(ex, '例の文が無い');
    assert.ok(!/手順:|範囲: src\//.test(ex), ex);
    assert.match(ex, /広さ/);
  });
});

describe('0.7.2: 説明(受7)', () => {
  const R = rd('README.md');
  test('README: 「決心はHooksでは止めません」「決心は、Hooksでは止めません」の文が無い', () => {
    assert.ok(!/決心は、?Hooksでは止めません/.test(R));
  });
  test('README: 決心の入力が無ければ計画の承認を記録しないことと、確かめられるのは入力の機会までであること', () => {
    assert.match(R, /決心の入力が無ければ、計画の承認は記録されません/);
    assert.match(R, /入力する機会を1回持ったこと/);
    assert.match(R, /見積が示されたこと[^\n]*確かめません/);
  });
  test('README 12章: 0.7.1 の簡易の実測(0.43 USD)を書き、「0.7.0では測り直していません」が無い', () => {
    const C = section(R, '## 12. コスト', '## 13. 名前、ライセンス、作者');
    assert.match(C, /0\.43 ?USD/);
    assert.ok(!C.includes('0.7.0では測り直していません'));
    assert.match(C, /完全[^\n]*0\.7\.x[^\n]*流していません/);
  });
  test('README: estimates.md の説明と最終報告に、使用量が入っていない', () => {
    assert.ok(!R.includes('見込みとの差(時間、使用量)'));
    const line = R.split('\n').find((l) => l.startsWith('| `.ai-headquarters/estimates.md`'));
    assert.ok(line && !line.includes('使用量'), line);
  });
  test('requirements.md: 決心の節、Hooks の節、最終報告と estimates.md', { skip: !HAS_DOCS }, () => {
    const Q = rd('docs', 'requirements.md');
    assert.ok(!Q.includes('決心はHooksでは止めない'));
    assert.ok(!Q.includes('Hooksは記録しない)'));
    assert.match(Q, /決心の入力が無ければ、計画の承認として記録しない/);
    assert.match(Q, /入力する機会を1回持ったこと/);
    assert.ok(!Q.includes('見込みとの差(時間、使用量)'));
    assert.ok(!/estimates\.md に1行足す\([^)]*使用量/.test(Q));
    assert.ok(Q.split('\n').some((l) => l.startsWith('版: 0.7.2')), '版: 0.7.2');
  });
  test('decisions.md: K98 を 0.7.2 で改めた、K101、K102', { skip: !HAS_DOCS }, () => {
    const D = rd('docs', 'decisions.md');
    assert.match(D, /^\| K98 \|[^\n]*0\.7\.2で改めた/m);
    assert.match(D, /^\| K101 \|[^\n]*決心の入力をHooksが記録し[^\n]*計画の承認を記録しない[^\n]*中身は読まない/m);
    assert.match(D, /^\| K102 \|[^\n]*測れない使用量の数字を書かない/m);
  });
});

describe('0.7.2: 版(受9)', () => {
  test('plugin.json の版が 0.7.2', () => {
    assert.equal(JSON.parse(rd('.claude-plugin', 'plugin.json')).version, '0.7.2');
  });
});
