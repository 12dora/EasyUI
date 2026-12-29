/** 键盘「激活」键:Enter / 空格(按钮、拖柄、可点击块的按下语义)。库内唯一的判定,各处不再各写一份。 */
export function isActivationKey(key: string): boolean {
  return key === "Enter" || key === " ";
}
