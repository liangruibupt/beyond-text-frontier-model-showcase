# 操作与处理位置

游戏文件路径相对于 `02-cloud-tram/`。Three.js 行号对应 `npm ci` 安装的 `node_modules/three/examples/jsm/controls/OrbitControls.js`。

| README 操作 | 处理位置 |
| --- | --- |
| W / ↑、S / ↓ | `tram.js:223-230` 映射按键并区分按下和松开 |
| 鼠标或触屏按住动力、制动 | `tram.js:181-191` 捕获指针并在松开或取消时释放 |
| 按钮聚焦后按空格或回车 | `tram.js:192-202` 处理按下、松开和失焦 |
| ← / →、视角按钮 | `tram.js:205-222,231-234` 选择前后视角，按钮向前循环 |
| 全景环绕、缩放、平移 | `game.js:15-21` 创建 OrbitControls，`tram.js:213-221` 限定全景模式。鼠标左、右键及滚轮见 `OrbitControls.js:358,1693-1749,1783-1798`，单指与双指见 `OrbitControls.js:371,1899-1933` |
| 静音 | `audio.js:20-26` 切换音量和按钮文字 |
| 购买零件 | `workshop.js:119-140,177-182` 检查余额、扣款、安装并发车 |
| 返回海岸线 | `workshop.js:92-99` 直接发车 |
