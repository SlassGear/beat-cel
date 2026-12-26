# 第三方组件

Beat Cel 自己的代码采用 [FSL-1.1-MIT](LICENSE)。以下组件各自适用原许可，不受 FSL-1.1-MIT 的限制。确切版本见 `pnpm-lock.yaml`。

| 组件 | 许可 | 用途 |
| --- | --- | --- |
| [libwebp 1.6.0](https://github.com/webmproject/libwebp/tree/v1.6.0) | BSD-3-Clause，另附专利授权 | 动画 WebP 编解码（WASM） |
| [React、React DOM](https://react.dev/) | MIT | 界面 |
| [Radix UI](https://www.radix-ui.com/) | MIT | 无障碍基础组件 |
| [shadcn/ui](https://github.com/shadcn-ui/ui) | MIT | 界面组件源码 |
| [Tailwind CSS](https://tailwindcss.com/)、tailwind-merge、tw-animate-css、clsx | MIT | 样式 |
| [class-variance-authority](https://cva.style/) | Apache-2.0 | 组件样式变体 |
| [Lucide](https://lucide.dev/) | ISC | 图标 |
| [fflate](https://github.com/101arrowz/fflate) | MIT | ZIP 读写 |
| [fast-png](https://github.com/image-js/fast-png) | MIT | PNG 编解码 |
| [omggif](https://github.com/deanm/omggif)（带补丁，见 `patches/`） | MIT | GIF 编解码 |
| [@noble/hashes](https://github.com/paulmillr/noble-hashes) | MIT | SHA-256 |
| tslib | 0BSD | TypeScript 运行时辅助 |

Vite、TypeScript、ESLint、Vitest、Playwright 等只用于构建和测试，不进入产物。

## 说明

- 动画 WebP 由 [libwebp 1.6.0](https://github.com/webmproject/libwebp/tree/v1.6.0) 提供。使用单线程 Emscripten SDK 4.0.23 编译，保留上游 COPYING 和 PATENTS。桥接源码和重建脚本在 `scripts/`，编译产物和 SHA-256 在 `src/codec/vendor/`，与 Null Matte 相同。
- 示例动画来自 SlassGear 的 Null Matte 示例。
