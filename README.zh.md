# 最终身份计划 v1：浏览器演示

官网：[finalidentityplan.org](https://finalidentityplan.org)

仓库：https://github.com/finalidentityplan/v1-demo

这是一个完全在浏览器本地运行的功能演示。它加载两个真正的 WebAssembly 模块：
核心协议（C11 参考实现）与纸张渲染器（Rust），不向任何服务器发送数据。

```text
wasm/fip1-core.{js,wasm}   核心协议，C11 参考实现（17 KB）
wasm/fip1-paper.wasm       证书 -> A4 PNG，Rust shell 生成器（6.0 MB）
```

## 能做什么

| 面板 | 操作 |
|---|---|
| 身份 | 新建随机身份；导入 44 词助记词；导入 35 字节根秘密；显示两者 |
| 证书 | 设置有效期与元数据；创建；从 Base32 或 hex 导入；导出 Base32 或原始字节；本地证书库 |
| 主动签名 | 对 UTF-8 文本或文件签名；用已载入证书验证下载的签名包 |
| 挑战响应 | 生成 32 字节 nonce；响应；验证响应包 |
| 公钥分发函 | 渲染 A4 300 DPI PNG，中英混合 / 英文 / 中文（首次使用才下载 6 MB 模块） |
| 公钥哈希图标 | 由证书 H 渲染两幅 8×8 图标阵列 |

签名要跑四组 SLH-DSA-256s，浏览器里约 11 秒；纸张渲染在下载完 6 MB 模块后约 1 秒。

打开页面时只加载 17 KB 的核心模块；分发函模块在第一次生成时下载，界面会显示
下载与渲染两个状态。

界面中英可切换，默认英文；用右上角的 中文 / EN，或直接用 `?lang=zh`、`?lang=en` 打开。

## 文件

| 文件 | 用途 |
|---|---|
| `index.html`、`app.css` | 页面 |
| `app.js` | UI 层（只碰 DOM） |
| `fip1.js` | wasm 绑定：身份、证书、签名、纸张 |
| `selftest.html` | 浏览器内自测 |
| `wasm/` | 两个编译产物 |
| `tools/build-wasm.sh` | 从固定提交重新编译两个模块 |
| `tools/charset.txt` | 字体子集化保留的字符 |

## 本地运行

```sh
python3 -m http.server 8080
# 打开 http://localhost:8080/
```

必须用本地 HTTP 服务：`fetch` 不能从 `file://` 加载 `.wasm`，
`crypto.getRandomValues` 也需要安全上下文（localhost 满足）。

## 浏览器自测

打开 `http://localhost:8080/selftest.html`，会跑完整链路并输出 PASS/FAIL：

- `K = 0` 助记词与规范向量一致；
- `K = 0` 证书 489 字节，H 与向量一致；
- 签名 119,432 字节，验证通过，翻转一个签名字节被拒；
- 换数据后签名被拒（`FORMAT`，包内 `m` 不再匹配）；
- 挑战包 119,368 字节，错误 nonce 被拒，篡改签名被拒；
- Base32 往返一致；
- 纸张渲染产出 PNG。

## 构建来源

两个模块都是从已发布仓库编译的，不是从私有目录复制：

| 模块 | 来源 | 提交 |
|---|---|---|
| `fip1-core.*` | [v1-core-reference-implementation](https://github.com/finalidentityplan/v1-core-reference-implementation) | `903257b4dc06ef6fb245ab9f52b0a17127ea00df` |
| `fip1-paper.wasm` | [v1-shell-paper-generator](https://github.com/finalidentityplan/v1-shell-paper-generator) | `bafbedcbee2925b7eb59cdf1f6082ec4a68ca204` |

用 `tools/build-wasm.sh` 重现（需要 emscripten、带 `wasm32-unknown-unknown`
目标 Rust、以及 fonttools）。

纸张模块内嵌的 Noto Sans CJK SC Regular/Bold 被裁剪到 `tools/charset.txt`
中的字符（ASCII、Latin-1、CJK 标点、全角，以及《通用规范汉字表》8105 字）。
已验证子集化不改变渲染输出（逐字节一致），同时让模块体积满足 Cloudflare
Pages 的单文件上限。

## 部署

Cloudflare Pages：

- 框架预设：**None**
- 构建命令：留空
- 输出目录：`/`
- 自定义域名：`demo.finalidentityplan.org`

CI 不执行构建，wasm 产物直接提交在仓库里。

## 限制

- 每次签名约 14 秒，这是 SLH-DSA-256s 的固有代价，不是演示的缺陷。
- 身份只存在 `sessionStorage`，关闭标签页即丢失；证书存在 `localStorage`。
  两者都不适用于真实场景。
- 字体是子集，8105 字表之外的生僻字可能无法在纸张上渲染。
- 本项目未审计。它演示协议，不是钱包。

## 相关仓库

| 仓库 | 内容 |
|---|---|
| [v1-core-spec](https://github.com/finalidentityplan/v1-core-spec) | 核心规范与规范向量 |
| [v1-core-reference-implementation](https://github.com/finalidentityplan/v1-core-reference-implementation) | 核心 wasm 源码 |
| [v1-shell-cert-spec](https://github.com/finalidentityplan/v1-shell-cert-spec) | Base32 与 Data Matrix 编码 |
| [v1-shell-icons-spec](https://github.com/finalidentityplan/v1-shell-icons-spec) | H 图标，运行时加载 |
| [v1-shell-paper-generator](https://github.com/finalidentityplan/v1-shell-paper-generator) | 纸张 wasm 源码 |
| [v1-homepage](https://github.com/finalidentityplan/v1-homepage) | 官网 |

## 许可证

Copyright 2026 Final Identity Plan contributors。

Apache License 2.0。见 [LICENSE](LICENSE) 与 [NOTICE](NOTICE)。
