import { it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import ArTable from "../src/components/ArTable.vue";
import ArViewOptions from "../src/components/ArViewOptions.vue";

it("hides optional columns and avatars without hiding row identity/actions or changing selection", async () => {
  const rows = [{ id: 7, name: "確認用社員", branch: "本部" }];
  const table = mount(ArTable<(typeof rows)[number]>, {
    props: {
      rows,
      rowKey: "id",
      caption: "社員",
      viewOptions: true,
      selectable: true,
      selected: [7],
      columns: [
        { key: "name", title: "名前", avatar: true, editor: "text" },
        { key: "branch", title: "店舗" },
        { key: "actions", title: "操作" },
      ],
    },
    slots: { "cell-actions": "編集" },
  });
  expect(table.find('[data-ar="avatar"]').exists()).toBe(true);
  table.getComponent(ArViewOptions).vm.$emit("update:modelValue", []);
  await table.vm.$nextTick();
  expect(table.findAll('tbody td[data-part="cell"]').map((cell) => cell.text())).toEqual([
    "", "確認用社員", "編集",
  ]);
  expect(table.findAll('thead th').map((cell) => cell.text())).not.toContain("店舗");
  expect(table.find('[data-ar="avatar"]').exists()).toBe(false);
  expect(table.get('tbody input[type="checkbox"]').element).toHaveProperty("checked", true);
  expect(table.emitted("update:selected")).toBeUndefined();
  await table.setProps({ editing: [7] });
  expect(table.getComponent(ArViewOptions).props("disabled")).toBe(true);
  table.unmount();
});

it("keeps optional columns visible until view options are explicitly enabled", () => {
  const table = mount(ArTable<{ id: number }>, {
    props: { rows: [{ id: 1 }], columns: [{ key: "id", title: "番号" }], rowKey: "id", caption: "一覧" },
  });
  expect(table.findComponent(ArViewOptions).exists()).toBe(false);
  expect(table.get('tbody td[data-part="cell"]').text()).toBe("1");
  table.unmount();
});

it("keeps viewRequired columns visible even when hidden in view options", async () => {
  const rows = [{ id: 1, name: "社員", days: "21日", memo: "備考" }];
  const table = mount(ArTable<(typeof rows)[number]>, {
    props: {
      rows,
      rowKey: "id",
      caption: "所定労働の確認",
      viewOptions: true,
      columns: [
        { key: "name", title: "名前" },
        { key: "days", title: "日数" },
        { key: "memo", title: "備考" },
      ],
    },
  });
  table.getComponent(ArViewOptions).vm.$emit("update:modelValue", []);
  await table.vm.$nextTick();
  expect(table.findAll("thead th").map((cell) => cell.text())).toEqual(["名前"]);
  await table.setProps({
    columns: [
      { key: "name", title: "名前" },
      { key: "days", title: "日数", viewRequired: true },
      { key: "memo", title: "備考" },
    ],
  });
  expect(table.findAll("thead th").map((cell) => cell.text())).toEqual(["名前", "日数"]);
  table.unmount();
});

it("reserves the two-tier header height while collapsible groups are closed", async () => {
  const rows = [{ id: 1, a: 1, b: 2, total: 3 }];
  const table = mount(ArTable<(typeof rows)[number]>, {
    props: {
      rows,
      rowKey: "id",
      caption: "給与",
      columnGroups: [{ key: "pay", title: "支給", collapsible: true }],
      openGroups: [],
      columns: [
        { key: "total", title: "支給合計", group: "pay", show: "closed" },
        { key: "a", title: "基本給", group: "pay", show: "open" },
        { key: "b", title: "手当", group: "pay", show: "open" },
      ],
    },
  });
  expect(table.get("thead").attributes("data-tiers")).toBe("closed");
  await table.setProps({ openGroups: ["pay"] });
  expect(table.get("thead").attributes("data-tiers")).toBe("2");
  table.unmount();
});

it("最初は隠す列（viewHidden）は、種類がコード・氏名でも表示内容で外せる（電話番号・読みなど）", async () => {
  const rows = [{ id: 1, code: "0001", name: "確認 太郎", tel: "0312345678" }];
  const table = mount(ArTable<(typeof rows)[number]>, {
    props: {
      rows,
      rowKey: "id",
      caption: "社員",
      viewOptions: true,
      columns: [
        { key: "code", title: "コード", kind: "code" as const },
        { key: "name", title: "氏名", kind: "name" as const },
        { key: "tel", title: "電話番号", kind: "code" as const, viewHidden: true },
      ],
    },
  });
  const vo = table.getComponent(ArViewOptions);
  vo.vm.$emit("update:modelValue", ["column:tel"]);
  await table.vm.$nextTick();
  expect(table.findAll("thead th").map((cell) => cell.text())).toContain("電話番号");
  vo.vm.$emit("update:modelValue", []);
  await table.vm.$nextTick();
  const heads = table.findAll("thead th").map((cell) => cell.text());
  expect(heads).toContain("コード");
  expect(heads).toContain("氏名");
  expect(heads).not.toContain("電話番号");
  table.unmount();
});
