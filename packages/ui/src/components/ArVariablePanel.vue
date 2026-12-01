<script setup lang="ts">
/**
 * ArVariablePanel 1.0 — 差し込む変数を探して、押すと入れるパネル（書類集計の「ARROWの変数」・通知の「ARROW 差し込み項目」）。
 * list：まとまりの見出しと「＋ 名前」の行。chips：まとまりのタブ・探す欄・「＋ 名前」の札。
 * 押すと insert（入れる文字・変数・まとまり）を出す。入れる先は製品（または ArRichTextEditor）が決める。
 * キーボード：タブは ←→ Home End で選び直し、札・行は Tab で移って Enter / Space で入れる。
 */
import { computed, nextTick, ref, watch } from "vue";
import ArIcon from "./ArIcon.vue";
import ArEmpty from "./ArEmpty.vue";
import ArFloat from "../internal/ArFloat.vue";
import { froalaGlyphs, lineGlyphs } from "../internal/editorGlyphs";
import { useDesignForm, useId } from "../provider/context";
import type { ArVariableGroup, ArVariableItem, ArVariablePanelProps } from "./ArVariablePanel.contract";

const props = withDefaults(defineProps<ArVariablePanelProps>(), {
  layout: "list",
  title: undefined,
  description: undefined,
  tab: undefined,
  query: undefined,
  searchable: true,
  maxHeight: undefined,
  disabled: false,
  labels: () => ({
    search: "変数を探す",
    searchPlaceholder: "変数を探す（例：入社）",
    empty: "「{q}」に合う変数はありません",
    tabs: "変数のまとまり",
    insert: "{label}を差し込む",
  }),
});
const emit = defineEmits<{
  insert: [token: string, item: ArVariableItem, group: ArVariableGroup];
  "update:tab": [key: string];
  "update:query": [query: string];
}>();
defineSlots<{ head?: () => unknown; note?: () => unknown }>();

const id = useId("ar-variable-panel");
/** 探す欄を出すか（デザインの形。classic は今の ARROW の変数のメニューに探す欄がないので off）。 */
const searchForm = useDesignForm<"on" | "off">("ArVariablePanel", "search", "on");
const showSearch = computed(() => props.searchable && searchForm.value !== "off");
const innerQuery = ref("");
const q = computed(() => props.query ?? innerQuery.value);
function setQuery(v: string) {
  innerQuery.value = v;
  emit("update:query", v);
}

/** 探す：名前・変数名・言葉のどれかに含まれる。大文字小文字とひらがな／カタカナの違いは見ない。 */
const fold = (s: string) => s.toLowerCase().replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
const hit = (it: ArVariableItem, needle: string) =>
  !needle || [it.label, it.key, ...(it.keywords ?? [])].some((s) => fold(s).includes(needle));
const filtered = computed(() => {
  const needle = fold(q.value.trim());
  return props.groups.map((g) => ({ group: g, items: g.items.filter((it) => hit(it, needle)) }));
});

/* chips のタブ */
const innerTab = ref<string>(props.groups[0]?.key ?? "");
watch(
  () => props.groups.map((g) => g.key).join("\u0000"),
  () => {
    if (!props.groups.some((g) => g.key === innerTab.value)) innerTab.value = props.groups[0]?.key ?? "";
  },
);
const tabKey = computed(() => props.tab ?? innerTab.value);
function setTab(k: string) {
  innerTab.value = k;
  emit("update:tab", k);
}
const tabsEl = ref<HTMLElement | null>(null);
function onTabKey(e: KeyboardEvent, i: number) {
  const n = props.groups.length;
  const map: Record<string, number> = { ArrowRight: (i + 1) % n, ArrowLeft: (i - 1 + n) % n, Home: 0, End: n - 1 };
  const j = map[e.key];
  if (j === undefined) return;
  e.preventDefault();
  setTab(props.groups[j]!.key);
  void nextTick(() => tabsEl.value?.querySelectorAll<HTMLElement>('[data-part="tab"]')[j]?.focus());
}

/** 見せるまとまり：list は全部（合うものがあるもの）、chips は選んでいるタブだけ。 */
const shown = computed(() =>
  props.layout === "chips"
    ? filtered.value.filter((f) => f.group.key === tabKey.value)
    : filtered.value.filter((f) => f.items.length > 0),
);

