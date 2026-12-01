import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import ArRichTextEditor from "../src/components/ArRichTextEditor.vue";
import ArVariablePanel from "../src/components/ArVariablePanel.vue";
import { plainHtml, sanitizeHtml } from "../src/internal/richText";

const groups = [
  { key: "co", label: "会社情報", items: [{ key: "company_name", label: "会社名" }, { key: "company_tel", label: "電話番号" }] },
  { key: "emp", label: "社員情報", items: [{ key: "employee_name", label: "社員名" }, { key: "employee_joined", label: "入社年月日", keywords: ["入った日"] }] },
];

describe("sanitizeHtml / plainHtml", () => {
  it("危ないタグと属性を消す", () => {
    const out = sanitizeHtml('<p onclick="x()" style="color:red;background:url(javascript:1)">a<script>alert(1)</script><iframe src="//e"></iframe><a href="javascript:alert(1)">b</a><img src=x onerror=y></p>');
    expect(out).toBe('<p style="color:red">a<a>b</a></p>');
  });
  it("plain は文字と <br> だけ", () => {
    expect(plainHtml("<p>一行目</p><p>二行目<b>太</b></p>")).toBe("一行目<br>二行目太");
    expect(plainHtml("a<br>b <script>x</script>")).toBe("a<br>b ");
  });
});

describe("ArRichTextEditor", () => {
  it("v-model の HTML を消毒して出し、変数は札に見せる（値はただの文字）", async () => {
    const w = mount(ArRichTextEditor, { props: { modelValue: '<p>{{ $employee_name }} 様<script>x</script></p>', label: "本文" }, attachTo: document.body });
    await nextTick();
    const content = w.find('[data-part="content"]');
    expect(content.attributes("role")).toBe("textbox");
    expect(content.find('[data-part="token"]').text()).toBe("{{ $employee_name }}");
    expect(content.html()).not.toContain("script");
    expect(w.find('[data-part="count"]').text()).toBe("文字数 : 22");
    (content.element as HTMLElement).insertAdjacentHTML("beforeend", "<b>追加</b>");
    await content.trigger("input");
    const v = w.emitted("update:modelValue")!.at(-1)![0] as string;
    expect(v).toContain("{{ $employee_name }}");
    expect(v).not.toContain("data-part");
    w.unmount();
  });
  it("ツールバーは ←→ で道具を移り、Tab で止まるのは1つ", async () => {
    const w = mount(ArRichTextEditor, { props: { modelValue: "", toolbar: ["bold", "italic", "|", "undo"] }, attachTo: document.body });
    const tools = w.findAll('[data-part="tool"]');
    expect(tools.map((t) => t.attributes("tabindex"))).toEqual(["0", "-1", "-1"]);
    (tools[0]!.element as HTMLElement).focus();
    await tools[0]!.trigger("keydown", { key: "ArrowRight" });
    expect(document.activeElement).toBe(tools[1]!.element);
    expect(w.find('[data-part="separator"]').exists()).toBe(true);
    w.unmount();
  });
  it("inline の変数のパネルを開き、押すと insert-variable", async () => {
    const w = mount(ArRichTextEditor, { props: { modelValue: "こんにちは", plain: true, toolbar: ["variables", "|", "undo", "redo"], variables: groups }, attachTo: document.body });
    await w.find('[data-tool="variables"]').trigger("click");
    expect(w.emitted("update:variablesOpen")![0]).toEqual([true]);
    const panel = w.find('[data-part="variables"] [data-ar="variable-panel"]');
    expect(panel.attributes("data-layout")).toBe("chips");
    await panel.find('[data-part="item"]').trigger("click");
    expect(w.emitted("insert-variable")![0]).toEqual(["{{ $company_name }}"]);
    const v = w.emitted("update:modelValue")!.at(-1)![0] as string;
    expect(v).toContain("{{ $company_name }}");
    w.unmount();
  });
  it("変数の差し込みを同じ編集トランザクションで取り消し・やり直せる", async () => {
    const original = Object.getOwnPropertyDescriptor(document, "execCommand");
    const w = mount(ArRichTextEditor, { props: { modelValue: "こんにちは", plain: true, toolbar: ["variables", "undo", "redo"], variables: groups }, attachTo: document.body });
    const content = w.find('[data-part="content"]').element as HTMLElement;
    let inserted: Node[] = [];
    Object.defineProperty(document, "execCommand", { configurable: true, value: (command: string, _ui: boolean, html: string) => {
      if (command === "insertHTML") {
        const fragment = document.createElement("template");
        fragment.innerHTML = html;
        inserted = [...fragment.content.childNodes];
        content.append(...inserted);
      } else if (command === "undo") {
        inserted.forEach((node) => node.parentNode?.removeChild(node));
      } else if (command === "redo") {
        content.append(...inserted);
      } else return false;
      content.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    }});
    try {
      await w.find('[data-tool="variables"]').trigger("click");
      await w.find('[data-part="variables"] [data-part="item"]').trigger("click");
      expect(content.textContent).toBe("こんにちは{{ $company_name }}");
      expect(w.find('[data-part="token"]').exists()).toBe(true);
      await w.find('[data-tool="undo"]').trigger("click");
      expect(content.textContent).toBe("こんにちは");
      expect(w.emitted("update:modelValue")!.at(-1)![0]).toBe("こんにちは");
      await w.find('[data-tool="redo"]').trigger("click");
      expect(content.textContent).toBe("こんにちは{{ $company_name }}");
      expect(w.emitted("update:modelValue")!.at(-1)![0]).not.toContain("data-part");
    } finally {
      w.unmount();
      if (original) Object.defineProperty(document, "execCommand", original);
      else Reflect.deleteProperty(document, "execCommand");
    }
  });
  it("menu の変数：まとまりを開くと一覧", async () => {
    const w = mount(ArRichTextEditor, { props: { modelValue: "", toolbar: ["variables"], variables: groups, variablesPlacement: "menu" }, attachTo: document.body });
    await w.find('[data-tool="variables"]').trigger("click");
    await nextTick();
    const menu = document.body.querySelector('[data-ar="rich-text-menu"]')!;
    expect(menu.querySelectorAll('[data-kind="group"]').length).toBe(2);
    (menu.querySelector('[data-group="emp"] [data-kind="group"]') as HTMLElement).click();
    await nextTick();
    const items = menu.querySelectorAll('[data-group="emp"] [data-kind="variable"]');
    expect(items.length).toBe(2);
    (items[0] as HTMLElement).click();
    await nextTick();
    expect(w.emitted("insert-variable")![0]).toEqual(["{{ $employee_name }}"]);
    w.unmount();
  });
  it("上限を越えると invalid と赤い数", async () => {
    const w = mount(ArRichTextEditor, { props: { modelValue: "<p>あいうえおかきくけこ</p>", maxLength: 5 } });
    await nextTick();
    expect(w.attributes("data-state")).toContain("invalid");
    expect(w.find('[data-part="count"]').attributes("data-state")).toBe("over");
    expect(w.find('[data-part="count"]').text()).toBe("文字数 : 10 / 5");
  });
});

