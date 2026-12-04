'use strict';
// 0.7.1 目標と行動方針の線(0.7.1 の設計の受け入れ基準 1〜7)。
// - SKILL.md の「目標の承認で示すもの」に、手段を書かないこと、物差しは手段を名指ししないこと、読みが分かれる所は目標の読みに限ること
// - SKILL.md の「見積」に、案はどれも必成目標と物差しを満たすものに限ること、見せかけの案を挙げないこと、手順と変えるファイルの一覧を載せないこと
// - SKILL.md の幕僚長の判断の範囲(1章)と機動の物差し(3章)に、決心が入っていること
// - guard.js の、unit を止めたときの2つの文が、どちらも決心に触れていること
// - README、requirements.md、decisions.md(K99、K100)と、版
// 0.7.0 の製品では、文が無いので落ちる。
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const rd = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8').replace(/\r\n/g, '\n');
// 見出しの行(その行だけで書かれた語)から、次の見出しの行の前までを切り出す
const section = (text, head, next) => {
  const lines = text.split('\n');
  const a = lines.indexOf(head);
  assert.ok(a >= 0, `「${head}」の行が無い`);
  const b = lines.indexOf(next, a + 1);
  assert.ok(b > a, `「${head}」のあとに「${next}」の行が無い`);
  return lines.slice(a + 1, b).join('\n');
};
const S = rd('skills', 'mission-analysis', 'SKILL.md');
// docs/ は公開の一式に入らないので、あるときだけ確かめる
const HAS_DOCS = fs.existsSync(path.join(ROOT, 'docs', 'requirements.md'));

describe('0.7.1: SKILL.md の目標の承認で示すもの(受1)', () => {
  const G = section(S, '目標の承認(簡易と完全)で示すもの', '見積');
  test('示すのは何を達成するかと物差しまでで、どうやるかは見積と計画で示す', () => {
    assert.match(G, /何を達成するか/);
    assert.match(G, /どうやるか\(置き場、構成、変えるファイル、手順\)は、見積と計画で示し/);
  });
  test('物差しは結果で確かめられる形にし、手段を名指ししない', () => {
    assert.match(G, /物差し[^\n]*結果を確かめられる形にし、手段を名指ししない/);
  });
  test('読みが分かれる所は目標の読みに限り、手段の分かれは見積の案にする', () => {
    assert.match(G, /読みが分かれる所[^\n]*目標の読み[^\n]*に限[^\n]*手段の分かれは[^\n]*見積の案/);
  });
  test('企図で示された手段と制約は、そのまま書き、幕僚長は足さない', () => {
    assert.match(G, /企図で示された手段と制約は、そのまま書き[^\n]*足さない/);
  });
  test('戦力の見込みは程度からの目安でよく、配分の細部は計画で示す', () => {
    assert.match(G, /戦力の見込み[^\n]*程度からの目安[^\n]*細部は計画で示/);
  });
});

describe('0.7.1: SKILL.md の見積(受2)', () => {
  const E = section(S, '見積', '決心');
  test('案はどれも必成目標と物差しを満たせるものに限り、違いは何を重く見るか', () => {
    assert.match(E, /どれも必成目標と物差しを満たせるものに限り/);
    assert.match(E, /何を重く見るか/);
  });
  test('満たせない案、見せかけの案は挙げない', () => {
    assert.match(E, /満たせない案、見せかけの案は挙げません/);
  });
  test('成り立つ案が1つなのは、小さな仕事では普通のこと', () => {
    assert.match(E, /成り立つ案が1つなのは、小さな仕事では普通のこと/);
    assert.ok(E.includes('1つである理由'), '1つである理由');
  });
  test('企図で行動方針まで示されているときは、それを案とする', () => {
    assert.match(E, /企図で行動方針まで示されているときは、それを案と/);
  });
  test('見積には、手順と、変えるファイルの一覧を載せない(広さは書いてよい)', () => {
    assert.match(E, /手順と、変えるファイルの一覧[^\n]*載せません/);
    assert.match(E, /ファイルの数[^\n]*書いてよい/);
  });
});

