# 版本信息与快照说明(T-084)

> 由 `npm run snapshot` 自动生成,交付前执行,勿手改。

## 当前版本

- **版本**:1.0.0
- **快照 ID**:v1.0.0-20260821-144109
- **生成时间**:2026-08-21 14:41:09
- **清单文件数**:755(113.6 MB)
- **已构建产物**:dist/ 已随快照备份(是,先 `npm run build` 再打快照)

## 快照内容与恢复

- 快照目录:C:\Users\chao\WorkBuddy\2026-08-02-21-23-14\backups/glass-factory-twin-v1.0.0-20260821-144109/
- 内容:manifest.json(全量 SHA-256 清单)+ src/ + docs/ + scripts/ + 根交付文件 + dist/(构建产物)
- **校验**:`node -e "const{createHash}=require('crypto'),fs=require('fs');const m=JSON.parse(fs.readFileSync('manifest.json','utf8'));let bad=m.files.filter(f=>createHash('sha256').update(fs.readFileSync(f.path)).digest('hex')!==f.sha256);console.log(bad.length?'✗ 损坏 '+bad.length:'✓ 全量文件哈希一致')"`(在快照目录内执行)
- **恢复**:将快照内 src/docs/scripts/dist 覆盖回项目,再 `npm install && npm run build` 即可还原该版本
- **历史快照清理**:仅保留最近 N 个目录即可(备份目录位于项目外,不影响 vite 监听)

## 快照历史

- glass-factory-twin-v1.0.0-20260806-224053 | 2026-08-06 22:40:53 | 310 文件 | 45.9 MB
- glass-factory-twin-v1.0.0-20260821-141016 | 2026-08-21 14:10:16 | 755 文件 | 113.6 MB

---
*755 个源码/文档文件已纳入清单哈希。*
