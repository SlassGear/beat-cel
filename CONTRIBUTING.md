# 开发

需要 Node 24 和 pnpm 11。

- `pnpm install`，`pnpm dev`：本地运行，端口 18776。
- `pnpm typecheck`，`pnpm lint`，`pnpm test`：类型、格式、单元测试。
- `pnpm build && pnpm test:e2e`：Chromium 和 Firefox 端到端测试，使用构建结果。
- `pnpm build:studio`：生成给 Rift Frame 用的 ZIP 和 `studio-manifest.json`，在 `output/studio/`。

## 约定

- 取帧和差异分数与 Rift Frame 的 `studio/cadence.py` 必须算出相同数字。`tests/fixtures/cadence-cases.json` 是两边共用的用例，由 Rift Frame 生成；改算法时两个仓库一起改。
- 只复用已有的帧，不合成新画面，不自动推荐该删哪一帧。
- 参考节奏在 `src/data/rhythms.json`，每条都要有来源。
- 示例由 `scripts/prepare-demos.py` 从 Null Matte 的示例生成。
