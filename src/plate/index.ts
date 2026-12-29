/**
 * `@easy-enterprise/ui/plate` —— 大陆车牌规范写法与格式(纯函数,服务端可用)。共用用例:`@easy-enterprise/ui/plate/cases.json`。
 *
 *   import { plateText, plateInvalid, plateRule } from "@easy-enterprise/ui/plate";
 */

export {
  DEFAULT_FREQUENT_PROVINCES,
  PLATE_INVALID_MESSAGE,
  PLATE_MAX_LENGTH,
  PLATE_MIN_LENGTH,
  PLATE_PROVINCES,
  PLATE_REST_MAX,
  PLATE_SUFFIXES,
  PLATE_SUFFIX_CHOICES,
  PLATE_TRAILER_BODY_MAX,
  PLATE_TRAILER_SUFFIXES,
  isNewEnergyPlate,
  isPlate,
  isPlateProvince,
  orderedProvinces,
  plateInvalid,
  plateKey,
  plateProblem,
  plateRule,
  plateSuffixOf,
  plateText,
  prefillPlate,
  splitPlate,
  splitTrailer,
  withPlateSuffix,
  type PlateTrailerParts,
} from "./plate";