/* menu：ARROW の印のボタンと浮かぶメニュー（まとまりを横に並べ、押したまとまりの変数を縦に出す） */
const mark = froalaGlyphs.variables!;
const caret = lineGlyphs.caret!;
const menuOpen = ref(false);
const triggerEl = ref<HTMLElement | null>(null);
const menuFloat = ref<InstanceType<typeof ArFloat> | null>(null);
const menuGroup = ref<string | null>(null);
const menuPanel = () => (menuFloat.value?.panel as HTMLElement | null | undefined) ?? null;
/** メニューの一覧：探す言葉があれば全部のまとまりから、なければ押したまとまりだけ。 */
const menuShown = computed(() =>
  q.value.trim()
    ? filtered.value.filter((f) => f.items.length > 0)
    : filtered.value.filter((f) => f.group.key === menuGroup.value),
);
function focusIn(selector: string) {
  void nextTick(() => menuPanel()?.querySelector<HTMLElement>(selector)?.focus());
}
function openMenu() {
  if (props.disabled) return;
  menuOpen.value = true;
  menuGroup.value = null;
  setQuery("");
  focusIn('[data-part="group-button"]');
}
function closeMenu(refocus = false) {
  menuOpen.value = false;
  menuGroup.value = null;
  if (refocus) triggerEl.value?.focus();
}
function toggleMenu() {
  if (menuOpen.value) closeMenu();
  else openMenu();
}
function toggleMenuGroup(key: string) {
  menuGroup.value = menuGroup.value === key ? null : key;
  if (menuGroup.value) focusIn('[data-part="items"] [data-part="item"]');
}
function pickFromMenu(it: ArVariableItem, g: ArVariableGroup) {
  pick(it, g);
  closeMenu();
}
/** メニューの中のキー：まとまりは ←→、一覧は ↑↓、Escape で閉じてボタンへ戻る。 */
function onMenuKey(e: KeyboardEvent) {
  const panel = menuPanel();
  if (!panel) return;
  if (e.key === "Escape") {
    e.preventDefault();
    closeMenu(true);
    return;
  }
  const active = document.activeElement as HTMLElement | null;
  const part = active?.getAttribute("data-part");
  const groupsList = [...panel.querySelectorAll<HTMLElement>('[data-part="group-button"]')];
  const itemsList = [...panel.querySelectorAll<HTMLElement>('[data-part="items"] [data-part="item"]')];
  if (part === "group-button" && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
    e.preventDefault();
    const i = groupsList.indexOf(active!);
    groupsList[(i + (e.key === "ArrowRight" ? 1 : -1) + groupsList.length) % groupsList.length]?.focus();
  } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    if (!itemsList.length) return;
    e.preventDefault();
    const i = part === "item" ? itemsList.indexOf(active!) : -1;
    const next = e.key === "ArrowDown" ? Math.min(i + 1, itemsList.length - 1) : i - 1;
    if (next < 0) (panel.querySelector<HTMLElement>('[data-part="search-input"]') ?? groupsList[0])?.focus();
    else itemsList[next]?.focus();
  }
}
const none = computed(() => shown.value.every((f) => f.items.length === 0));

const tokenOf = (it: ArVariableItem) => it.token ?? `{{ $${it.key} }}`;
function pick(it: ArVariableItem, g: ArVariableGroup) {
  if (props.disabled) return;
  emit("insert", tokenOf(it), it, g);
}
const insertLabel = (it: ArVariableItem) => props.labels.insert.replace("{label}", it.label);
const emptyText = computed(() => props.labels.empty.replace("{q}", q.value.trim()));
</script>

