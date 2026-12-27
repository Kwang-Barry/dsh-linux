export const LINUX_HICOLOR_ICON_SIZES: readonly number[]

export function generateLinuxHicolorIcons(
  sourcePath?: string,
  outputDir?: string,
): Promise<readonly { readonly size: number; readonly file: string }[]>
