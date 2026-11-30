<script setup lang="ts">
/**
 * ArViewOptions 1.0 — 表示内容の選択。押すと、見出しごとのチェックの並び（名前・1行の説明・見え方の見本）が開く。
 * ボタンには選んでいる数（6/7）。下に「すべて表示」「閉じる」。項目は menuitemcheckbox で、↑↓ で移り Space / Enter で切り替える。
 * Escape・外を押すと閉じ、ボタンにフォーカスを戻す。
 * 1.1：保存した組み合わせ（presets：会社／自分）を上に並べ、押すとその組み合わせにする。保存・消すはイベントを出すだけで、
 * 部品はブラウザーにも API にも書かない（保存は製品がする）。
 */
import { computed, nextTick, ref, watch } from "vue";
import ArIcon from "./ArIcon.vue";
import ArCheckbox from "./ArCheckbox.vue";
import ArBadge from "./ArBadge.vue";
import ArButton from "./ArButton.vue";
import ArTextInput from "./ArTextInput.vue";
import ArFloat from "../internal/ArFloat.vue";
import { useId } from "../provider/context";
import type { ArViewOption, ArViewOptionPreset, ArViewOptionPresetDraft, ArViewOptionsProps } from "./ArViewOptions.contract";

const props = withDefaults(defineProps<ArViewOptionsProps>(), {
  label: "表示内容",
  title: undefined,
  open: undefined,
  placement: "bottom-start",
  width: 300,
  disabled: false,
  presets: undefined,
  saveScopes: () => [],
  sortable: false,
  order: undefined,
  labels: () => ({ all: "すべて表示", close: "閉じる" }),
});
const emit = defineEmits<{
  "update:modelValue": [keys: string[]];
  "update:open": [open: boolean];
  "update:order": [keys: string[]];
  apply: [preset: ArViewOptionPreset];
  "save-preset": [draft: ArViewOptionPresetDraft];
  "delete-preset": [preset: ArViewOptionPreset];
}>();
const L = computed(() => ({
  presets: "保存した組み合わせ",
  company: "会社",
  personal: "自分",
  default: "既定",
  saveDefault: "会社の既定として保存",
  defaultName: "会社の既定",
  saveAs: "名前をつけて保存",
  name: "組み合わせの名前",
  saveCompany: "会社に保存",
  savePersonal: "自分用に保存",
  cancel: "やめる",
  delete: "削除",
  ...props.labels,
}));

