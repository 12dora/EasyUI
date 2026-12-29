/**
 * 隐水印 v3 编解码常数:唯一的一份,覆盖层、陈列站实验室、解码核与仿真用例都从这里取。
 * 数值由可见性门禁(visibility.test.ts)与扫描(test/sweep.test.ts)、仿真矩阵(capture-sim.test.ts)调定,改动前先跑它们。
 *
 * 原理:零均值带通频域模板叠在中性基座上。覆盖层是不透明像素,经 mix-blend-mode(浅色 multiply / 深色 screen)混合;
 * 每个通道 = 基座 P ± 信号(|s| ≤ P,砖内每通道均值 = 基座,所以没有色偏,只有 ≤ 0.6 L* 的整体变暗 / 变亮)。
 * 信号 = 数据(格符号 × 带通码片)+ 傅里叶同步模板(砖谐波上的若干条正弦线,伪随机相位,线集不对称)。
 */

// ── 砖与布局 ───────────────────────────────────────────────

/** 砖边长(格):GRID × GRID 格,砖在视口上平铺。 */
export const GRID = 24;
/**
 * 每格 CSS px 与砖边长:330 = 2·3·5·11,常见 DPR(1 / 1.25 / 1.5 / 2 / 3)下设备像素砖宽都不是 8 的倍数,
 * JPEG 的 8 px 亮度块网格不会在折叠时同相叠加。
 */
export const CELL_PX = 13.75;
export const TILE_PX = GRID * CELL_PX;
export const CELL_COUNT = GRID * GRID;

/** 公开种子:安全性来自服务端 HMAC,不靠图案保密。 */
export const LAYOUT_SEED = 0x5eed_2a17;
export const TEMPLATE_SEED = 0x9e37_79b9;
export const CHIP_SEED = 0x7f4a_7c15;

// ── 载波与同步模板 ──────────────────────────────────────────

/**
 * 载波中心周期(CSS px)与频带:谐波半径取 [BAND_LOW, BAND_HIGH] × 中心谐波半径。
 */
export const BAND_PERIOD = 18;
export const BAND_LOW = 0.72;
export const BAND_HIGH = 1.4;
/** 同步模板的正弦线条数;任意两线(含数据码片线)至少隔这么多个谐波,峰才分得开。 */
export const TEMPLATE_LINES = 12;
export const LINE_SEPARATION = 3;
/** 数据码片(带通伪随机场)的正弦线条数。 */
export const CHIP_LINES = 6;
/** 模板占总信号能量的比例(其余是数据)。 */
export const TEMPLATE_SHARE = 0.35;

// ── 幅度与形状 ─────────────────────────────────────────────

/**
 * 调制深度(浅色方案,0–255 色阶,峰峰值):每个通道的覆盖层值 = 255 − 深度·(1 − q) 附近,q ∈ [0, 1] 由场经限幅得到。
 * 砖内每个通道的均值相同(中性基座,没有色偏),只有整体变暗 / 变亮(白底 1 色阶 ≈ 0.35 L*,门禁 |ΔL*| ≤ 0.6)。
 * 深色同样的色阶更显眼,× DARK_AMPLITUDE_RATIO。
 */
export const AMPLITUDE = 1.2;
export const DARK_AMPLITUDE_RATIO = 0.8;
/** 通道权重(信号在 R / G / B 上的相对大小,0–1,最大为 1):默认亮度。 */
export const CHANNEL_MIX: readonly [number, number, number] = [1, 1, 1];
/** 限幅的硬度:越大越接近两电平(同样的峰峰值下交流能量更大,峰值与均值差别更小)。 */
export const HARDNESS = 4;
/** 抖动阈值种子(白噪声,逐像素;三个通道共用同一个阈值,中性不变)。 */
export const DITHER_SEED = 0x2c1b_3c6d;

// ── 载荷与纠错 ────────────────────────────────────────────

/** 载荷:64 位(20 位十进制)+ 14 位 HMAC(0–9999)+ CRC-16 = 94 信息位。 */
export const PAYLOAD_BITS = 64;
export const HMAC_BITS = 14;
export const CRC_BITS = 16;
export const INFO_BITS = PAYLOAD_BITS + HMAC_BITS + CRC_BITS;
/** 卷积码 K=9、码率 1/2(生成多项式 0o561 / 0o753,d_free 12),8 个尾比特归零:204 个码位。 */
export const CONV_K = 9;
export const CONV_GENERATORS: readonly number[] = [0o561, 0o753];
export const TAIL_BITS = CONV_K - 1;
export const CODED_BITS = (INFO_BITS + TAIL_BITS) * CONV_GENERATORS.length;

// ── 解码前端 ──────────────────────────────────────────────

/** 长边封顶(与界面传入的 `decodePixels` 一致)、最小边。 */
export const MAX_DECODE_EDGE = 2048;
export const MIN_DECODE_EDGE = 64;
/** 观测平面:高通盒半径、权重用的局部方差盒半径(px)、平坦区方差的下限(色阶²)。 */
export const OBSERVE_HP_RADIUS = 7;
export const OBSERVE_VAR_RADIUS = 5;
export const OBSERVE_VAR_REF_MIN = 0.5;
/** 权重低于它的像素不参与折叠与匹配滤波。 */
export const MIN_PIXEL_WEIGHT = 0.02;
/**
 * 谱同步:分析窗口边长上限、噪声底盒半径(格)、单线信噪比封顶(作图)与扫描打分封顶、假设得分的 z 门槛(软判决:弱线加起来才是证据)、
 * 命中线的峰位残差上限(格)与信噪比下限、旋转范围(弧度)、砖周期上限(px)、保留的假设数。
 */
export const SPECTRUM_EDGE = 1024;
export const SPECTRUM_FLOOR_RADIUS = 8;
export const SPECTRUM_SNR_CAP = 60;
export const SPECTRUM_SCAN_CAP = 12;
export const SPECTRUM_MIN_Z = 6.5;
export const SPECTRUM_INLIER = 0.8;
export const SPECTRUM_INLIER_SNR = 3;
export const SPECTRUM_MAX_ROTATION = 0.35;
export const SPECTRUM_MAX_TILE = 1600;
export const SPECTRUM_TOP = 4;
/** 配准:折叠格边长;互相关峰互相避开多少格;每个符号试多少个候选平移(每个候选一次 Viterbi + CRC,误报上界按它算)。 */
export const FOLD_SIZE = 512;
export const PEAK_EXCLUDE = 4;
export const REGISTER_TOP = 4;
/** 码片查表边长。 */
export const CHIP_LUT = 1024;
