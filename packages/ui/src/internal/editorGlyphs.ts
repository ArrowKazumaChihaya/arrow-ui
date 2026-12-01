/**
 * ArRichTextEditor の道具の絵（部品の中だけで使う）。
 * line：ライブラリの線（書類集計キャンバスの .tbar の絵。24×24・線1.8）。
 * froala：今の ARROW の Froala 4.2 の塗りの絵（FroalaEditor.SVG の同じ名前）と、ARROW の印（public/img/main/mark_arrow.svg）・改ページ（public/img/icon/editor/page-break.svg）。
 * ライブラリのアイコン（icons.ts）に無い名前なので、ここに置く（icons.ts は担当 A が持つ）。
 */
export interface EditorGlyph {
  viewBox: string;
  /** 塗りで描く（false は線）。 */
  fill: boolean;
  body: string;
}
const L = (body: string): EditorGlyph => ({ viewBox: "0 0 24 24", fill: false, body });
const F = (body: string, viewBox = "0 0 24 24"): EditorGlyph => ({ viewBox, fill: true, body });

export const lineGlyphs: Record<string, EditorGlyph> = {
  bold: L("<path d=\"M6 4h7a4 4 0 0 1 0 8H6zM6 12h8a4 4 0 0 1 0 8H6z\"></path>"),
  italic: L("<path d=\"M19 4h-9M14 20H5M15 4 9 20\"></path>"),
  underline: L("<path d=\"M6 4v6a6 6 0 0 0 12 0V4M4 20h16\"></path>"),
  color: L("<path d=\"m5 18 7-14 7 14M8 12h8\"></path>"),
  fontSize: L("<path d=\"M4 7V5h11v2M9.5 5v14M7 19h5M15 12v-1h6v1M18 11v8M16.5 19h3\"></path>"),
  alignLeft: L("<path d=\"M3 6h18M3 12h12M3 18h16\"></path>"),
  alignCenter: L("<path d=\"M3 6h18M6 12h12M4 18h16\"></path>"),
  alignRight: L("<path d=\"M3 6h18M9 12h12M5 18h16\"></path>"),
  alignJustify: L("<path d=\"M3 6h18M3 12h18M3 18h18\"></path>"),
  paragraph: L("<path d=\"M13 4v16M17 4v16M19 4H9.5a4.5 4.5 0 0 0 0 9H13\"></path>"),
  list: L("<path d=\"M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01\"></path>"),
  table: L("<rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"2\"></rect><path d=\"M3 10h18M3 15h18M9 4v16M15 4v16\"></path>"),
  pageBreak: L("<path d=\"M6 3v5h12V3M6 21v-5h12v5M3 12h2M8 12h2M13 12h2M18 12h3\"></path>"),
  undo: L("<path d=\"M3 7v6h6\"></path><path d=\"M21 17a9 9 0 0 0-15-6.7L3 13\"></path>"),
  redo: L("<path d=\"M21 7v6h-6\"></path><path d=\"M3 17a9 9 0 0 1 15-6.7L21 13\"></path>"),
  help: L("<circle cx=\"12\" cy=\"12\" r=\"9\"></circle><path d=\"M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4M12 17h.01\"></path>"),
  variables: L("<path d=\"M8 4c-2 0-3 1-3 3v2c0 1.5-1 2.5-2 3 1 .5 2 1.5 2 3v2c0 2 1 3 3 3M16 4c2 0 3 1 3 3v2c0 1.5 1 2.5 2 3-1 .5-2 1.5-2 3v2c0 2-1 3-3 3\"></path>"),
  braces: L("<path d=\"M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5a2 2 0 0 0 2 2h1M16 3h1a2 2 0 0 1 2 2v5a2 2 0 0 0 2 2 2 2 0 0 0-2 2v5a2 2 0 0 1-2 2h-1\"></path>"),
  strike: L("<path d=\"M16 4H9a3 3 0 0 0-2.83 4M14 12a4 4 0 0 1 0 8H6M4 12h16\"></path>"),
  subscript: L("<path d=\"m4 5 8 8M12 5l-8 8M20 19h-4c0-1.5.44-2 1.5-2.5S20 15.33 20 14c0-.47-.17-.93-.48-1.29a2.11 2.11 0 0 0-2.62-.44c-.42.24-.74.62-.9 1.07\"></path>"),
  superscript: L("<path d=\"m4 19 8-8M12 19l-8-8M20 12h-4c0-1.5.44-2 1.5-2.5S20 8.33 20 7c0-.47-.17-.93-.48-1.29a2.11 2.11 0 0 0-2.62-.44c-.42.24-.74.62-.9 1.07\"></path>"),
  clearFormat: L("<path d=\"M4 7V4h16v3M5 20h6M13 4 8 20M15 15l5 5M20 15l-5 5\"></path>"),
  highlight: L("<path d=\"m9 11-6 6v3h9l3-3M22 12l-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4\"></path>"),
  listOrdered: L("<path d=\"M10 6h11M10 12h11M10 18h11M4 6h1v4M4 10h2M6 18H4c0-1 2-2 2-3s-1-1.5-2-1\"></path>"),
  lineHeight: L("<path d=\"m3 7 3-3 3 3M3 17l3 3 3-3M6 4v16M13 6h8M13 12h8M13 18h8\"></path>"),
  outdent: L("<path d=\"M21 6H11M21 12H11M21 18H11M7 8l-4 4 4 4\"></path>"),
  indent: L("<path d=\"M21 6H11M21 12H11M21 18H11M3 8l4 4-4 4\"></path>"),
  quote: L("<path d=\"M17 6H3M21 12H8M21 18H8M3 12v6\"></path>"),
  symbols: L("<path d=\"M3 20h4.5a.5.5 0 0 0 .5-.5v-.28a.52.52 0 0 0-.25-.44 8 8 0 1 1 8.5 0 .52.52 0 0 0-.25.44v.28a.5.5 0 0 0 .5.5H21\"></path>"),
  rule: L("<path d=\"M3 12h18M8 8l4-4 4 4M16 16l-4 4-4-4\"></path>"),
  smile: L("<circle cx=\"12\" cy=\"12\" r=\"9\"></circle><path d=\"M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01\"></path>"),
  code: L("<path d=\"m16 18 6-6-6-6M8 6l-6 6 6 6\"></path>"),
  more: L("<path d=\"M12 5h.01M12 12h.01M12 19h.01\"></path>"),
  caret: L("<path d=\"m6 9 6 6 6-6\"></path>"),
  chevron: L("<path d=\"m9 18 6-6-6-6\"></path>"),
};

