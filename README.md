<p align="center">
  <img src="brand/sg-06-cart-256.png" width="128" height="128" alt="SG-06 Beat Cel cartridge" />
  &nbsp;&nbsp;&nbsp;&nbsp;
  <img src="brand/sg-06-unit-256.png" width="128" height="128" alt="SG-06 Beat Cel unit" />
</p>

# SG-06 Beat Cel（像素动画节拍台）

在浏览器里给像素动画抽帧、复制帧、调整停留时间，让平滑的动画有传统像素动画的停顿感。素材不上传。属于 [SlassGear](https://slassgear.com) 工具集。

Browser-local timing editor for pixel animation: drop frames, repeat frames, change how long each one stays, and repair a few pixels. It only reuses the frames you have; it never draws new in-betweens.

<p align="center">
  <img src="docs/screenshots/editor.png" alt="时间轴编辑器：上排原帧，下排结果" width="49%" />
  <img src="docs/screenshots/about.png" alt="SG-06 Beat Cel 机体铭牌" width="49%" />
</p>

## 能做什么

- **时间轴**：上排是全部原帧，下排是结果，宽度就是停留时间。可以删除、复制、排序、把原帧拖回任意位置、拖边改时长，都能撤销。
- **按帧率铺一遍**：填取帧帧率和倍速，得到一个起点，再手工改。
- **差异分数**：相邻两张画面变化有多大，以及删掉一张后前后两张差多少。只供参考，不自动选帧。
- **节奏**：把当前结果写成 `A→B→A→C` 的形式，可以对照经典游戏的待机节奏。
- **修像素**：铅笔、橡皮、取色、框选移动、从前后帧复制一块。修补存为新的一张，原帧不变。
- **同步预览**：原版和结果一起播放，可换背景、放大倍数和速度。

| 导入 | 导出 |
| --- | --- |
| PNG 序列、文件夹、ZIP | PNG 序列 ZIP |
| 图集加 `animation.json` | 图集加 `animation.json`，重复的图只存一份 |
| 动画 WebP、GIF | 动画 WebP（无损）、GIF（最多 255 色，时间精度 10 毫秒） |
| `.beatcel` 工程 | `.beatcel` 工程 |

最多 600 帧，单边 8192 px，展开后 768 MiB。

## 快捷键

空格播放，`←` `→` 选步，`D` 复制，`Delete` 删除，`Ctrl+Z` 撤销，`Ctrl+Shift+Z` 重做，`Ctrl+A` 全选，按住 `Shift` 或 `Ctrl` 点击可多选。

## 在 Rift Frame 里使用

Rift Frame 用 `#host=h3studio` 打开这个页面，通过 `h3studio.cadence/1` 协议传入动画并取回结果。消息格式写在 `src/lib/host.ts`。

开发与发布见 [CONTRIBUTING.md](CONTRIBUTING.md)，第三方组件见 [THIRD_PARTY.md](THIRD_PARTY.md)。

## 许可 / License

个人和商业使用均免费，禁止二次分发、镜像搬运、重新打包和倒卖，条款见 [SlassGear EULA](LICENSE)。自 v0.2.1 起适用；v0.2.0 及更早版本已按 MIT 发布，仍按 MIT 授权。

Free for personal and commercial use; redistribution, mirroring, repackaging and resale are not allowed. See the [SlassGear EULA](LICENSE). It applies from v0.2.1; versions up to v0.2.0 were released under MIT and stay under MIT.
