import { mount } from "@vue/test-utils";
import { h, nextTick } from "vue";
import ArTable from "../src/components/ArTable.vue";
import ArCard from "../src/components/ArCard.vue";
import ArTag from "../src/components/ArTag.vue";
import ArBadge from "../src/components/ArBadge.vue";
import ArRibbon from "../src/components/ArRibbon.vue";
import ArAvatar from "../src/components/ArAvatar.vue";
import ArAvatarGroup from "../src/components/ArAvatarGroup.vue";
import ArDescriptions from "../src/components/ArDescriptions.vue";
import ArStatistic from "../src/components/ArStatistic.vue";
import ArCountdown from "../src/components/ArCountdown.vue";
import ArList from "../src/components/ArList.vue";
import ArEmpty from "../src/components/ArEmpty.vue";
import ArCollapse from "../src/components/ArCollapse.vue";
import { arAvatarToneOf } from "../src/components/avatar";

// generic な ArTable は props を any で渡す
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const T = ArTable as any;
type Row = { id: number; name: string; start: string[]; cost: number; note: string };
const rows: Row[] = [
  { id: 1, name: "末永 修也", start: ["09:00"], cost: 9600, note: "" },
  { id: 2, name: "新里 匠", start: ["09:00", "17:00"], cost: 6000, note: "早め" },
];
const columns = [
  { key: "name", title: "名前", avatar: true, sub: (r: Row) => ({ text: r.id === 1 ? "通常勤務1" : "パターンなし", color: "#4C5FC4" }) },
  { key: "start", title: "開始", emphasis: "strong" },
  { key: "cost", title: "人件費", numeric: true },
  { key: "note", title: "備考" },
];

describe("ArTable（C1）", () => {
  it("名前の列は頭文字の丸と小さな説明、配列は1行ずつ、空欄は「—」、数字の列は右寄せ", () => {
    const w = mount(T, { props: { columns, rows, rowKey: "id", caption: "勤務メンバー", variant: "board" } });
    expect(w.attributes("data-variant")).toBe("board");
    const first = w.findAll('tbody [data-part="row"]')[0]!;
    expect(first.get('[data-ar="avatar"]').text()).toBe("末");
    expect(first.get('[data-part="sub"]').text()).toBe("通常勤務1");
    expect(first.find('[data-part="sub-mark"]').exists()).toBe(true);
    const second = w.findAll('tbody [data-part="row"]')[1]!;
    expect(second.findAll('[data-part="lines"] > span').map((s) => s.text())).toEqual(["09:00", "17:00"]);
    const cells = first.findAll('[data-part="cell"]');
    expect(cells[2]!.attributes("data-align")).toBe("end");
    expect(cells[2]!.attributes("data-numeric")).toBeDefined();
    expect(cells[3]!.text()).toBe("—");
    expect(cells[3]!.attributes("data-blank")).toBeDefined();
  });

  it("行の右端の操作・見出しの下の行・表の下の slot", () => {
    const w = mount(T, {
      props: { columns, rows, rowKey: "id", caption: "表" },
      slots: {
        actions: ({ row }: { row: Row }) => h("button", { "aria-label": `${row.name}を変更` }, "変"),
        "before-rows": () => h("button", "シフト追加"),
        below: () => h("nav", "ページ送り"),
      },
    });
    expect(w.findAll('[data-part="actions"] button')).toHaveLength(2);
    expect(w.get('[data-col="actions"] [data-ar-visually-hidden]').text()).toBe("操作");
    expect(w.get('[data-part="before-rows"]').text()).toBe("シフト追加");
    expect(w.get('[data-part="below"]').text()).toBe("ページ送り");
  });

  it("合計の行：見出しつきの値と span でつなぐ", () => {
    const w = mount(T, {
      props: { columns, rows, rowKey: "id", caption: "表", footer: { name: { label: "出勤", value: "2名" }, start: { label: "シフト合計", value: "13時間", span: 2 } } },
    });
    const tds = w.findAll('tfoot [data-part="cell"]');
    expect(tds).toHaveLength(3);
    expect(tds[0]!.get('[data-part="foot-label"]').text()).toBe("出勤");
    expect(tds[1]!.attributes("colspan")).toBe("2");
    expect(tds[1]!.get('[data-part="foot-value"]').text()).toBe("13時間");
  });

  it("薄い行・開いた行の状態、空のときは ArEmpty", async () => {
    const w = mount(T, { props: { columns, rows, rowKey: "id", caption: "表", expandable: true, expanded: [2], rowOff: (r: Row) => r.id === 1 } });
    const trs = w.findAll('tbody [data-part="row"]');
    expect(trs[0]!.attributes("data-state")).toBe("off");
    expect(trs[1]!.attributes("data-state")).toBe("expanded");
    await w.setProps({ rows: [], emptyText: "まだありません", emptyIcon: "inbox" });
    expect(w.get('[data-part="empty"] [data-ar="empty"]').text()).toBe("まだありません");
  });
});

