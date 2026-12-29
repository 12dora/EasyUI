/** Stable DOM id of a tab button, so panels can point back at it. */
export function tabTriggerId(idBase: string, key: string): string {
  return `${idBase}-tab-${key}`;
}

/** Stable DOM id of the panel owned by a tab. */
export function tabPanelId(idBase: string, key: string): string {
  return `${idBase}-panel-${key}`;
}