const id = useId("ar-view-options");
const trigger = ref<HTMLButtonElement | null>(null);
const panel = ref<HTMLElement | null>(null);
const inner = ref(false);
const isOpen = computed(() => props.open ?? inner.value);
watch(
  () => props.open,
  (v) => v !== undefined && (inner.value = v),
);
/** 並べ替えた順の項目（order にない項目は元の順で後ろ）。 */
function ordered(options: readonly ArViewOption[]): ArViewOption[] {
  if (!props.sortable || !props.order) return [...options];
  const at = new Map(props.order.map((k, i) => [k, i]));
  return [...options].sort((a, b) => (at.get(a.key) ?? 1e9) - (at.get(b.key) ?? 1e9));
}
const shownGroups = computed(() => props.groups.map((g) => ({ ...g, options: ordered(g.options) })));
const all = computed<ArViewOption[]>(() => shownGroups.value.flatMap((g) => [...g.options]));
/** 同じまとまりの中で、from の項目を to の前（after なら後ろ）へ動かす。固定の項目は動かさない。 */
function move(from: string, to: string, after: boolean) {
  if (from === to) return;
  const keys = all.value.map((o) => o.key);
  const group = shownGroups.value.find((g) => g.options.some((o) => o.key === from));
  if (!group || !group.options.some((o) => o.key === to)) return;
  if (group.options.find((o) => o.key === from)?.fixed || group.options.find((o) => o.key === to)?.fixed) return;
  const next = keys.filter((k) => k !== from);
  next.splice(next.indexOf(to) + (after ? 1 : 0), 0, from);
  emit("update:order", next);
}
const dragKey = ref<string | null>(null);
const dropAt = ref<{ key: string; after: boolean } | null>(null);
function onDragStart(e: DragEvent, o: ArViewOption) {
  if (!props.sortable || o.fixed) return e.preventDefault();
  dragKey.value = o.key;
  e.dataTransfer?.setData("text/plain", o.key);
  if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
}
function onDragOver(e: DragEvent, o: ArViewOption) {
  if (!dragKey.value || o.fixed || o.key === dragKey.value) return;
  e.preventDefault();
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
  dropAt.value = { key: o.key, after: e.clientY > r.top + r.height / 2 };
}
function onDrop(e: DragEvent) {
  e.preventDefault();
  if (dragKey.value && dropAt.value) move(dragKey.value, dropAt.value.key, dropAt.value.after);
  dragKey.value = null;
  dropAt.value = null;
}
function onDragEnd() {
  dragKey.value = null;
  dropAt.value = null;
}
/** Alt+↑↓：となりの動かせる項目と入れ替える（同じまとまりの中）。 */
function onOptionKey(e: KeyboardEvent, o: ArViewOption) {
  if (!props.sortable || !e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown") || o.fixed) return;
  e.preventDefault();
  e.stopPropagation();
  const group = shownGroups.value.find((g) => g.options.some((x) => x.key === o.key));
  if (!group) return;
  const list = group.options;
  const i = list.findIndex((x) => x.key === o.key);
  const j = i + (e.key === "ArrowUp" ? -1 : 1);
  const target = list[j];
  if (!target || target.fixed) return;
  move(o.key, target.key, e.key === "ArrowDown");
  void nextTick(() => panel.value?.querySelector<HTMLElement>(`[data-option-key="${CSS.escape(o.key)}"]`)?.focus());
}
const chosen = computed(() => new Set(props.modelValue));
const onCount = computed(() => all.value.filter((o) => chosen.value.has(o.key)).length);

function setOpen(v: boolean) {
  if (props.disabled && v) return;
  inner.value = v;
  emit("update:open", v);
}
function items(): HTMLElement[] {
  return [...(panel.value?.querySelectorAll<HTMLElement>('[role="menuitemcheckbox"]:not(:disabled)') ?? [])];
}
async function openAt(at: "first" | "last") {
  setOpen(true);
  await nextTick();
  await nextTick();
  const list = items();
  (at === "first" ? list[0] : list.at(-1))?.focus();
}
function close(refocus: boolean) {
  setOpen(false);
  if (refocus) void nextTick(() => trigger.value?.focus());
}
function toggle(o: ArViewOption) {
  if (o.disabled) return;
  const next = chosen.value.has(o.key) ? props.modelValue.filter((k) => k !== o.key) : [...props.modelValue, o.key];
  emit("update:modelValue", all.value.map((x) => x.key).filter((k) => next.includes(k)));
}
/** 並びを気にせず同じ組み合わせか。 */
const sameKeys = (a: readonly string[]) => {
  const known = new Set(all.value.map((o) => o.key));
  const x = a.filter((k) => known.has(k));
  return x.length === chosen.value.size && x.every((k) => chosen.value.has(k));
};
function apply(p: ArViewOptionPreset) {
  const keys = new Set(p.keys);
  emit("update:modelValue", all.value.map((x) => x.key).filter((k) => keys.has(k)));
  emit("apply", p);
}
const canCompany = computed(() => props.saveScopes.includes("company"));
const canPersonal = computed(() => props.saveScopes.includes("personal"));
const naming = ref(false);
const name = ref("");
const nameInput = ref<InstanceType<typeof ArTextInput> | null>(null);
async function startNaming() {
  naming.value = true;
  name.value = "";
  await nextTick();
  nameInput.value?.focus();
}
function save(scope: "company" | "personal", asDefault = false) {
  const label = asDefault ? L.value.defaultName : name.value.trim();
  if (!label) return nameInput.value?.focus();
  emit("save-preset", { label, scope, keys: all.value.map((o) => o.key).filter((k) => chosen.value.has(k)), asDefault });
  naming.value = false;
  name.value = "";
}
function onNameKey(e: KeyboardEvent) {
  if (e.key === "Enter" && !e.isComposing) {
    e.preventDefault();
    save(canPersonal.value ? "personal" : "company");
  } else if (e.key === "Escape") {
    e.preventDefault();
    e.stopPropagation();
    naming.value = false;
  }
}
watch(isOpen, (v) => !v && (naming.value = false));
function showAll() {
  emit("update:modelValue", all.value.filter((o) => !o.disabled || chosen.value.has(o.key)).map((o) => o.key));
}
function onTriggerKey(e: KeyboardEvent) {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    void openAt(e.key === "ArrowDown" ? "first" : "last");
  }
}
function onPanelKey(e: KeyboardEvent) {
  if (e.target instanceof HTMLInputElement) return;
  const list = [...(panel.value?.querySelectorAll<HTMLElement>("button:not(:disabled)") ?? [])];
  const i = list.indexOf(document.activeElement as HTMLElement);
  const moves: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };
  if (e.key in moves) {
    e.preventDefault();
    list[(i + moves[e.key]! + list.length) % list.length]?.focus();
  } else if (e.key === "Home" || e.key === "End") {
    e.preventDefault();
    (e.key === "Home" ? list[0] : list.at(-1))?.focus();
  } else if (e.key === "Tab") {
    close(false);
  }
}
</script>

