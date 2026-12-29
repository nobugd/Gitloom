# Gitloom 品牌使用指南

![Gitloom 品牌总览](identity.png)

G 的外环代表提交历史。左下穿过外环的线带向右展开，成为字母的横笔。单色版本用留白交代上下穿插关系。字标中 G 的横笔和 t 的顶端沿用斜切，两个 o 保持等宽。

## 按场景选文件

| 用途 | 文件 | 使用建议 |
| --- | --- | --- |
| 深色背景 | [横版 SVG](logo-dark.svg) · [透明 PNG](logo-dark.png) · [独立标志](mark-dark.svg) | 浅色字标，适合深色界面和深色主视觉 |
| 浅色背景 | [横版 SVG](logo-light.svg) · [透明 PNG](logo-light.png) · [独立标志](mark-light.svg) | 深色字标，蓝绿端点加深 |
| 窄版或居中 | [上下组合](logo-stacked.svg) · [独立字标](wordmark.svg) | 适合封面、竖版物料和页脚 |
| 单色工艺 | [黑色组合](logo-black.svg) · [白色组合](logo-white.svg) · [黑标](mark-black.svg) · [白标](mark-white.svg) | 适合单色打印、反白和刻印 |
| 应用与账号 | [桌面图标](app-1024.png) · [站点图标](icon.png) · [头像](avatar.png) | 头像为 512 × 512，适合圆形裁切及 OAuth 应用 |
| 仓库与发布 | [仓库横幅](banner.png) · [无字主视觉](weave.png) | 文字放在左侧暗部，保持右侧织线通透 |
| 社交分享 | [中文](og-zh-CN.png) · [English](og-en.png) · [Español](og-es.png) · [Português](og-pt-BR.png) | 1200 × 630，官网按已启用的语言选图 |

文件名中的 dark、light 指背景颜色。所有 SVG 字标均已转为路径，导入设计软件不需要安装字体。[生成概念稿](concept.png) 仅供追溯，实际发布优先选用矢量文件。

## 排版与颜色

- 以图形 G 的高度为 H。四周至少留出 H 的四分之一。横版组合建议宽度不低于 120 px，空间不足时单用图形。16 至 32 px 的入口优先用深色底板应用图标。
- 图形与字标等比缩放。保留斜切角和交叉处的留白，避免给图形额外添加描边或外发光。
- 以午夜蓝 `#080F24` 和白色承载文字。钴蓝 `#103AFA`、亮蓝 `#037AFF`、青色 `#00C9FF`、薄荷色 `#80FCE3` 用于线带和重点图形。界面状态色沿用项目的 DESIGN.md。
- 宣传正文采用 Inter，技术标签采用 JetBrains Mono。中文优先使用系统无衬线字体。Gitloom 始终仅首字母大写。

## 桌面端资源

仓库内的应用图标矢量母版位于 `GitWeb/src/renderer/src/assets/gitloom-app.svg`，Tauri 打包读取 `GitWeb/src-tauri/icons/loom/`。分发压缩包内的 `desktop/` 包含母版、Windows ICO、ICNS 和常用尺寸 PNG。修改母版后，用项目自带的 Tauri icon 命令导出到临时目录，核对透明边缘和 16 px 效果，再选取打包清单内的文件。

## 图像生成记录

内置 ImageGen 生成两张原始图。应用标志按概念稿重绘，字标单独绘制。下列提示词保留了生成时的目标尺寸，原图以实际像素为准。

### 织线主视觉

> Use case: ads-marketing. A premium ultra-wide 2.4:1 panoramic art-directed brand photograph, full bleed, no lettering, for the Gitloom developer tool. A sculptural textile study visualizing git branches being woven into a single history. On the RIGHT half only, three sweeping flat bands of hundreds of perfectly aligned, fine luminous satin filaments in brilliant ultramarine, electric azure and one narrow glacial mint cross over and under each other, making a bold elegant sculptural twist with a strong underpass shadow and broad smooth bends. Like an exquisite macro photograph of intricately pleated silk, distinctly visible individual parallel threads, grooves, rich deep blue valleys, luminous almost-white turquoise edges, slightly iridescent matte metallic fiber. Bands enter from the TOP edge near x=66%, travel diagonally toward the far right, curve back, and end below the BOTTOM edge. Center of the complex weave at x=76%,y=50%. A dramatic precision studio light grazes the ridges. Extremely tactile, sculptural, minimal, confident art direction, sophisticated industrial design, photorealistic, infinite black midnight navy seamless background. Keep the ENTIRE LEFT 48% absolutely empty almost black midnight navy negative space for later typography, smooth even tone. No letters, logo, symbols, words, dust particles, sparks, bokeh, light trails, wispy smoke, grain, stars or overlays. High resolution 2560x1088.

### G 图形概念

> Use case: logo-brand. A SINGLE iconic symbol for Gitloom, a professional Git developer tool. Isolated on plain solid near-black midnight navy background. Design an exceptionally elegant bold uppercase G monogram made of two interwoven wide flat ribbon strokes. Clever negative space suggesting the crossover of branching paths on a loom. A clear circular G with one distinctive unexpected folded crossover. Bold, intentional broad geometry, a perfect balance of smooth curves and sharply cut diagonal terminals. Strong simple silhouette readable at 16px. Refined minimal premium Swiss tech identity, vector artwork with subtle luminous color transitions from saturated cobalt blue to bright electric sky blue into pale icy mint, with dark blue at the fold. Centered front view, generous margin, square composition. Pure graphic logo only. No other lettering, text, grids, annotations, backgrounds, app tile, mockup, lighting glow, thin outlines, shadows outside the glyph, photographic textures or bevels.
