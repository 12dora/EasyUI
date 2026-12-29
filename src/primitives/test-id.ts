/**
 * 子部件 test id:`${testId}-<part>`;宿主没给 `testId` 时子部件也不写 data-test-id(库内不写死任何 test id)。
 */
export function partId(testId: string | undefined, part: string): string | undefined {
  return testId ? `${testId}-${part}` : undefined;
}