describe("ArCard・ArTag（C1）", () => {
  it("カードは形・大きさ・cover・footer の部位を持つ", () => {
    const w = mount(ArCard, {
      props: { title: "今月の人件費", variant: "elevated", size: "sm" },
      slots: { default: "本文", cover: "絵", footer: () => [h("button", "a"), h("button", "b")] },
    });
    expect(w.attributes("data-variant")).toBe("elevated");
    expect(w.attributes("data-size")).toBe("sm");
    expect(w.get('[data-part="cover"]').text()).toBe("絵");
    expect(w.findAll('[data-part="footer"] button')).toHaveLength(2);
  });

  it("選べる札は押すと update:checked、aria-pressed を持つ", async () => {
    const w = mount(ArTag, { props: { checkable: true, checked: false }, slots: { default: "渋谷店" } });
    expect(w.element.tagName).toBe("BUTTON");
    expect(w.attributes("aria-pressed")).toBe("false");
    await w.trigger("click");
    expect(w.emitted("update:checked")?.[0]).toEqual([true]);
    await w.setProps({ checked: true });
    expect(w.attributes("data-state")).toBe("checked");
  });

  it("外せる札は × で close。丸い札・件数の札は属性で出す", async () => {
    const w = mount(ArTag, { props: { closable: true, closeLabel: "早番を外す", shape: "pill", count: true }, slots: { default: "早番" } });
    expect(w.attributes("data-shape")).toBe("pill");
    expect(w.attributes("data-count")).toBeDefined();
    await w.get('[data-part="close"]').trigger("click");
    expect(w.emitted("close")).toHaveLength(1);
    expect(w.get('[data-part="close"]').attributes("aria-label")).toBe("早番を外す");
  });
});

describe("ArBadge・ArRibbon", () => {
  it("件数は max を超えると 99+、0 は出さない（showZero で出す）、読み上げの名前を持つ", async () => {
    const w = mount(ArBadge, { props: { count: 120 }, slots: { default: "<button>通知</button>" } });
    expect(w.get('[data-part="count"]').text()).toBe("99+");
    expect(w.get("[data-ar-visually-hidden]").text()).toBe("120件");
    await w.setProps({ count: 0 });
    expect(w.find('[data-part="count"]').exists()).toBe(false);
    await w.setProps({ showZero: true });
    expect(w.get('[data-part="count"]').text()).toBe("0");
    expect(w.attributes("data-standalone")).toBeUndefined();
  });
  it("状態の点は点＋言葉", () => {
    const w = mount(ArBadge, { props: { status: "ok", text: "出勤中" } });
    expect(w.attributes("data-mode")).toBe("status");
    expect(w.get('[data-part="text"]').text()).toBe("出勤中");
  });
  it("リボンは中身の右上に言葉を出す", () => {
    const w = mount(ArRibbon, { props: { text: "おすすめ" }, slots: { default: "カード" } });
    expect(w.get('[data-part="ribbon"]').text()).toBe("おすすめ");
    expect(w.attributes("data-placement")).toBe("end");
  });
});

describe("ArAvatar・ArAvatarGroup", () => {
  it("名前の頭文字を出し、名前を読み上げる。seed で人ごとの色", () => {
    const w = mount(ArAvatar, { props: { name: "佐藤 美咲", seed: 1 } });
    expect(w.text()).toBe("佐");
    expect(w.attributes("aria-label")).toBe("佐藤 美咲");
    expect(w.attributes("data-tone")).toBe("orange");
    expect(arAvatarToneOf(5)).toBe("blue");
    expect(arAvatarToneOf("佐藤")).toBe(arAvatarToneOf("佐藤"));
  });
  it("重ねると max を超えた分を +N にまとめ、大きさを伝える", () => {
    const w = mount(ArAvatarGroup, {
      props: { max: 2, size: "sm" },
      slots: { default: () => ["佐", "田", "山", "鈴"].map((n) => h(ArAvatar, { name: n })) },
    });
    const avs = w.findAll('[data-ar="avatar"]');
    expect(avs).toHaveLength(3);
    expect(avs[2]!.text()).toBe("+2");
    expect(avs[0]!.attributes("data-size")).toBe("sm");
  });
});