<template>
  <span data-ar="view-options" data-part="root" :data-state="[isOpen && 'open', disabled && 'disabled'].filter(Boolean).join(' ') || undefined">
    <button
      ref="trigger"
      type="button"
      data-part="trigger"
      aria-haspopup="menu"
      :aria-expanded="isOpen ? 'true' : 'false'"
      :aria-controls="isOpen ? id : undefined"
      :disabled="disabled"
      @click="isOpen ? close(false) : setOpen(true)"
      @keydown="onTriggerKey"
    >
      <ArIcon line name="filter" data-part="icon" />
      <span data-part="label">{{ label }}</span>
      <ArBadge data-part="count" :count="`${onCount}/${all.length}`" tone="accent" variant="subtle" label="" />
      <ArIcon line name="cd" data-part="caret" />
    </button>
    <ArFloat :id="id" :open="isOpen" :anchor="trigger" ar="view-options-panel" role="menu" :label="title ?? label" :placement="placement" :offset="6" @close="(r) => close(r === 'escape')">
      <div ref="panel" data-part="panel" :style="{ width: `${width}px` }" @keydown="onPanelKey">
        <div v-if="title" data-part="title">{{ title }}</div>
        <div v-if="presets?.length" data-part="presets" role="group" :aria-label="L.presets">
          <div data-part="presets-title" aria-hidden="true">{{ L.presets }}</div>
          <div v-for="p in presets" :key="p.key" data-part="preset" :data-state="sameKeys(p.keys) ? 'on' : undefined" :data-scope="p.scope">
            <button type="button" role="menuitemradio" data-part="preset-apply" :aria-checked="sameKeys(p.keys) ? 'true' : 'false'" tabindex="-1" @click="apply(p)">
              <ArIcon line name="check" data-part="preset-check" />
              <span data-part="preset-label">{{ p.label }}</span>
              <span data-part="preset-scope" :data-scope="p.scope">{{ p.scope === "company" ? L.company : L.personal }}</span>
              <span v-if="p.default" data-part="preset-default">{{ L.default }}</span>
            </button>
            <ArButton v-if="p.deletable" data-part="preset-delete" tone="muted" icon="x" size="sm" tabindex="-1" :label="`${L.delete}：${p.label}`" @click="emit('delete-preset', p)" />
          </div>
        </div>
        <div v-for="(g, gi) in shownGroups" :key="gi" data-part="group" role="group" :aria-label="g.label">
          <div v-if="g.label" data-part="group-title" aria-hidden="true">{{ g.label }}</div>
          <button
            v-for="o in g.options"
            :key="o.key"
            type="button"
            role="menuitemcheckbox"
            data-part="option"
            :data-state="[chosen.has(o.key) && 'checked', o.disabled && 'disabled'].filter(Boolean).join(' ') || undefined"
            :aria-checked="chosen.has(o.key) ? 'true' : 'false'"
            :disabled="o.disabled && !(sortable && !o.fixed)"
            :aria-disabled="o.disabled ? 'true' : undefined"
            :data-option-key="o.key"
            :draggable="sortable && !o.fixed ? 'true' : undefined"
            :data-dragging="dragKey === o.key || undefined"
            :data-drop="dropAt?.key === o.key ? (dropAt.after ? 'after' : 'before') : undefined"
            tabindex="-1"
            @click="toggle(o)"
            @keydown="onOptionKey($event, o)"
            @dragstart="onDragStart($event, o)"
            @dragover="onDragOver($event, o)"
            @drop="onDrop"
            @dragend="onDragEnd"
          >
            <ArIcon v-if="sortable" name="grip" size="sm" data-part="grip" :data-fixed="o.fixed || undefined" aria-hidden="true" />
            <ArCheckbox decorative size="sm" data-part="box" :model-value="chosen.has(o.key)" :disabled="o.disabled" />
            <span data-part="text">
              <b>{{ o.label }}</b>
              <small v-if="o.description" data-part="description">{{ o.description }}</small>
            </span>
            <span
              v-if="o.sample"
              data-part="sample"
              aria-hidden="true"
              :style="{ background: o.sample.background, color: o.sample.color, boxShadow: o.sample.ring }"
            ><ArIcon v-if="o.sample.icon" :name="o.sample.icon" />{{ o.sample.text }}</span>
          </button>
        </div>
        <div data-part="foot">
          <button type="button" tabindex="-1" @click="showAll">{{ labels.all }}</button>
          <button type="button" tabindex="-1" @click="close(true)">{{ labels.close }}</button>
        </div>
        <div v-if="saveScopes.length" data-part="save">
          <template v-if="!naming">
            <button v-if="canCompany" type="button" tabindex="-1" data-kind="default" @click="save('company', true)">{{ L.saveDefault }}</button>
            <button type="button" tabindex="-1" data-kind="name" @click="startNaming">{{ L.saveAs }}</button>
          </template>
          <div v-else data-part="save-form">
            <ArTextInput ref="nameInput" v-model="name" size="sm" block :placeholder="L.name" :label="L.name" @keydown="onNameKey" />
            <span data-part="save-actions">
              <button type="button" tabindex="-1" data-kind="cancel" @click="naming = false">{{ L.cancel }}</button>
              <button v-if="canCompany" type="button" tabindex="-1" data-kind="company" :disabled="!name.trim()" @click="save('company')">{{ L.saveCompany }}</button>
              <button v-if="canPersonal" type="button" tabindex="-1" data-kind="personal" :disabled="!name.trim()" @click="save('personal')">{{ L.savePersonal }}</button>
            </span>
          </div>
        </div>
      </div>
    </ArFloat>
  </span>
</template>
