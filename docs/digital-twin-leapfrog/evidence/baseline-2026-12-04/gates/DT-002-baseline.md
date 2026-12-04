# DT-002 基线闸门报告

| 项目 | 值 |
|---|---|
| HEAD | `0a763111d97af150b829fb78dde7b8c37d99418c` |
| 分支 | `master` |
| 脏文件数 | 1855 |
| 结果 | **pass** |
| build 模块数 | 236 |
| build 主包 | `index-JcQDiqF9.js` / 1211.05 kB |
| test:all | 233/233 通过，0 失败 |
| test:live | 5 通过，0 失败 |

## 闸门检查

| 检查 | 结果 |
|---|---|
| dev-stop 退出码 0 | 通过 |
| build 退出码 0 | 通过 |
| build 模块数 > 0 | 通过 |
| test:all 退出码 0 | 通过 |
| test:all 失败数 0 | 通过 |
| test:live 退出码 0 | 通过 |
| test:live 失败数 0 | 通过 |
| dist 主包存在 | 通过 |

## 命令耗时

| 步骤 | 退出码 | 耗时 ms |
|---|---:|---:|
| dev-stop | 0 | 353 |
| build | 0 | 2588 |
| test:all | 0 | 33745 |
| test:live | 0 | 28818 |

## 制品哈希

| 文件 | 字节 | SHA-256 |
|---|---:|---|
| `index-JcQDiqF9.js` | 1211054 | `dc71f496c6a5428680a34b44367030920e00144dc4bf3c5c6e0cfa62d9a140dc` |
| `three-omTTc7UX.js` | 851598 | `c1c1c611ec9005013d7e911a86485ee92461f57d12010055b42588b5c0f0b452` |

本报告由 `scripts/dt-baseline-gate.mjs` 生成；所有步骤绑定同一 HEAD。