describe("ArDescriptions・ArStatistic・ArCountdown", () => {
  it("labelFit はラベルの列を合わせる印を付け、付けない時は印を出さない", () => {
    const items = [{ key: "a", label: "前月の給与（社会保険料等控除後）", value: "250,000円" }];
    const fit = mount(ArDescriptions, { props: { column: 1, labelFit: true, items } });
    expect(fit.attributes("data-label-fit")).toBe("true");
    fit.unmount();
    const plain = mount(ArDescriptions, { props: { column: 1, items } });
    expect(plain.attributes("data-label-fit")).toBeUndefined();
    plain.unmount();
  });
  it.each(["plain", "bordered"] as const)("%s の縦並びは説明と値・slot・列結合を保ち、表示切替で本文を作り直さない", async (variant) => {
    const note = "長い申請事由をラベルの下で最後まで表示します。\n追記も保持します。";
    const w = mount(ArDescriptions, {
      props: { variant, layout: "stacked", column: 2, items: [{ key: "date", label: "希望日", value: "2026-11-04" }, { key: "note", label: "申請事由(任意)", value: note, span: 2 }] },
      slots: { "item-date": "11月4日（水）" },
    });
    expect(w.findAll("dt").map((node) => node.text())).toEqual(["希望日", "申請事由(任意)"]);
    expect(w.findAll("dd").map((node) => node.text())).toEqual(["11月4日（水）", note]);
    const value = w.findAll("dd")[1]!.element;
    expect(w.findAll('[data-part="item"]')[1]!.attributes("style")).toContain("--ar-desc-item-span: 2");
    expect(w.findAll("dd")[1]!.attributes("style")).toBeUndefined();
    await w.setProps({ layout: "inline" });
    expect(w.findAll("dd")[1]!.element).toBe(value);
    expect(w.findAll("dd")[1]!.text()).toBe(note);
    expect(w.findAll("dd")[1]!.attributes("style")).toBeUndefined();
    expect(w.findAll('[data-part="item"]')[1]!.attributes("style")).toContain("--ar-desc-item-span: 2");
    w.unmount();
  });
  it("説明リストは dt/dd で、slot で値を差し替えられ、span で横につなぐ", () => {
    const w = mount(ArDescriptions, {
      props: { items: [{ key: "name", label: "氏名", value: "佐藤" }, { key: "type", label: "雇用形態" }, { key: "note", label: "備考", value: "x", span: 3 }] },
      slots: { "item-type": "パート" },
    });
    expect(w.findAll("dt").map((d) => d.text())).toEqual(["氏名", "雇用形態", "備考"]);
    expect(w.findAll("dd")[1]!.text()).toBe("パート");
    expect(w.findAll('[data-part="item"]')[2]!.attributes("style")).toContain("--ar-desc-item-span: 3");
  });
  it("統計は3桁ごとに区切り、単位と増減を出す", () => {
    const w = mount(ArStatistic, { props: { title: "今月の人件費", value: 1284500, prefix: "¥", trend: "down", trendValue: "3.2%" } });
    expect(w.get('[data-part="value"]').text()).toBe("1,284,500");
    expect(w.get('[data-part="trend"]').attributes("data-trend")).toBe("down");
    expect(w.get('[data-part="trend"]').text()).toContain("減少");
  });
  it("増減の善悪を決めずに下へ配置でき、変化なしには方向アイコンを出さない", async () => {
    const w = mount(ArStatistic, { props: { value: "1日", trend: "up", trendValue: "+1日", trendTone: "neutral", trendPlacement: "below", trendLabel: "前月比" } });
    const trend = w.get('[data-part="trend"]');
    expect(trend.attributes("data-tone")).toBe("neutral");
    expect(trend.attributes("data-placement")).toBe("below");
    expect(trend.text()).toContain("前月比");
    await w.setProps({ trend: "flat", trendValue: "0日" });
    expect(trend.find('[data-ar="icon"]').exists()).toBe(false);
    expect(trend.text()).toContain("0日");
  });
  it("しめきりまでの残りは残りが少ないと warn、0 で finish", async () => {
    vi.useFakeTimers();
    const now = Date.now();
    const w = mount(ArCountdown, { props: { title: "提出まで", target: now + 2000, warnWithin: 60000 } });
    expect(w.get('[data-part="value"]').text()).toBe("00:00:02");
    expect(w.attributes("data-tone")).toBe("warn");
    vi.advanceTimersByTime(3000);
    await nextTick();
    expect(w.emitted("finish")).toHaveLength(1);
    vi.useRealTimers();
  });
});

