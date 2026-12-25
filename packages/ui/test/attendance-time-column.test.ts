import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import postcss from "postcss";
import { describe, expect, it } from "vitest";

// 勤怠表・備考タブの時刻の列は、列幅を入力欄の幅に合わせてある。左右に余白を付けると入力欄の右側が切れる。
const targets = [
  ["packages/ui/src/styles/product-layout.css", "data-v-ui040a3e8cc0ed"],
  ["packages/ui/src/styles/product-layout.css", "data-v-uica23177efdef"],
  ["packages/ui-design-classic/src/parts/product/text.css", "data-v-ui040a3e8cc0ed"],
  ["packages/ui-design-classic/src/parts/product/box.css", "data-v-uica23177efdef"],
] as const;

describe("勤怠詳細の時刻の列", () => {
  it.each(targets)("%s の %s は左右の余白を付けない", (file, scope) => {
    const paddings: string[] = [];
    postcss.parse(readFileSync(resolve(file), "utf8")).walkRules((rule) => {
      if (!rule.selectors.some((s) => s.includes(`.branchly_shift[${scope}]`))) return;
      rule.walkDecls("padding", (decl) => {
        paddings.push(decl.value);
      });
    });
    expect(paddings).toEqual(["3px 0"]);
  });
});
