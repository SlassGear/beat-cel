# 第三方组件

- 界面组件来自 [shadcn/ui](https://github.com/shadcn-ui/ui)，MIT。Radix UI、React、Vite、Tailwind CSS、Lucide、fflate、fast-png、omggif 等依赖及版本由 pnpm 锁文件记录。
- 动画 WebP 由 [libwebp 1.6.0](https://github.com/webmproject/libwebp/tree/v1.6.0) 提供。使用单线程 Emscripten SDK 4.0.23 编译，保留上游 COPYING 和 PATENTS。桥接源码和重建脚本在 `scripts/`，编译产物和 SHA-256 在 `src/codec/vendor/`，与 Null Matte 相同。
- 示例动画来自 SlassGear 的 Null Matte 示例。
