const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const REQUIREMENT = '180 秒的三维山水动画短片，地形与山势上参考宋代王希孟的千里江山图，如果是近景要有那种拔地而起、峰峦叠错、孤峰插云的意象。视觉效果上，《中国国家地理》和 BBC 纪录片那种大尺度航拍穿梭的感觉，如果环球影城那种穿越地平线一样视角，带着观众在山河大地穿行，真正感受山水之乐和悠然意境。全篇分成三幕：入山，神游，归隐-让人安静下来。你充分发挥想象去设计，拍摄和配乐，音乐要和画面配合。画质1080P足够。整个制作作为beyond-text-frontier-model-showcase的一个case commit到repo。';

test('the case README quotes the original requirement exactly', () => {
  const text = fs.readFileSync(path.join(root, '01-qianli-jiangshan-threejs/README.md'), 'utf8');
  assert.equal(text.split('\n## 原始需求\n')[1].split('\n## ')[0].trim(), REQUIREMENT);
});

for (const file of ['README.md', '01-qianli-jiangshan-threejs/README.md', 'evidence/v2/compare.md']) {
  test(`every relative link in ${file} leads to a file`, () => {
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    const links = [...text.matchAll(/\]\(([^)#]+)(?:#[^)]*)?\)/g)].map(([, link]) => link).filter(link => !/^https?:/.test(link));
    assert.ok(links.length);
    for (const link of links) assert.ok(fs.existsSync(path.join(root, path.dirname(file), link)), link);
  });
}
