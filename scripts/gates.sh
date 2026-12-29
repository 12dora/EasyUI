#!/usr/bin/env bash
# 本地门禁入口:smells / test-lint / typecheck / api:check / vitest 并行跑,各自计时,最后汇总;任一步失败整体非零退出。
#
# 用法(在包根):
#   pnpm gates                          全量(= --full)
#   pnpm gates:changed                  按改动选择(= --changed),开发内循环用
#   bash scripts/gates.sh --failed      只重跑上一次 vitest 失败的测试文件,修完再验用
#   bash scripts/gates.sh --changed [REF]   REF 缺省 HEAD;改动 = git diff REF(含已暂存/未暂存)+ 未跟踪文件
#   bash scripts/gates.sh --list [REF]      只打印 --changed 的决策与各步文件,什么都不跑
#
# --changed 的取舍:
#   - smells 只扫改动文件(不写基线:基线里别的文件对本次是「未扫描」,只会被当作持平);
#   - test-lint(easyui-check-test-lint)只查改动的测试 / 测试辅助文件;扫描器或 .test-lint-baseline.json 变了改为全量扫描(秒级);
#   - typecheck 不能按文件裁剪,始终全项目(tsc incremental,三个 tsconfig 各有 tsbuildinfo);
#   - vitest 只跑 related(改动源文件的依赖者)+ 改动的测试文件 + 遍历源码树 / 读 css 的测试(依赖图看不到它们),一次调用;
#     worker 数经本机调度器 testq 授予(没有 testq 时封顶 4);每次运行都把 JSON 报告写到 node_modules/.cache/easyui-gates/last-vitest.json,--failed 据此重跑;
#   - api:check 只在公共入口 / 其再导出 / data-part 词表相关文件变化时跑;
#   - gallery 几何巡检(alignment 项目,全量约 2–3 分钟):决策判定视觉相关文件有改动时作为额外一路 `alignment` 并行跑
#     (先 pnpm gallery:build,再 playwright --project=alignment;陈列站 / 浏览器端口 5177 固定,同机多个工作树经 flock 串行);
#     改动的 Playwright 用例本身仍只提示命令;
#   - 依赖 / 配置 / 门禁脚本 / CI 工作流 / 删除源文件等改动一律强制全量,决策见 gates-select.mjs。
# --full(pnpm gates):全量门禁检查:smells / test-lint / api:check / typecheck / vitest,
#   再加 bundle:check / pack:check / changelog:check / 全量几何巡检(alignment)。
#   门禁在本地运行,发版前必须通过 pnpm gates(.github/workflows/gates.yml 仅保留为手动触发的工作流)。
#   - changelog:check 的基线缺省取 HEAD 可达的最近 v* 标签,GATES_CHANGELOG_BASE=<ref> 覆盖;它只比较已提交的差异,不看工作区;
#   - alignment 通过后写发版印章 node_modules/.cache/easyui-gates/alignment-<工作区树哈希>.ok;提交后树哈希不变,
#     pnpm release:pack(scripts/pack.mjs)按 HEAD 树哈希核对印章,没有就拒绝打包。工作区在巡检期间变了则不写印章。
# 应急开关:GATES_SKIP_ALIGNMENT=1 跳过几何巡检(汇总里大字标注,不写印章,release:pack 仍会拒绝)。
set -euo pipefail
cd "$(dirname "$0")/.."

MODE=""
REF=HEAD
CHECKS_OUT=""
case "${1:-}" in
  --full | --changed | --list | --failed) MODE=$1; shift ;;
  --alignment-run) MODE=$1; shift ;;
  --checks-run) MODE=$1; shift; CHECKS_OUT=${1:-}; shift || true ;;
  *) echo "用法:bash scripts/gates.sh --full | --changed [REF] | --list [REF] | --failed" >&2; exit 2 ;;
