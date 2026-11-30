/**
 * 表ごとに測った操作の列のボタンの並びの幅を覚えておく（同じ表を開き直しても、行が0件の日でも同じ幅にする）。
 * key は表の見出し（caption）と列の並び・文字の大きさ。
 */
export const actionsWidthMemo = new Map<string, Record<string, number>>();

/** 表ごとの表示内容（隠した列・並べ替えた順）。ページを開いている間だけ覚える。key は表の見出し。 */
export const viewOptionsMemo = new Map<string, { hidden: string[]; order: string[] }>();
