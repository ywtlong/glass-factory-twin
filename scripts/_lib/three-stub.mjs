// three 最小桩(仅测试用,DT-203)
// ---------------------------------------------------------------------------
// 本 worktree 不带 node_modules(不安装依赖),而 src/fx/device-fault.js 顶层
// import 'three' 只为拿 THREE.Color。这里提供**只够跑通该模块**的最小实现,
// 由 three-stub-loader.mjs 把说明符 'three' 重定向到本文件。
// 纪律:只实现被测代码真实用到的成员(construct / copy),不臆造 API。
// ---------------------------------------------------------------------------

export class Color {
  constructor(hex = 0xffffff) {
    this.isColor = true;
    this.hex = hex >>> 0;
  }

  set(hex) {
    this.hex = hex >>> 0;
    return this;
  }

  // device-fault 用 emissive.copy(故障色) / emissive.copy(黑) 直接覆盖
  copy(other) {
    this.hex = other && other.hex !== undefined ? other.hex >>> 0 : 0xffffff;
    return this;
  }

  clone() {
    return new Color(this.hex);
  }

  equals(other) {
    return !!other && other.hex === this.hex;
  }
}