esac
if [[ $MODE == --checks-run && -z $CHECKS_OUT ]]; then echo "缺少输出目录" >&2; exit 2; fi
if [[ $MODE != --failed && $MODE != --alignment-run && $MODE != --checks-run && $# -gt 0 ]]; then REF=$1; shift; fi
if [[ $# -gt 0 ]]; then echo "多余的参数: $*" >&2; exit 2; fi

OUT=$(mktemp -d "${TMPDIR:-/tmp}/easyui-gates.XXXXXX")
CHECKS_DIR=""
trap 'rm -rf "$OUT" ${CHECKS_DIR:+"$CHECKS_DIR"}' EXIT

# ---------------------------------------------------------------- 各步命令
SMELLS_FILES=()
RELATED_FILES=()
TEST_FILES=()

step_smells_full() { pnpm lint || return $?; }
# 不带 --update:任何情况下都不写基线。
step_smells_changed() {
  pnpm exec node ./scripts/check-smells.mjs --config eslint.config.mjs --targets "${SMELLS_FILES[@]}" --baseline .code-smells-baseline.json || return $?
}
step_testlint_full() { pnpm test:lint || return $?; }
# 同样不写基线:--files-from 只判这些文件,新增问题即失败。
step_testlint_changed() { pnpm test:lint --files-from "$OUT/testlint.txt" || return $?; }
step_typecheck() { pnpm typecheck || return $?; }
step_api() { pnpm api:check || return $?; }
step_bundle() { pnpm bundle:check || return $?; }
step_pack() { pnpm pack:check || return $?; }
# 基线:GATES_CHANGELOG_BASE,否则 HEAD 可达的最近 v* 标签;两者都没有时不能判,明说跳过。
step_changelog() {
  local base=${GATES_CHANGELOG_BASE:-}
  if [[ -z $base ]]; then base=$(git describe --tags --abbrev=0 --match 'v[0-9]*' HEAD 2>/dev/null) || base=""; fi
  if [[ -z $base ]]; then
    echo "没有 v* 标签,也没设 GATES_CHANGELOG_BASE:跳过 CHANGELOG 门禁(没有可比对的基线)。"
    return 0
  fi
  echo "CHANGELOG 门禁基线:$base(只比较已提交的差异,不含工作区未提交改动)"
  pnpm changelog:check --base "$base" || return $?
}

# 工作区(含未跟踪、不含 .gitignore)的树哈希:用临时索引算,不动真实索引;提交这批内容后等于 HEAD^{tree}。
worktree_tree() {
  local idx="$OUT/tree-index.$BASHPID"
  cp "$(git rev-parse --git-path index)" "$idx" 2>/dev/null || return 1
  GIT_INDEX_FILE=$idx git add -A -- . >/dev/null 2>&1 && GIT_INDEX_FILE=$idx git write-tree
  local rc=$?
  rm -f "$idx"
  return $rc
}

# 几何巡检:构建陈列站,再以预览模式(CI=1:不复用端口上别人的服务,端口被占就报错)跑 alignment 项目。
# 端口 5177 固定,同机多个工作树 / 并发任务用本机统一锁文件串行;无 testq 时用缺省 4。
ALIGN_LOCK=${XDG_CACHE_HOME:-$HOME/.cache}/devtest-ports/5177.lock
STAMP_DIR=node_modules/.cache/easyui-gates
run_alignment_playwright() {
  local cmd=(env CI=1 "GALLERY_PW_WORKERS=${TESTQ_WORKERS:-4}" pnpm --dir gallery exec playwright test --project=alignment)
  local port_lock="" rc=0
  if command -v flock >/dev/null 2>&1; then
    mkdir -p "$(dirname "$ALIGN_LOCK")"
    exec {port_lock}>"$ALIGN_LOCK"
    if ! flock -n "$port_lock"; then
      echo "等待端口 5177 锁 $ALIGN_LOCK（同机另一任务正在使用该端口）"
      flock "$port_lock"
    fi
  fi
  "${cmd[@]}" || rc=$?
  if [[ -n $port_lock ]]; then exec {port_lock}>&-; fi
  return "$rc"
}

# 远端或缺少 playwright 可执行文件时补装依赖与无头 Chromium,再构建并执行 alignment 巡检。
run_alignment_body() {
  if [[ ! -x gallery/node_modules/.bin/playwright ]]; then
    pnpm install --frozen-lockfile --prefer-offline || return $?
    pnpm --dir gallery exec playwright install chromium --only-shell || return $?
  fi
  pnpm gallery:build || return $?
  run_alignment_playwright || return $?
}

# 构建 + 巡检 + 盖章。调用方已持有本工作树的构建锁(见 step_alignment)。
# 印章按本机工作区树哈希写入,不在远端生成。
align_build_and_stamp() {
  local before after
  before=$(worktree_tree) || before=""
  if command -v testq >/dev/null 2>&1; then
    testq auto --want 12 --mem-per 900 --label "easyui alignment" --fetch gallery/test-results \
      -- bash scripts/gates.sh --alignment-run || return $?
  else
    pnpm gallery:build || return $?
    run_alignment_playwright || return $?
  fi
  after=$(worktree_tree) || after=""
  if [[ -n $before && $before == "$after" ]]; then
    mkdir -p "$STAMP_DIR"
    printf '{"tree":"%s","head":"%s","at":"%s"}\n' "$before" "$(git rev-parse HEAD 2>/dev/null || true)" "$(date -u +%FT%TZ)" >"$STAMP_DIR/alignment-$before.ok"
    find "$STAMP_DIR" -name 'alignment-*.ok' -mtime +30 -delete 2>/dev/null || true
    echo "发版印章已写入 $STAMP_DIR/alignment-$before.ok(提交后树哈希不变即对 release:pack 有效)"
  else
    echo "工作区在巡检期间变化(或取不到树哈希):不写发版印章,release:pack 前请在干净提交上重跑 pnpm gates。"
  fi
}
# 同一工作树的构建锁:整个构建 + 巡检期间持有,两次并发的 gates 不会在同一个 gallery/dist 上一边构建一边被另一份拿去预览。
# 不同工作树的 dist 互相独立,只在 run_alignment_playwright 里串行端口 5177(先取本锁、后取端口锁,没有环路)。
step_alignment() {
  local fd="" rc=0
  if command -v flock >/dev/null 2>&1; then
    mkdir -p "$STAMP_DIR"
    exec {fd}>"$STAMP_DIR/alignment-build.lock"
    echo "取本工作树构建锁 $STAMP_DIR/alignment-build.lock(同一工作树的另一份门禁在跑时在此排队)"
    flock "$fd"
  fi
  align_build_and_stamp || rc=$?
  if [[ -n $fd ]]; then exec {fd}>&-; fi
  return $rc
}

# vitest 统一出口:选测/失败重跑走 testq auto 并回传 JSON 报告;无 testq 时封顶 4。
REPORT=node_modules/.cache/easyui-gates/last-vitest.json
vitest_run() {
  mkdir -p "$(dirname "$REPORT")"
  rm -f "$REPORT"
  local cmd=(pnpm exec vitest "$@" --reporter=default --reporter=json "--outputFile.json=$REPORT")
  if command -v testq >/dev/null 2>&1; then
    testq auto --want 12 --mem-per 500 --label "easyui vitest" --fetch "$REPORT" -- "${cmd[@]}" "--maxWorkers={workers}"
  else
    "${cmd[@]}" "--maxWorkers=${TESTQ_WORKERS:-4}"
  fi
}
step_vitest_full() {
  if [[ -z ${TESTQ_WORKERS:-} && ${TESTQ_LOCAL:-} != 1 ]] && command -v testq >/dev/null 2>&1; then
    mkdir -p "$(dirname "$REPORT")"
    rm -f "$REPORT"
    testq vitest . --isolated --report "$REPORT" || return $?
  else
    vitest_run run || return $?
  fi
}
# related 把改动的测试文件本身也算作命中,所以源码与测试合并成一次调用;只有测试时用 run。
step_vitest_changed() {
  if [[ ${#RELATED_FILES[@]} -gt 0 ]]; then
    vitest_run related --run --passWithNoTests "${RELATED_FILES[@]}" "${TEST_FILES[@]}" || return $?
  else
    vitest_run run --passWithNoTests "${TEST_FILES[@]}" || return $?
  fi
}
step_vitest_failed() { vitest_run run --passWithNoTests "${TEST_FILES[@]}" || return $?; }

# ---------------------------------------------------------------- 选择
# 任何一条 git 命令失败都不能当成「没有改动」:先落到文件,失败就整体非零退出,选择器只读完整的清单。
collect_changes() {
  local untracked
  git -c core.quotepath=off diff --relative --no-renames --name-status "$REF" -- . || return 1
  untracked=$(git -c core.quotepath=off ls-files --others --exclude-standard) || return 1
  if [[ -n $untracked ]]; then printf '%s\n' "$untracked" | sed 's/^/A\t/'; fi
  return 0
}

decide() {
  if ! collect_changes >"$OUT/changes.txt"; then
    echo "收集改动失败(REF=$REF 无效或 git 报错),不能当作没有改动。" >&2
    exit 1
  fi
  node scripts/gates-select.mjs "$OUT" "$REF" <"$OUT/changes.txt"
  mapfile -t SMELLS_FILES <"$OUT/smells.txt"
  mapfile -t RELATED_FILES <"$OUT/related.txt"
  mapfile -t TEST_FILES <"$OUT/tests.txt"
}

decision_field() { node -p "require('$OUT/decision.json').$1"; }

print_plan() {
  local f
  for f in smells testlint related tests; do
    if [[ -s "$OUT/$f.txt" ]]; then
      echo "[$f]"
      sed 's/^/  /' "$OUT/$f.txt"
    fi
  done
}

# 提示文字由选择器给出(hints.txt),这里只在运行结束后再打一遍,免得被步骤日志冲掉。
print_suggestions() {
  if [[ -s "$OUT/hints.txt" ]]; then
    echo "提示:"
    sed 's/^/  /' "$OUT/hints.txt"
  fi
}

# ---------------------------------------------------------------- 并行执行
STEPS=()
SKIPS=()

# run_step <名称> <函数>:后台跑,日志 / 退出码 / 耗时落在 $OUT。
run_step() {
  local name=$1 fn=$2
  STEPS+=("$name")
  (
    local start=$SECONDS rc=0
    "$fn" >"$OUT/$name.log" 2>&1 || rc=$?
    echo "$rc" >"$OUT/$name.rc"
    echo $((SECONDS - start)) >"$OUT/$name.sec"
  ) &
}

# 几何巡检的统一入口:GATES_SKIP_ALIGNMENT=1 时不跑,记入 SKIPS,汇总里大字标注。
alignment_lane() {
  if [[ ${GATES_SKIP_ALIGNMENT:-} == 1 ]]; then
    SKIPS+=("alignment")
  else
    run_step alignment step_alignment
  fi
}

print_skips() {
  [[ ${#SKIPS[@]} -gt 0 ]] || return 0
  echo "  [SKIP] alignment  GATES_SKIP_ALIGNMENT=1"
  echo "  !!! 几何巡检被跳过:布局回归没有任何检查;不写发版印章,pnpm release:pack 会拒绝打包。仅限应急。"
}

summarize() {
  wait
  local failed=0 name rc
  echo
  echo "== 门禁汇总 =="
  for name in ${STEPS[@]+"${STEPS[@]}"}; do
    rc=$(<"$OUT/$name.rc")
    if [[ $rc -eq 0 ]]; then
      printf '  [ok]   %-10s %ss\n' "$name" "$(<"$OUT/$name.sec")"
    else
      printf '  [FAIL] %-10s %ss (exit %s)\n' "$name" "$(<"$OUT/$name.sec")" "$rc"
      failed=1
    fi
  done
  print_skips
  for name in ${STEPS[@]+"${STEPS[@]}"}; do
    if [[ $(<"$OUT/$name.rc") -ne 0 ]]; then
      echo
      echo "---- $name 日志(末 200 行) ----"
      tail -n 200 "$OUT/$name.log"
    fi
  done
  return $failed
}

# 无 git 历史依赖的 6 路全量检查,在单次 testq auto 任务内并行执行并逐路落盘。
FULL_CHECK_LANES=(smells testlint api typecheck bundle pack)
FULL_CHECK_FNS=(step_smells_full step_testlint_full step_api step_typecheck step_bundle step_pack)

run_checks_group() {
  local dir=$1 i name lane_rc failed=0
  if [[ ! -x node_modules/.bin/tsc ]]; then
    pnpm install --frozen-lockfile --prefer-offline || return $?
  fi
  mkdir -p "$dir"
  for i in "${!FULL_CHECK_LANES[@]}"; do
    name=${FULL_CHECK_LANES[$i]}
    (
      local start=$SECONDS rc=0
      "${FULL_CHECK_FNS[$i]}" >"$dir/$name.log" 2>&1 || rc=$?
      echo "$rc" >"$dir/$name.rc"
      echo $((SECONDS - start)) >"$dir/$name.sec"
    ) &
  done
  wait
  for name in "${FULL_CHECK_LANES[@]}"; do
    lane_rc=""
    if [[ -r "$dir/$name.rc" ]]; then lane_rc=$(<"$dir/$name.rc"); fi
    if [[ ! $lane_rc =~ ^[0-9]+$ || $lane_rc -ne 0 ]]; then failed=1; fi
  done
  return "$failed"
}

run_full() {
  if command -v testq >/dev/null 2>&1; then
    CHECKS_DIR="$STAMP_DIR/checks-$$"
    STEPS+=("${FULL_CHECK_LANES[@]}")
    (
      local rc=0 name lane_rc
      mkdir -p "$CHECKS_DIR"
      testq auto --want 8 --mem-per 1500 --label "easyui checks" --fetch "$CHECKS_DIR" \
        -- bash scripts/gates.sh --checks-run "$CHECKS_DIR" >"$OUT/checks-group.log" 2>&1 || rc=$?
      for name in "${FULL_CHECK_LANES[@]}"; do
        lane_rc=""
        if [[ -r "$CHECKS_DIR/$name.rc" ]]; then lane_rc=$(<"$CHECKS_DIR/$name.rc"); fi
        if [[ $lane_rc =~ ^[0-9]+$ && -r "$CHECKS_DIR/$name.sec" && -r "$CHECKS_DIR/$name.log" ]]; then
          echo "$lane_rc" >"$OUT/$name.rc"
          cp "$CHECKS_DIR/$name.sec" "$OUT/$name.sec"
          cp "$CHECKS_DIR/$name.log" "$OUT/$name.log"
        else
          echo $(( rc != 0 ? rc : 1 )) >"$OUT/$name.rc"
          echo 0 >"$OUT/$name.sec"
          cp "$OUT/checks-group.log" "$OUT/$name.log"
        fi
      done
    ) &
  else
    run_step smells step_smells_full
    run_step testlint step_testlint_full
    run_step api step_api
    run_step typecheck step_typecheck
    run_step bundle step_bundle
    run_step pack step_pack
  fi
  run_step vitest step_vitest_full
  run_step changelog step_changelog
  alignment_lane
}

run_changed() {
  [[ ${#SMELLS_FILES[@]} -gt 0 ]] && run_step smells step_smells_changed
  if [[ $(decision_field testLintFull) == true ]]; then
    run_step testlint step_testlint_full
  elif [[ -s "$OUT/testlint.txt" ]]; then
    run_step testlint step_testlint_changed
  fi
  [[ $(decision_field api) == true ]] && run_step api step_api
  [[ $(decision_field typecheck) == true ]] && run_step typecheck step_typecheck
  [[ ${#RELATED_FILES[@]} -gt 0 || ${#TEST_FILES[@]} -gt 0 ]] && run_step vitest step_vitest_changed
  [[ $(decision_field alignment) == true ]] && alignment_lane
  return 0
}

# 上一次 vitest 失败的测试文件;没有记录或没有失败都不当作失败。
decide_failed() {
  local rc=0
  node scripts/gates-select.mjs --failed "$REPORT" >"$OUT/failed.txt" || rc=$?
  if [[ $rc -ne 0 ]]; then exit "$rc"; fi
  mapfile -t TEST_FILES <"$OUT/failed.txt"
  if [[ ${#TEST_FILES[@]} -eq 0 ]]; then
    echo "上一次 vitest 没有失败的测试文件。"
    exit 0
  fi
  echo "重跑上一次失败的 ${#TEST_FILES[@]} 个测试文件:"
  printf '  %s\n' "${TEST_FILES[@]}"
}

case $MODE in
  --alignment-run)
    run_alignment_body
    ;;
  --checks-run)
    run_checks_group "$CHECKS_OUT"
    ;;
  --failed)
    decide_failed
    run_step vitest step_vitest_failed
    summarize
    ;;
  --full)
    echo "全量门禁(= 原 CI 全部检查):smells / test-lint / api:check / typecheck / vitest / bundle:check / pack:check / changelog:check / alignment 几何巡检,并行"
    run_full
    summarize
    ;;
  --list)
    decide
    print_plan
    ;;
  --changed)
    decide
    if [[ $(decision_field empty) == true ]]; then exit 0; fi
    if [[ $(decision_field full) == true ]]; then
      run_full
    else
      run_changed
    fi
    print_suggestions
    if [[ ${#STEPS[@]} -eq 0 ]]; then
      echo "没有需要跑的步骤。"
      print_skips
      exit 0
    fi
    summarize
    ;;
esac