describe("ArList・ArEmpty・ArCollapse", () => {
  it("リストは続く group をまとめて見出しを出し、右の操作の slot を持つ", () => {
    const w = mount(ArList, {
      props: {
        label: "勤務可能な人",
        items: [
          { key: 1, title: "佐藤 美咲", avatar: true, group: "提出" },
          { key: 2, title: "田中 健", group: "提出", off: true },
          { key: 3, title: "鈴木 大地", group: "未提出" },
        ],
      },
      slots: { actions: ({ item }: { item: { title: string } }) => h("button", `${item.title}を入れる`) },
    });
    expect(w.findAll('[data-part="group-title"]').map((g) => g.text())).toEqual(["提出", "未提出"]);
    expect(w.findAll('[data-part="item"]')).toHaveLength(3);
    expect(w.findAll('[data-part="item"]')[1]!.attributes("data-state")).toBe("off");
    expect(w.get('[data-part="avatar"]').text()).toBe("佐");
    expect(w.findAll('[data-part="actions"] button')).toHaveLength(3);
  });
  it("空のリストは ArEmpty の文", () => {
    const w = mount(ArList, { props: { label: "x", items: [], emptyText: "いません" } });
    expect(w.get('[data-ar="empty"]').text()).toBe("いません");
    const e = mount(ArEmpty, { props: { icon: "inbox", size: "md" }, slots: { default: "なし", action: "<button>次</button>" } });
    expect(e.attributes("data-size")).toBe("md");
    expect(e.find('[data-part="icon"]').exists()).toBe(true);
    expect(e.get('[data-part="action"]').text()).toBe("次");
  });
  it("折りたたみは押すと開閉、accordion は1つだけ、↓ で次の見出しへ", async () => {
    const items = [{ key: "a", title: "勤怠ライブ" }, { key: "b", title: "位置情報" }, { key: "c", title: "使えない", disabled: true }];
    const w = mount(ArCollapse, { props: { items, modelValue: ["a"], accordion: true }, slots: { "panel-a": "中身A", "panel-b": "中身B" }, attachTo: document.body });
    const triggers = w.findAll('[data-part="trigger"]');
    expect(triggers[0]!.attributes("aria-expanded")).toBe("true");
    expect(w.get('[data-part="panel"]').attributes("data-state")).toBe("open");
    await triggers[1]!.trigger("click");
    expect(w.emitted("update:modelValue")?.[0]).toEqual([["b"]]);
    await triggers[0]!.trigger("click");
    expect(w.emitted("update:modelValue")?.[1]).toEqual([[]]);
    (triggers[0]!.element as HTMLElement).focus();
    await triggers[0]!.trigger("keydown", { key: "ArrowDown" });
    expect(document.activeElement).toBe(triggers[1]!.element);
    await triggers[1]!.trigger("keydown", { key: "ArrowDown" });
    expect(document.activeElement).toBe(triggers[0]!.element);
    expect(triggers[0]!.attributes("aria-controls")).toBe(w.findAll('[data-part="body"]')[0]!.attributes("id"));
    w.unmount();
  });
});