describe('0.7.1: SKILL.md の幕僚長の判断の範囲(受3、受4)', () => {
  test('「どうやるかは自分で判断します」が無く、決心を受けた行動方針の中の細部を判断する', () => {
    assert.ok(!S.includes('どうやるかは自分で判断します'));
    assert.ok(S.includes('指揮官(ユーザー)の企図、承認を受けた目標、決心を受けた行動方針の中で、細部は自分で判断します'));
  });
  test('機動の物差しに決心が入っている', () => {
    assert.ok(S.includes('- 機動: 状況が変わったとき、企図、目標、決心の中で、手順と編成を変えたか'));
  });
  test('本文が 6,000字以内', () => {
    const body = S.replace(/^---\n[\s\S]*?\n---\n/, '');
    assert.ok([...body].length <= 6000, `${[...body].length}字`);
  });
});

describe('0.7.1: guard.js の文(受5)', () => {
  const G = rd('hooks', 'guard.js');
  test('計画の承認の記録が無いときの文も、決心に触れる', () => {
    const line = G.split('\n').find((l) => l.includes('このセッションの計画の承認の記録がありません'));
    assert.ok(line, '文が無い');
    assert.ok(line.includes('指揮官に目標を示して承認を受け、見積を示して決心を受け、決心と計画を「## 方針」に書いて示し'), line);
    assert.ok(!line.includes('指揮官に目標と方針を示し'));
  });
  test('目標の承認しか無いときの文は、決心に触れたまま', () => {
    const line = G.split('\n').find((l) => l.includes('目標の承認の記録しかありません'));
    assert.ok(line && line.includes('見積を示して決心を受け'));
  });
});

describe('0.7.1: 説明(受6)', () => {
  const R = section(rd('README.md'), '#### 2つの承認と決心', '#### 伺われることと、一覧で示されること');
  test('README: 目標の承認で示されるのは何を達成するかと物差しまでで、どうやるかは次の見積で示される', () => {
    assert.match(R, /目標の承認で示されるのは、何を達成するかと物差しまでで、どうやるか[^\n]*次の見積で示されます/);
  });
  test('README: 見積の案はどれも目標を満たせるもので、違いは何を重く見るか', () => {
    assert.match(R, /見積の案は、どれも目標を満たせるもので、違いは何を重く見るかです/);
  });
  test('README: 成り立つ案が1つなのは、小さな仕事では普通です', () => {
    assert.match(R, /成り立つ案が1つ[^\n]*小さな仕事では普通です/);
  });
  test('requirements.md: 目標の承認と見積の節に、同じ線がある', { skip: !HAS_DOCS }, () => {
    const Q = rd('docs', 'requirements.md');
    const G = section(Q, '目標の承認(簡易と完全)で示すもの', '見積(0.7.0。K97)');
    assert.match(G, /どうやるか[^\n]*見積と計画で示す/);
    assert.match(G, /手段を名指ししない/);
    assert.match(G, /目標の読み[^\n]*に限/);
    const E = section(Q, '見積(0.7.0。K97)', '決心(0.7.0。K97、K98)');
    assert.match(E, /どれも必成目標と物差しを満たせるものに限/);
    assert.match(E, /見せかけの案/);
    assert.match(E, /手順と、変えるファイルの一覧[^\n]*載せない/);
  });
  test('decisions.md: K99 と K100', { skip: !HAS_DOCS }, () => {
    const D = rd('docs', 'decisions.md');
    assert.match(D, /^\| K99 \|[^\n]*目標の段に手段を書かない/m);
    assert.match(D, /^\| K100 \|[^\n]*見積の案は、どれも目標と物差しを満たすものに限る/m);
  });
});

// 0.7.2 から、版は 0.7.1 以降の 0.7.x(いまの版は v072-decision-gate で確かめる)
describe('0.7.1: 版(受7)', () => {
  test('plugin.json の版が 0.7.1 以降の 0.7.x', () => {
    const v = JSON.parse(rd('.claude-plugin', 'plugin.json')).version;
    assert.match(v, /^0\.7\.\d+$/);
    assert.ok(Number(v.split('.')[2]) >= 1, v);
  });
});
