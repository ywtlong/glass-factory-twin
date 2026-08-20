// 材质体系基调参数(T-021):全厂统一材质库的"质感参数"集中管理
// 分工:本文件管"材质质感基调"(金属度/粗糙度/拉丝纹理等);各设备"颜色"仍由
//      equipment-config.js 各段管理(材质库工厂函数按需传入设备颜色覆盖基调)。
// 约定:brushed = 拉丝不锈钢、painted = 烤漆金属、glass = 玻璃高光、
//      rubber = 橡胶、plastic = 塑料;调整本文件即全局调整设备/厂房材质质感。
export const MATERIALS = {
  // 拉丝不锈钢:高金属度 + 低粗糙度 + 方向性拉丝纹理
  // roughnessMap 是乘性调制(final roughness = base × 纹理值),故条纹取值须接近 1:
  //   light(糙条纹)0.98 × 基准 0.4 ≈ 0.39,dark(光条纹)0.78 × 0.4 ≈ 0.31,
  // 产生"大部分哑光、条纹方向微亮"的拉丝反光;纹理同时作 bumpMap 增强方向性高光
  brushed: {
    base: 0xb8c4cf, // 默认不锈钢基色(浅钢灰)
    metalness: 1.0,
    roughness: 0.4,
    brush: { lines: 120, light: 0.98, dark: 0.78 }, // 拉丝纹理参数
    bumpScale: 0.003, // 拉丝凹凸强度(方向性高光)
  },

  // 烤漆金属:低-中金属度 + 中粗糙度 + 稍强环境反射,呈现工业烤漆(清漆)质感
  painted: {
    metalness: 0.55,
    roughness: 0.42,
  },

  // 玻璃:物理 PBR 玻璃(T-056)—— MeshPhysicalMaterial + transmission 真实折射/反射
  // 厚度感/边缘青绿 = Beer 定律体积衰减:衰减色 attenuationColor(浮法玻璃铁杂质吸红,
  //   透射光偏青绿)× 感知厚度 thickness;掠射角穿行距离大 → 玻璃边缘/厚处更绿(与实物
  //   一致);表面微起伏 = 程序化法线贴图(normalMap,波纹+微瑕,真实玻璃非完美平面);
  // 透明度按调用点覆盖(缠绕膜/PVB 等"非玻璃半透明件"须显式传 transmission:0 回退)。
  glass: {
    opacity: 0.9, // 基准透明度(物理玻璃近全透;半透明调用点仍可覆盖)
    metalness: 0.0,
    roughness: 0.05,
    envMapIntensity: 1.6,
    // —— T-056 PBR 物理玻璃 ——
    transmission: 1.0, // 全透射:透过玻璃看到背景折射像(真实折射/反射)
    ior: 1.5, // 玻璃折射率(标准 1.5)
    thickness: 0.12, // 感知厚度(m):决定体积衰减距离(厚 → 更青绿)
    attenuationColor: 0x9fd8cf, // 衰减色:浮法玻璃青绿(铁杂质)
    attenuationDistance: 0.35, // 衰减距离(m):越小衰减越强(越绿)
    normal: { scale: 0.03, waves: 16, amp: 0.5 }, // 表面微起伏法线贴图参数
  },

  // 橡胶:无金属 + 高粗糙度(哑光),轮胎/触边/缓冲垫共用
  rubber: {
    metalness: 0.0,
    roughness: 0.88,
  },

  // 塑料:无金属 + 中粗糙度 + 轻微环境反射,电控柜/灯罩等工程塑料件共用
  plastic: {
    metalness: 0.0,
    roughness: 0.42,
    envMapIntensity: 0.4,
  },
};