describe("ArVariablePanel", () => {
  it("探すと合うものだけ、押すと insert", async () => {
    const w = mount(ArVariablePanel, { props: { groups, title: "ARROWの変数" } });
    expect(w.findAll('[data-part="item"]').length).toBe(4);
    await w.find('[data-part="search-input"]').setValue("入った");
    expect(w.findAll('[data-part="item"]').map((i) => i.text())).toEqual(["入社年月日"]);
    await w.find('[data-part="item"]').trigger("click");
    expect(w.emitted("insert")![0]![0]).toBe("{{ $employee_joined }}");
    await w.find('[data-part="search-input"]').setValue("ない言葉");
    expect(w.find('[data-part="empty"]').text()).toBe("「ない言葉」に合う変数はありません");
  });
  it("chips はタブを ←→ で選び直す", async () => {
    const w = mount(ArVariablePanel, { props: { groups, layout: "chips" }, attachTo: document.body });
    const tabs = w.findAll('[role="tab"]');
    expect(tabs[0]!.attributes("aria-selected")).toBe("true");
    expect(tabs[0]!.find('[data-part="tab-count"]').text()).toBe("2");
    await tabs[0]!.trigger("keydown", { key: "ArrowRight" });
    expect(w.emitted("update:tab")![0]).toEqual(["emp"]);
    expect(w.findAll('[data-part="item"]').map((i) => i.text())).toEqual(["社員名", "入社年月日"]);
    w.unmount();
  });
  it("menu は ARROW の印のボタン→まとまり→変数の一覧で選び、選ぶと閉じる（探すと全部のまとまりから）", async () => {
    const w = mount(ArVariablePanel, { props: { groups, layout: "menu", title: "ARROWの変数" }, attachTo: document.body });
    const menu = () => document.querySelector<HTMLElement>('[data-ar="variable-menu"] [data-part="menu"]');
    expect(w.find('[data-part="trigger"]').text()).toContain("ARROWの変数");
    expect(menu()).toBeNull();
    await w.find('[data-part="trigger"]').trigger("click");
    await nextTick();
    const groupButtons = [...menu()!.querySelectorAll<HTMLElement>('[data-part="group-button"]')];
    expect(groupButtons.map((b) => b.textContent!.trim())).toEqual(["会社情報", "社員情報"]);
    expect(menu()!.querySelectorAll('[data-part="items"] [data-part="item"]').length).toBe(0);
    groupButtons[1]!.click();
    await nextTick();
    const items = [...menu()!.querySelectorAll<HTMLElement>('[data-part="items"] [data-part="item"]')];
    expect(items.map((i) => i.textContent!.trim())).toEqual(["社員名", "入社年月日"]);
    items[0]!.click();
    await nextTick();
    expect(w.emitted("insert")![0]![0]).toBe("{{ $employee_name }}");
    expect(menu()).toBeNull();
    await w.find('[data-part="trigger"]').trigger("click");
    await nextTick();
    const input = menu()!.querySelector<HTMLInputElement>('[data-part="search-input"]')!;
    input.value = "電話";
    input.dispatchEvent(new Event("input"));
    await nextTick();
    expect([...menu()!.querySelectorAll('[data-part="items"] [data-part="item"]')].map((i) => i.textContent!.trim())).toEqual(["電話番号"]);
    w.unmount();
  });
});

describe("richTextToolSvg", () => {
  it("道具の線の絵を、ほかの CSS の塗りに負けない SVG の文字にする（自作書類の Froala の道具の段に使う）", async () => {
    const { richTextToolSvg } = await import("../src/index");
    const svg = richTextToolSvg("bold", "fr-svg fr-ar-line");
    expect(svg).toMatch(/^<svg class="fr-svg fr-ar-line" viewBox="0 0 24 24"/);
    expect(svg).toContain('<path style="fill:none;stroke:currentColor;');
    expect(richTextToolSvg("smile")).toContain('<circle style="fill:none;');
    expect(richTextToolSvg("no-such-tool")).toBeUndefined();
  });
});
