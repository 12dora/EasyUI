/** 见 `browser-test-utils.mjs`:真实浏览器几何用例的最小 Page 结构类型。 */
export interface BrowserPage {
  setContent(html: string): Promise<void>;
  evaluate<T>(callback: () => T): Promise<T>;
  close(): Promise<void>;
}

export function measureInBrowser<T>(
  html: string,
  measure: (page: BrowserPage) => Promise<T>,
  viewport?: { width: number; height: number },
): Promise<T>;