export const froalaGlyphs: Record<string, EditorGlyph> = {
  bold: F("<path d=\"M15.25,11.8h0A3.68,3.68,0,0,0,17,9a3.93,3.93,0,0,0-3.86-4H6.65V19h7a3.74,3.74,0,0,0,3.7-3.78V15.1A3.64,3.64,0,0,0,15.25,11.8ZM8.65,7h4.2a2.09,2.09,0,0,1,2,1.3,2.09,2.09,0,0,1-1.37,2.61,2.23,2.23,0,0,1-.63.09H8.65Zm4.6,10H8.65V13h4.6a2.09,2.09,0,0,1,2,1.3,2.09,2.09,0,0,1-1.37,2.61A2.23,2.23,0,0,1,13.25,17Z\"></path>"),
  italic: F("<path d=\"M11.76,9h2l-2.2,10h-2Zm1.68-4a1,1,0,1,0,1,1,1,1,0,0,0-1-1Z\"></path>"),
  underline: F("<path d=\"M19,20v2H5V20Zm-3-6.785a4,4,0,0,1-5.74,3.4A3.75,3.75,0,0,1,8,13.085V5.005H6v8.21a6,6,0,0,0,8,5.44,5.851,5.851,0,0,0,4-5.65v-8H16ZM16,5v0h2V5ZM8,5H6v0H8Z\"></path>"),
  color: F("<path d=\"M15.2,13.494s-3.6,3.9-3.6,6.3a3.65,3.65,0,0,0,7.3.1v-.1C18.9,17.394,15.2,13.494,15.2,13.494Zm-1.47-1.357.669-.724L12.1,5h-2l-5,14h2l1.43-4h2.943A24.426,24.426,0,0,1,13.726,12.137ZM11.1,7.8l1.86,5.2H9.244Z\"></path>"),
  fontSize: F("<path d=\"M20.75,19h1.5l-3-10h-1.5l-3,10h1.5L17,16.5h3Zm-3.3-4,1.05-3.5L19.55,15Zm-5.7,4h2l-5-14h-2l-5,14h2l1.43-4h5.14ZM5.89,13,7.75,7.8,9.61,13Z\"></path>"),
  alignLeft: F("<path d=\"M3,18h6v-2H3V18z M3,11v2h12v-2H3z M3,6v2h18V6H3z\"></path>"),
  alignCenter: F("<path d=\"M9,18h6v-2H9V18z M6,11v2h12v-2H6z M3,6v2h18V6H3z\"></path>"),
  alignRight: F("<path d=\"M15,18h6v-2h-6V18z M9,11v2h12v-2H9z M3,6v2h18V6H3z\"></path>"),
  alignJustify: F("<path d=\"M3,18h18v-2H3V18z M3,11v2h18v-2H3z M3,6v2h18V6H3z\"></path>"),
  paragraph: F("<path d=\"M10.15,5A4.11,4.11,0,0,0,6.08,8.18,4,4,0,0,0,10,13v6h2V7h2V19h2V7h2V5ZM8,9a2,2,0,0,1,2-2v4A2,2,0,0,1,8,9Z\"></path>"),
  list: F("<path d=\"M4,10.5c-0.8,0-1.5,0.7-1.5,1.5s0.7,1.5,1.5,1.5s1.5-0.7,1.5-1.5S4.8,10.5,4,10.5z M4,5.5C3.2,5.5,2.5,6.2,2.5,7  S3.2,8.5,4,8.5S5.5,7.8,5.5,7S4.8,5.5,4,5.5z M4,15.5c-0.8,0-1.5,0.7-1.5,1.5s0.7,1.5,1.5,1.5s1.5-0.7,1.5-1.5S4.8,15.5,4,15.5z   M7.5,6v2h14V6H7.5z M7.5,18h14v-2h-14V18z M7.5,13h14v-2h-14V13z\"></path>"),
  table: F("<path d=\"M20,5H4C2.9,5,2,5.9,2,7v2v1.5v3V15v2c0,1.1,0.9,2,2,2h16c1.1,0,2-0.9,2-2v-2v-1.5v-3V9V7C22,5.9,21.1,5,20,5z M9.5,13.5v-3  h5v3H9.5z M14.5,15v2.5h-5V15H14.5z M9.5,9V6.5h5V9H9.5z M3.5,7c0-0.3,0.2-0.5,0.5-0.5h4V9H3.5V7z M3.5,10.5H8v3H3.5V10.5z M3.5,17  v-2H8v2.5H4C3.7,17.5,3.5,17.3,3.5,17z M20.5,17c0,0.3-0.2,0.5-0.5,0.5h-4V15h4.5V17z M20.5,13.5H16v-3h4.5V13.5z M16,9V6.5h4  c0.3,0,0.5,0.2,0.5,0.5v2H16z\"></path>"),
  undo: F("<path d=\"M10.4,9.4c-1.7,0.3-3.2,0.9-4.6,2L3,8.5v7h7l-2.7-2.7c3.7-2.6,8.8-1.8,11.5,1.9c0.2,0.3,0.4,0.5,0.5,0.8l1.8-0.9  C18.9,10.8,14.7,8.7,10.4,9.4z\"></path>"),
  redo: F("<path d=\"M13.6,9.4c1.7,0.3,3.2,0.9,4.6,2L21,8.5v7h-7l2.7-2.7C13,10.1,7.9,11,5.3,14.7c-0.2,0.3-0.4,0.5-0.5,0.8L3,14.6  C5.1,10.8,9.3,8.7,13.6,9.4z\"></path>"),
  help: F("<path d=\"M11,17h2v2h-2V17z M12,5C9.8,5,8,6.8,8,9h2c0-1.1,0.9-2,2-2s2,0.9,2,2c0,2-3,1.7-3,5v1h2v-1c0-2.2,3-2.5,3-5  C16,6.8,14.2,5,12,5z\"></path>"),
  pageBreak: F("<path d=\"M 4,5.5 4,1 l 9,0 0,4.5 -0.750612,0 0,-3.74939 -7.498776,0 0,3.75061 L 4,5.50122 Z M 13,7.75061 13,13 4,13 4,7.75061 l 0.750612,0 0,4.5 7.5,0 0,-4.5 0.749388,0 z m -6,-1.5 1.5,0 L 8.5,7 7,7 7,6.25061 Z m -2.249388,0 1.5,0 0,0.74939 -1.5,0 0,-0.74939 z m 4.5,0 1.5,0 0,0.74939 -1.5,0 0,-0.74939 z m 2.249388,0 1.5,0 L 13,7 11.5,7 11.5,6.25061 Z M 1,4.37469 3.250612,6.62531 1,8.87469 l 0,-4.5 z\"></path>", "0 0 14 14"),
  variables: F("<path fill=\"#DC2525\" d=\"M84.1,123.4c1.2,7.9-1.3,16.2-7.3,22.3c-10.2,10.2-26.7,10.2-36.9,0c-10.2-10.2-10.2-26.7,0-36.9c6.1-6.1,14.4-8.5,22.3-7.3l25-25C64.8,63.9,36,67,17.1,86c-22.7,22.8-22.7,59.8,0,82.5c22.7,22.7,59.7,22.7,82.5,0c18.9-18.9,22.1-47.8,9.5-70L84.1,123.4z\"></path><path fill=\"#3E3A39\" d=\"M185.5,31.4l-31.4,0l0-31.4l-38.4,38.4l0,20l-63.2,63.2c-3.2,3.2-3.2,8.3,0,11.4c3.1,3.2,8.3,3.2,11.4,0l63.2-63.2l20,0L185.5,31.4z\"></path>", "0 0 185.5 185.5"),
  caret: lineGlyphs.caret!,
  chevron: lineGlyphs.chevron!,
  braces: lineGlyphs.braces!,
};

/**
 * 道具の線の絵を、そのまま差し込める SVG の文字にする（ArRichTextEditor を使わない文章の入力の道具の段を、同じ絵にそろえるため。自作書類の Froala など）。
 * 塗りの決まりがほかの CSS（例：Froala の「svg path に塗り」）に負けないよう、線と塗りなしは各要素の style に書く。無い名前は undefined。
 */
export function richTextToolSvg(name: string, className = ""): string | undefined {
  const glyph = lineGlyphs[name];
  if (!glyph) return undefined;
  const paint = 'style="fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round"';
  const body = glyph.body.replace(/<(path|rect|circle)\b/g, `<$1 ${paint}`);
  const cls = className ? ` class="${className}"` : "";
  return `<svg${cls} viewBox="${glyph.viewBox}" focusable="false" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
}