describe("ArTable 列の種類と幅", () => {
  const rows = [{ id: 1, code: "001", name: "山田", on: "2026/11/19", note: "備考" }];
  it("全部の列に種類がある表は data-sized を付け、col に種類の幅を書き、表の幅を列の合計で固定する", () => {
    const w = mount(T, {
      props: {
        rows,
        rowKey: "id",
        columns: [
          { key: "code", title: "コード", kind: "code" },
          { key: "on", title: "日付", kind: "date" },
          { key: "note", title: "備考", kind: "text" },
        ],
      },
    });
    expect(w.find('[data-ar="table"]').attributes("data-sized")).toBe("true");
    const cols = w.findAll("colgroup col");
    expect(cols.map((c) => c.attributes("style"))).toEqual(["width: 104px;", "width: 112px;", "width: 240px;"]);
    expect(w.find("table").attributes("style")).toContain("width: 456px");
    expect(w.findAll("thead th")[0]!.attributes("data-kind")).toBe("code");
  });
  it("操作の列（kind: actions）は行が無くても決まった幅（ボタン2つ分 104px）で広げない", () => {
    const w = mount(T, {
      props: {
        rows,
        rowKey: "id",
        columns: [
          { key: "name", title: "氏名", kind: "name" },
          { key: "actions", title: "操作", kind: "actions", align: "end" },
        ],
      },
    });
    const cols = w.findAll("colgroup col");
    expect(cols[1]!.attributes("style")).toContain("width: 104px");
    expect(cols[1]!.attributes("data-stretch")).toBeUndefined();
    expect(w.find('tbody td[data-kind="actions"]').exists()).toBe(true);
  });
  it("種類も幅もない列がある表は、今までどおり自動で分け合う", () => {
    const w = mount(T, {
      props: {
        rows,
        rowKey: "id",
        columns: [
          { key: "code", title: "コード", kind: "code" },
          { key: "name", title: "氏名" },
        ],
      },
    });
    expect(w.find('[data-ar="table"]').attributes("data-sized")).toBeUndefined();
    expect(w.findAll("colgroup col")[0]!.attributes("style")).toBeUndefined();
  });
  it("width を渡した列は、その幅を種類の幅として使う", () => {
    const w = mount(T, {
      props: {
        rows: [{ id: 1, a: "x", b: "y" }],
        rowKey: "id",
        columns: [
          { key: "a", title: "A", kind: "amount" },
          { key: "b", title: "B", kind: "amount", width: 90 },
        ],
      },
    });
    expect(w.findAll("colgroup col")[1]!.attributes("style")).toContain("width: 90px");
  });
});

describe("ArTable 見出しの表記", () => {
  it("操作の列（kind: actions）の見出しの文字は読み上げだけにする", () => {
    const w = mount(T, {
      props: {
        rows: [{ id: 1, name: "a" }],
        rowKey: "id",
        columns: [
          { key: "name", title: "名前", kind: "text" },
          { key: "actions", title: "操作", kind: "actions" },
        ],
      },
    });
    const th = w.findAll("thead th")[1]!;
    expect(th.find("[data-ar-visually-hidden]").text()).toBe("操作");
  });
  it("開け閉めの見出しに「内訳」を見せず、セルを押しても開く", async () => {
    const w = mount(T, {
      props: {
        rows: [{ id: 1, a: 1, b: 2, s: 3 }],
        rowKey: "id",
        columnGroups: [{ key: "g", title: "支給", collapsible: true }],
        columns: [
          { key: "a", title: "A", group: "g", show: "open" },
          { key: "b", title: "B", group: "g", show: "open" },
          { key: "s", title: "支給合計", group: "g", show: "closed", total: true },
        ],
        openGroups: [],
      },
    });
    const th = w.find("thead th[data-collapsed]");
    expect(th.find('[data-part="toggle-hint"]').exists()).toBe(false);
    expect(th.find("[data-ar-visually-hidden]").text()).toBe("内訳");
    await th.trigger("click");
    expect(w.emitted("update:openGroups")?.at(-1)).toEqual([["g"]]);
  });
});

describe("ArTable 列の幅は中身で変えない", () => {
  it("行が0件でも1件でも、操作の欄（actions）と各列の幅は同じ", async () => {
    const columns = [
      { key: "name", title: "名前", kind: "name" },
      { key: "on", title: "日付", kind: "date" },
    ];
    const slots = { actions: () => h("button", "x") };
    const empty = mount(T, { props: { rows: [], rowKey: "id", columns }, slots });
    const one = mount(T, { props: { rows: [{ id: 1, name: "山田", on: "2026/11/27" }], rowKey: "id", columns }, slots });
    const widths = (w: ReturnType<typeof mount>) => w.findAll("colgroup col").map((c) => c.attributes("style"));
    expect(widths(empty)).toEqual(widths(one));
    expect(empty.find('col[data-col="actions"]').attributes("style")).toContain("width: 104px");
    expect(empty.find("table").attributes("style")).toBe(one.find("table").attributes("style"));
  });
});

