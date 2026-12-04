#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
IMP-01 设备参数快照生成器
==========================

把 docs/equipment-vendors/equipment.json（可溯源数据集）编译成
src/config/vendor-params.generated.js（构建期只读快照），供
src/twin/equipment-profile.js 等产品侧模块消费。

设计约束
--------
1. 产物是**纯数据**模块：零 import、零副作用、可直接被 vite 打包进主包。
2. 文件头绑定源数据 sha256（前 12 位）+ 记录数 + 生成器版本；产品侧守卫
   scripts/test-vendor-params.mjs 会重算 sha 校验，源数据被改动而快照未
   重新生成 -> 守卫判红。这是「参数溯源贯通」可证伪的基础。
3. 幂等：同一份 equipment.json 重跑两次必须逐字节一致（不写时间戳，
   不写随机顺序，Python dict 顺序按源顺序固定）。
4. 不虚构：源数据里没有的字段一律不输出（不填 0、不填 null 占位），
   下游按「字段缺失 = 无厂商依据」处理，fail-closed。
5. schemaVersion 必须与源数据一致，版本不匹配直接失败退出。

用法
----
    python docs/equipment-vendors/gen_params.py            # 生成
    python docs/equipment-vendors/gen_params.py --check     # 只校验产物是否最新
"""

import argparse
import hashlib
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
SRC_JSON = os.path.join(HERE, "equipment.json")
OUT_JS = os.path.join(ROOT, "src", "config", "vendor-params.generated.js")

GENERATOR_ID = "gen_params.py"
GENERATOR_VERSION = "1.0.0"
EXPECTED_SCHEMA = 2

# 参与快照的数值字段：只在源记录里真实存在时才输出。
# 键 = 源字段名，值 = 产物里的字段名（保持同名，减少心智负担）。
NUMERIC_FIELDS = [
    ("max_length_mm", "maxLengthMm"),
    ("max_width_mm", "maxWidthMm"),
    ("min_length_mm", "minLengthMm"),
    ("min_width_mm", "minWidthMm"),
    ("thickness_min_mm", "thicknessMinMm"),
    ("thickness_max_mm", "thicknessMaxMm"),
    ("installed_power_kva", "installedPowerKva"),
    ("installed_power_kw", "installedPowerKw"),
    ("line_speed_m_min", "lineSpeedMMin"),
    ("line_length_m", "lineLengthM"),
    ("accuracy_mm", "accuracyMm"),
    ("weight_kg", "weightKg"),
    ("design_pressure_mpa", "designPressureMpa"),
    ("operating_pressure_mpa", "operatingPressureMpa"),
    ("design_temp_c", "designTempC"),
    ("operating_temp_c", "operatingTempC"),
    ("cycle_time_h", "cycleTimeH"),
]

TEXT_FIELDS = [
    ("model", "model"),
    ("capacity_value", "capacityValue"),
    ("capacity_unit", "capacityUnit"),
    ("notes", "notes"),
    ("source_url", "sourceUrl"),
    ("source_type", "sourceType"),
    ("source_date", "sourceDate"),
    ("confidence", "confidence"),
]


def sha256_of(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()


def load_source():
    with open(SRC_JSON, "r", encoding="utf-8") as f:
        data = json.load(f)
    schema = data.get("schemaVersion")
    if schema != EXPECTED_SCHEMA:
        sys.exit(
            "gen_params: schemaVersion mismatch (found %r, expected %r)"
            % (schema, EXPECTED_SCHEMA)
        )
    return data


def build_payload(data, src_sha):
    """把源数据裁剪成本项目真正需要的形状。

    刻意只带「产品侧会消费」的字段：capacity_* 是产能口径原文（字符串，
    含前提，不可解析成裸数字），confidence / source_* 是溯源链，
    其余数值字段按存在与否条件输出。
    """
    vendors = []
    for v in data["vendors"]:
        vendors.append(
            {
                "vendorId": v["vendor_id"],
                "nameCn": v["name_cn"],
                "nameEn": v.get("name_en", ""),
                "country": v.get("country", ""),
                "categories": v.get("categories", ""),
                "website": v.get("website", ""),
                "confidence": v.get("confidence", ""),
                "sourceType": v.get("source_type", ""),
            }
        )

    equipment = []
    for e in data["equipment"]:
        rec = {
            "equipmentId": e["equipment_id"],
            "vendorId": e["vendor_id"],
            "category": e["category"],
        }
        for src_key, out_key in TEXT_FIELDS:
            if src_key in e and e[src_key] not in (None, ""):
                rec[out_key] = e[src_key]
        for src_key, out_key in NUMERIC_FIELDS:
            if src_key in e and e[src_key] is not None:
                rec[out_key] = e[src_key]
        if "retrieval_round" in e:
            rec["retrievalRound"] = e["retrieval_round"]
        equipment.append(rec)

    return {
        "schemaVersion": data["schemaVersion"],
        "retrievedAt": data.get("retrievedAt", ""),
        "retrievedAtRound2": data.get("retrievedAtRound2", ""),
        "sourceSha256": src_sha,
        "vendors": vendors,
        "equipment": equipment,
    }


def render_js(payload):
    header = [
        "// AUTO-GENERATED. DO NOT EDIT.",
        "// source: docs/equipment-vendors/equipment.json @ %s" % payload["sourceSha256"][:12],
        "// generator: %s v%s" % (GENERATOR_ID, GENERATOR_VERSION),
        "// schemaVersion: %d | vendors: %d | equipment: %d"
        % (payload["schemaVersion"], len(payload["vendors"]), len(payload["equipment"])),
        "// 重建：python docs/equipment-vendors/gen_params.py",
        "// 守卫：scripts/test-vendor-params.mjs 会重算源数据 sha256 并比对下方 SOURCE_SHA256。",
        "",
    ]
    body = json.dumps(payload, ensure_ascii=False, indent=2, sort_keys=False)
    lines = [
        "/** 源数据整文件 sha256，供守卫重算比对（不得手工修改本文件） */",
        "export const SOURCE_SHA256 = %s;"
        % json.dumps(payload["sourceSha256"], ensure_ascii=False),
        "",
        "export const GENERATOR = %s;"
        % json.dumps(
            "%s@%s" % (GENERATOR_ID, GENERATOR_VERSION), ensure_ascii=False
        ),
        "",
        "/** 设备参数快照（字段缺失 = 无厂商依据，下游 fail-closed） */",
        "export const VENDOR_PARAMS = %s;" % body,
        "",
        "export default VENDOR_PARAMS;",
        "",
    ]
    return "\n".join(header + lines)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument(
        "--check",
        action="store_true",
        help="只校验现有产物是否与源数据同步（不同步则退出码 1）",
    )
    args = ap.parse_args()

    data = load_source()
    src_sha = sha256_of(SRC_JSON)
    payload = build_payload(data, src_sha)
    text = render_js(payload)

    if args.check:
        if not os.path.exists(OUT_JS):
            print("gen_params --check: missing %s" % OUT_JS)
            return 1
        with open(OUT_JS, "r", encoding="utf-8", newline="") as f:
            current = f.read()
        if current == text:
            print("gen_params --check: in sync (sha %s)" % src_sha[:12])
            return 0
        print("gen_params --check: OUT OF SYNC -> rerun gen_params.py")
        return 1

    # 显式 LF，避免 Windows 默认 CRLF 导致跨平台字节不一致
    with open(OUT_JS, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)

    print(
        "gen_params: wrote %s (%d bytes) vendors=%d equipment=%d source_sha=%s"
        % (
            os.path.relpath(OUT_JS, ROOT),
            len(text.encode("utf-8")),
            len(payload["vendors"]),
            len(payload["equipment"]),
            src_sha[:12],
        )
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