<template>
  <div
    data-ar="variable-panel"
    data-part="root"
    :data-layout="layout"
    :data-state="disabled ? 'disabled' : undefined"
    role="group"
    :aria-label="title ?? labels.tabs"
  >
    <template v-if="layout === 'menu'">
      <button
        ref="triggerEl"
        type="button"
        data-part="trigger"
        :data-state="menuOpen ? 'open' : undefined"
        aria-haspopup="menu"
        :aria-expanded="menuOpen"
        :aria-controls="menuOpen ? `${id}-menu` : undefined"
        :title="title ?? labels.tabs"
        :disabled="disabled"
        @mousedown.prevent
        @click="toggleMenu"
      >
        <svg data-part="trigger-mark" :viewBox="mark.viewBox" aria-hidden="true" focusable="false" v-html="mark.body" />
        <span v-if="title" data-part="trigger-label">{{ title }}</span>
        <svg data-part="caret" viewBox="0 0 24 24" aria-hidden="true" focusable="false" v-html="caret.body" />
      </button>
      <ArFloat ref="menuFloat" :open="menuOpen" :anchor="triggerEl" placement="bottom-start" :offset="4" ar="variable-menu" :role="undefined" @close="(r: string) => closeMenu(r === 'escape')">
        <div :id="`${id}-menu`" data-part="menu" :aria-label="title ?? labels.tabs" role="group" @keydown="onMenuKey" @mousedown="($event.target as HTMLElement).closest('input') || $event.preventDefault()">
          <div data-part="groups" role="menubar" :aria-label="labels.tabs">
            <button
              v-for="f in filtered"
              :key="f.group.key"
              type="button"
              role="menuitem"
              data-part="group-button"
              :data-state="menuGroup === f.group.key && !q.trim() ? 'open' : undefined"
              aria-haspopup="menu"
              :aria-expanded="menuGroup === f.group.key && !q.trim()"
              @click="setQuery(''), toggleMenuGroup(f.group.key)"
            >
              {{ f.group.label }}<svg data-part="caret" viewBox="0 0 24 24" aria-hidden="true" focusable="false" v-html="caret.body" />
            </button>
          </div>
          <label v-if="showSearch" data-part="search">
            <ArIcon line name="search" data-part="search-icon" />
            <input
              data-part="search-input"
              type="search"
              :value="q"
              :placeholder="labels.searchPlaceholder"
              :aria-label="labels.search"
              @input="setQuery(($event.target as HTMLInputElement).value)"
            />
          </label>
          <div v-if="menuShown.length || q.trim()" data-part="items" role="menu" :style="maxHeight ? { maxHeight } : undefined">
            <template v-for="f in menuShown" :key="f.group.key">
              <div v-if="q.trim()" data-part="group-label">{{ f.group.label }}</div>
              <button
                v-for="it in f.items"
                :key="it.key"
                type="button"
                role="menuitem"
                data-part="item"
                :title="it.description"
                :aria-label="insertLabel(it)"
                @click="pickFromMenu(it, f.group)"
              >
                <span data-part="item-label">{{ it.label }}</span>
              </button>
            </template>
            <ArEmpty v-if="q.trim() && !menuShown.length" data-part="empty" role="status" size="sm" icon="search" :text="emptyText" />
          </div>
          <div v-if="description || $slots.note" data-part="note"><slot name="note">{{ description }}</slot></div>
        </div>
      </ArFloat>
    </template>

    <div v-if="layout === 'list' && (title || description || showSearch || $slots.head)" data-part="head">
      <b v-if="title" data-part="title">{{ title }}</b>
      <span v-if="description" data-part="description">{{ description }}</span>
      <slot name="head" />
      <label v-if="showSearch" data-part="search">
        <ArIcon line name="search" data-part="search-icon" />
        <input
          data-part="search-input"
          type="search"
          :value="q"
          :placeholder="labels.searchPlaceholder"
          :aria-label="labels.search"
          :aria-controls="`${id}-body`"
          :disabled="disabled"
          @input="setQuery(($event.target as HTMLInputElement).value)"
        />
      </label>
    </div>

    <div v-if="layout === 'chips'" data-part="head">
      <div ref="tabsEl" data-part="tabs" role="tablist" :aria-label="labels.tabs">
        <button
          v-for="(f, i) in filtered"
          :id="`${id}-tab-${i}`"
          :key="f.group.key"
          type="button"
          role="tab"
          data-part="tab"
          :data-state="f.group.key === tabKey ? 'selected' : undefined"
          :aria-selected="f.group.key === tabKey"
          :aria-controls="`${id}-body`"
          :tabindex="f.group.key === tabKey ? 0 : -1"
          :disabled="disabled"
          @click="setTab(f.group.key)"
          @keydown="onTabKey($event, i)"
        >
          {{ f.group.label }}<span data-part="tab-count">{{ f.items.length }}</span>
        </button>
      </div>
      <label v-if="showSearch" data-part="search">
        <ArIcon line name="search" data-part="search-icon" />
        <input
          data-part="search-input"
          type="search"
          :value="q"
          :placeholder="labels.searchPlaceholder"
          :aria-label="labels.search"
          :aria-controls="`${id}-body`"
          :disabled="disabled"
          @input="setQuery(($event.target as HTMLInputElement).value)"
        />
      </label>
    </div>

    <div
      v-if="layout !== 'menu'"
      :id="`${id}-body`"
      data-part="body"
      :role="layout === 'chips' ? 'tabpanel' : undefined"
      :aria-labelledby="layout === 'chips' ? `${id}-tab-${filtered.findIndex((f) => f.group.key === tabKey)}` : undefined"
      :style="maxHeight ? { maxHeight } : undefined"
    >
      <template v-for="f in shown" :key="f.group.key">
        <div v-if="layout === 'list'" data-part="group" role="group" :aria-label="f.group.label">
          <div data-part="group-label">{{ f.group.label }}</div>
          <button
            v-for="it in f.items"
            :key="it.key"
            type="button"
            data-part="item"
            :title="it.description"
            :aria-label="insertLabel(it)"
            :disabled="disabled"
            @click="pick(it, f.group)"
          >
            <ArIcon line name="plus" data-part="item-icon" /><span data-part="item-label">{{ it.label }}</span>
          </button>
        </div>
        <template v-else>
          <button
            v-for="it in f.items"
            :key="it.key"
            type="button"
            data-part="item"
            :title="it.description"
            :aria-label="insertLabel(it)"
            :disabled="disabled"
            @click="pick(it, f.group)"
          >
            <ArIcon line name="plus" data-part="item-icon" /><span data-part="item-label">{{ it.label }}</span>
          </button>
        </template>
      </template>
      <ArEmpty v-if="none && q.trim()" data-part="empty" role="status" size="sm" icon="search" :text="emptyText" />
    </div>

    <div v-if="layout === 'chips' && (description || $slots.note)" data-part="note">
      <slot name="note">{{ description }}</slot>
    </div>
  </div>
</template>
