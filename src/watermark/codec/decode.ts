/**
 * 解码管线:封顶 → 按通道权重投影成观测平面(高通 × 权重)→ 谱里找同步模板的谐波线(缩放 / 旋转 / 切变)→ 折叠
 * → 与模板互相关得候选平移(先 +B,不过再 −B)→ 逐候选在折叠格上匹配滤波 → 码位软值 → Viterbi → CRC。
 * CRC 通过(且版本对)是解码阶段的成功判据;最终归属由服务端校验 HMAC 确认。
 */
import type { DecodeDiagnostics, DecodeErrorCode, DecodeResult, PixelBuffer } from "../decoder/types";
import { infoBitsToDigits, type DecodedDigits } from "./bits";
import { FOLD_SIZE, MAX_DECODE_EDGE, MIN_DECODE_EDGE } from "./constants";
import { viterbiDecode } from "./conv";
import { templateField } from "./field";
import { codecLayout } from "./layout";
import { cellStats, softBits, type CellStats } from "./cells";
import { foldObservation, type Fold } from "./fold";
import { observe, type Observation } from "./observe";
import { capturePlane, type RgbaImage } from "./plane";
import { registerNegative, registerPositive, syncRatio, transform2, type Candidate } from "./register";
import { computeSpectrum, findTemplate, type SpectralFit } from "./spectrum";
import { resolveCodecStyle, type CodecTuning, type ResolvedStyle } from "./style";
import { cellView, enhancedView } from "./views";

export interface DecodeCaptureOptions {
  signal?: AbortSignal;
  /** 编码参数(缺省 = 生产缺省;只有陈列站实验室解非缺省参数的截图时传)。 */
  style?: CodecTuning;
}

interface Trial {
  stats: CellStats;
  decoded: DecodedDigits;
}

/** 解码前半段:观测平面 → 谱同步 → 折叠 → 候选平移。 */
interface Prepared {
  style: ResolvedStyle;
  obs: Observation;
  fit: SpectralFit | null;
  fold: Fold | null;
  /** 符号 + 的候选平移,按互相关峰值从高到低。 */
  candidates: Candidate[];
}

function prepareCapture(image: RgbaImage, options: DecodeCaptureOptions, diag: DecodeDiagnostics): Prepared {
  const check = () => checkAbort(options.signal);
  const style = resolveCodecStyle(options.style);
  const plane = capturePlane(image, style.mix, MAX_DECODE_EDGE);
  diag.processed = { x: plane.width, y: plane.height };
  const obs = observe(plane);
  diag.stages.push(`observe@${plane.width}`);
  check();
  const fit = findTemplate(computeSpectrum(obs), codecLayout(style).template);
  diag.stages.push("spectrum");
  check();
  if (!fit) return { style, obs, fit, fold: null, candidates: [] };
  diag.lattice = latticeOf(fit);
  const fold = foldObservation(obs, fit.map);
  const candidates = registerPositive(fold, templateSpectrum(style));
  diag.syncScore = syncRatio(candidates);
  diag.stages.push("register");
  check();
  return { style, obs, fit, fold, candidates };
}

/** 模板场的 FOLD_SIZE² 频谱(按参数缓存)。 */
const templates = new Map<string, ReturnType<typeof transform2>>();
function templateSpectrum(style: ResolvedStyle) {
  const key = `${style.cellPx}:${style.band}:${style.templateLines}:${style.chipLines}`;
  let hit = templates.get(key);
  if (!hit) {
    hit = transform2(templateField(style, FOLD_SIZE));
    templates.set(key, hit);
    if (templates.size > 3) templates.delete(templates.keys().next().value!);
  }
  return hit;
}

export function decodeCapture(image: RgbaImage, options: DecodeCaptureOptions = {}): DecodeResult {
  checkAbort(options.signal);
  const diag = emptyDiagnostics(image);
  if (Math.min(image.width, image.height) < MIN_DECODE_EDGE) return failure(diag, "too_small");
  const { style, obs, fit, fold, candidates } = prepareCapture(image, options, diag);
  if (!fit || !fold) return failure(diag, "no_lattice", obs);
  const search = searchCandidates({ fold, style, candidates, signal: options.signal });
  if (search.trial) return success(diag, search.trial, obs, style);
  return failure(diag, search.best ? "crc" : "no_signal", obs, search.best ?? undefined, style);
}

interface SearchOutcome {
  trial: Trial | null;
  /** 第一个候选的格统计(失败时用于折叠视图)。 */
  best: CellStats | null;
}

/** 先试符号 + 的候选,不过再试符号 − 的候选(惰性生成);第一个 CRC 通过的即返回。 */
function searchCandidates(input: { fold: Fold; style: ResolvedStyle; candidates: Candidate[]; signal?: AbortSignal }): SearchOutcome {
  const { fold, style, candidates, signal } = input;
  const outcome: SearchOutcome = { trial: null, best: null };
  const attempt = (candidate: Candidate): boolean => {
    checkAbort(signal);
    const stats = cellStats(fold, candidate, style);
    const decoded = infoBitsToDigits(viterbiDecode(softBits(stats.corr, style)));
    outcome.best ??= stats;
    if (!decoded) return false;
    outcome.trial = { stats, decoded };
    return true;
  };
  if (candidates.some(attempt)) return outcome;
  registerNegative(fold, templateSpectrum(style)).some(attempt);
  return outcome;
}

function latticeOf(fit: SpectralFit): NonNullable<DecodeDiagnostics["lattice"]> {
  const { bxx, bxy, byx, byy } = fit.map;
  const det = bxx * byy - bxy * byx;
  return { v1: { x: byy / det, y: -bxy / det }, v2: { x: -byx / det, y: bxx / det }, score: fit.matched };
}

function success(diag: DecodeDiagnostics, trial: Trial, obs: Observation, style: ResolvedStyle): DecodeResult {
  diag.stages.push("crc");
  const decoded = trial.decoded;
  return { ok: true, digits: decoded.digits, payload: decoded.payload, enhanced: enhancedView(obs), folded: cellView(trial.stats, style), diagnostics: diag };
}

function failure(diag: DecodeDiagnostics, error: DecodeErrorCode, obs?: Observation, stats?: CellStats, style?: ResolvedStyle): DecodeResult {
  diag.error = error;
  return {
    ok: false,
    enhanced: obs ? enhancedView(obs) : cellView(null, resolveCodecStyle()),
    folded: cellView(stats ?? null, style ?? resolveCodecStyle()),
    diagnostics: diag,
  };
}

function emptyDiagnostics(image: RgbaImage): DecodeDiagnostics {
  return {
    stages: [],
    input: { x: image.width, y: image.height },
    processed: { x: image.width, y: image.height },
    lattice: null,
    syncScore: 0,
    error: null,
  };
}

function checkAbort(signal?: AbortSignal): void {
  if (!signal?.aborted) return;
  throw typeof DOMException === "function" ? new DOMException("Aborted", "AbortError") : Object.assign(new Error("Aborted"), { name: "AbortError" });
}

export type { PixelBuffer };