describe("ArTable 操作の列はボタンの並び＋左右12px、見出しは入りきる幅", () => {
  it("操作の欄の幅はボタンの並びの幅に左右12pxを足した幅（測るまでは既定の幅）", async () => {
    const rect = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
      if (this.dataset.ar === "button") {
        const left = this.dataset.i === "1" ? 100 : 136;
        return { left, right: left + 30, width: 30, top: 0, bottom: 30, height: 30, x: left, y: 0, toJSON: () => ({}) } as DOMRect;
      }
      return rect.call(this);
    };
    try {
      const w = mount(T, {
        props: { rows: [{ id: 1, name: "山田" }], rowKey: "id", columns: [{ key: "name", title: "名前", kind: "name" }] },
        slots: {
          actions: () => [h("button", { "data-ar": "button", "data-i": "1" }, "編"), h("button", { "data-ar": "button", "data-i": "2" }, "削")],
        },
      });
      await nextTick();
      await nextTick();
      // ボタン2つ（100〜166）＝66px ＋ 左右12px ＝ 90px。
      expect(w.find('col[data-col="actions"]').attributes("style")).toContain("width: 90px");
      expect(w.find("table").attributes("style")).toContain("width: 210px"); // jsdom は入れ物の幅が0なので、名前は詰めた幅（120px）。
    } finally {
      HTMLElement.prototype.getBoundingClientRect = rect;
    }
  });
});

describe("ArTable 表示内容の並べ替え", () => {
  it("固定の列（先頭・止めた列）は動かさず、ほかの列だけ並べ替え、まとまりは一緒に動く", async () => {
    const columns = [
      { key: "code", title: "コード" },
      { key: "name", title: "氏名", sticky: true },
      { key: "a", title: "A" },
      { key: "g1", title: "G1", group: "g" },
      { key: "g2", title: "G2", group: "g" },
      { key: "b", title: "B" },
    ];
    const w = mount(T, {
      props: { rows: [{ id: 1 }], rowKey: "id", columns, columnGroups: [{ key: "g", title: "まとまり" }], viewOptions: true, caption: "並べ替えの確認" },
    });
    const vo = w.findComponent({ name: "ArViewOptions" });
    expect(vo.props("sortable")).toBe(true);
    const options = (vo.props("groups") as { options: { key: string; fixed?: boolean }[] }[])[0]!.options;
    expect(options.filter((o) => o.fixed).map((o) => o.key)).toEqual(["column:code", "column:name"]);
    vo.vm.$emit("update:order", ["column:code", "column:name", "column:b", "group:g", "column:a"]);
    await nextTick();
    const heads = w.findAll("thead tr:last-child th, thead tr:first-child th[rowspan]").map((x) => x.text());
    expect(w.findAll("colgroup col").length).toBe(6);
    expect(w.find("thead").text().replace(/\s/g, "")).toMatch(/コード.*氏名.*B.*まとまり.*A/);
    expect(heads.join(",")).toContain("G1");
    // 同じ見出しの表を開き直しても順番を覚えている。
    const again = mount(T, {
      props: { rows: [{ id: 1 }], rowKey: "id", columns, columnGroups: [{ key: "g", title: "まとまり" }], viewOptions: true, caption: "並べ替えの確認" },
    });
    expect(again.find("thead").text().replace(/\s/g, "")).toMatch(/コード.*氏名.*B.*まとまり.*A/);
  });
});

describe("ArTable 表の上のボタン（toolbar）", () => {
  it("表と同じ幅の並びに入れ、右端を表の右端にそろえる", () => {
    const w = mount(T, {
      props: { rows: [{ id: 1, name: "a" }], rowKey: "id", columns: [{ key: "name", title: "名前", kind: "name" }] },
      slots: { toolbar: () => h("button", "非表示の項目を表示") },
    });
    const bar = w.find('[data-part="toolbar"]');
    expect(bar.text()).toBe("非表示の項目を表示");
    expect(bar.attributes("style")).toContain("width: min(100%, 200px)");
  });
});
