<script setup lang="ts">
/**
 * ArTimeChart 1.5 — 時間の横棒のチャート。1.5：行の高さの下限を --ar-chart-row-min で決められる。1.4：month の stacked は行の上から並べる（シフトの線が上、その下に段）。month は1日＝1行の1か月（勤怠の種類ごとの色の帯・上の線がシフト・下の線が深夜）、day は1日の内容ごとの行。
 * 帯に乗せると「種類・時間帯・時間数」の吹き出し。month の日付は押せる（select。その日の大きなチャートを開く）。
 * キーボード：month の日付は Tab で移って Enter。行の読み上げに帯の中身（種類・時間帯）を含める。
 */
import { computed } from "vue";
import ArTooltip from "./ArTooltip.vue";
import { useDesignForm } from "../provider/context";
import type { ArTimeChartBar, ArTimeChartKind, ArTimeChartLabels, ArTimeChartProps, ArTimeChartRow, ArTimeChartTrack } from "./ArTimeChart.contract";

const props = withDefaults(defineProps<ArTimeChartProps>(), {
  mode: "month",
  range: undefined,
  tickStep: undefined,
  headLabel: undefined,
  legend: false,
  hint: undefined,
  minBarWidth: 0.4,
  label: undefined,
  labels: () => ({}),
  compact: false,
  legendOnly: false,
  stacked: false,
  columns: undefined,
});
const emit = defineEmits<{ select: [row: ArTimeChartRow] }>();

const KIND: Record<ArTimeChartKind, string> = {
  shift: "シフト",
  work: "通常勤務",
  preover: "法定内残業",
  overtime: "法定外残業",
  weekOver: "週の法定外残業",
  monthOver: "月の法定外残業",
  yearOver: "年の法定外残業",
  sixtyOver: "60時間超の残業",
  outhol: "法定外休日",
  lawhol: "法定休日",
  night: "深夜勤務",
  break: "休憩",
  missing: "退勤がされていません",
};
const L = computed<ArTimeChartLabels>(() => {
  const l = props.labels;
  return {
    shiftLine: "（上の線）",
    nightLine: "（下の線）",
    range: "時間帯 : {s}〜{e}",
    duration: "時間数 : {h}時間{m}分",
    weekdays: ["日", "月", "火", "水", "木", "金", "土"],
    nextDay: "翌{h}",
    open: "{label}のチャートを大きく見る",
    ...l,
    kinds: { ...KIND, ...(l.kinds ?? {}) },
  };
});
const kindName = (k: ArTimeChartKind) => L.value.kinds[k] ?? KIND[k];
const tickForm = useDesignForm<"180" | "60">("ArTimeChart", "tick", "180");
const tracksOf = (r: ArTimeChartRow) => r.tracks?.length ? [
  ...(r.bars.length ? [{ key: "", label: r.label, bars: r.bars }] : []), ...r.tracks,
] : [];
const barsOf = (r: ArTimeChartRow) => [...r.bars, ...(r.tracks?.flatMap((t) => t.bars) ?? [])];
const thinTrack = (t: ArTimeChartTrack) => t.bars.length > 0 && t.bars.every(b => b.kind === "shift" || b.kind === "night");
const trackHeight = (t: ArTimeChartTrack) => thinTrack(t) ? "var(--ar-chart-track-line-height, 8px)" : "var(--ar-chart-track-height, 22px)";
const rowHeight = (r: ArTimeChartRow) => tracksOf(r).length
  ? { minHeight: `max(var(--ar-chart-row-min, 0px), calc(${tracksOf(r).map(trackHeight).join(" + ")} + 12px))` } : undefined;

const range = computed<[number, number]>(() => {
  if (props.range) return [props.range[0], props.range[1]];
  if (props.mode === "month") return [-60, 1680];
  const all = props.rows.flatMap(barsOf);
  if (!all.length) return [480, 1260];
  const lo = Math.floor(Math.min(...all.map((b) => b.start)) / 60) * 60 - 120;
  const hi = Math.ceil(Math.max(...all.map((b) => b.end)) / 60) * 60 + 120;
  return [lo, hi];
});
const step = computed(() => props.tickStep ?? (props.mode !== "month" ? 60 : Number(tickForm.value)));
const span = computed(() => range.value[1] - range.value[0]);
const pct = (m: number) => ((Math.max(range.value[0], Math.min(range.value[1], m)) - range.value[0]) / span.value) * 100;
const hourText = (m: number) => {
  const h = Math.floor(m / 60);
  return h >= 24 ? L.value.nextDay.replace("{h}", String(h - 24)) : h < 0 ? String(h + 24) : String(h);
};
const ticks = computed(() => {
  const out: { m: number; left: number; text: string }[] = [];
  const first = Math.ceil(range.value[0] / step.value) * step.value;
  for (let m = first; m <= range.value[1]; m += step.value) out.push({ m, left: pct(m), text: hourText(m) });
  return out;
});
/** 見出しの目盛りの文字の位置。両端の文字は枠の内側に寄せ、枠の端に貼りつかないよう少しあける（「翌0」などが右端で切れて見えないように）。 */
const tickShift = (index: number) =>
  index === 0 ? "translateX(6px)" : index === ticks.value.length - 1 ? "translateX(calc(-100% - 6px))" : "translateX(-50%)";
const clock = (m: number) => {
  const h = Math.floor(m / 60);
  return `${h}:${String(((m % 60) + 60) % 60).padStart(2, "0")}`;
};
const lane = (k: ArTimeChartKind) =>
  props.mode !== "month" ? "main" : k === "shift" ? "shift" : k === "night" ? "night" : ["preover", "overtime", "weekOver", "monthOver", "yearOver", "sixtyOver"].includes(k) ? "over" : "main";
const tipOf = (b: ArTimeChartBar) => {
  if (b.tip) return b.tip;
  const lines = [b.name ?? kindName(b.kind)];
  if (b.kind === "missing") return lines.join("\n");
  lines.push(L.value.range.replace("{s}", clock(b.start)).replace("{e}", clock(b.end)));
  if (b.kind !== "break" && b.kind !== "shift") {
    const mins = b.minutes ?? b.end - b.start;
    lines.push(L.value.duration.replace("{h}", String(Math.floor(mins / 60))).replace("{m}", String(mins % 60).padStart(2, "0")));
  }
  return lines.join("\n");
};
const barStyle = (b: ArTimeChartBar) => ({
  left: `${pct(b.start)}%`,
  width: `${Math.max(props.minBarWidth, pct(b.end) - pct(b.start))}%`,
});
const placedBars = (r: ArTimeChartRow) => {
  const tracks = tracksOf(r);
  if (!tracks.length) return r.bars.map((bar, i) => ({ key: `bar:${i}`, bar, track: undefined, tip: tipOf(bar), style: barStyle(bar) }));
  return tracks.flatMap((track, trackIndex) => track.bars.map((bar, i) => ({
    key: `track:${track.key}:${i}`, bar, track: track.key,
    tip: [track.label, tipOf(bar)].filter(Boolean).join("\n"),
    style: { ...barStyle(bar), top: `calc(6px${tracks.slice(0, trackIndex).map(t => ` + ${trackHeight(t)}`).join("")})`, bottom: "auto", height: thinTrack(track) ? "var(--ar-chart-track-line-bar-height, 4px)" : "var(--ar-chart-track-bar-height, 16px)" },
  })));
};
const wdText = (r: ArTimeChartRow) => r.weekdayLabel ?? (r.weekday != null ? L.value.weekdays[r.weekday] : undefined);
const wdTone = (r: ArTimeChartRow) => (r.holiday || r.weekday === 0 ? "sun" : r.weekday === 6 ? "sat" : undefined);
const rowAria = (r: ArTimeChartRow) =>
  [r.label + (wdText(r) ? `(${wdText(r)})` : ""), r.sub, ...placedBars(r).map((b) => b.tip.replace(/\n/g, " ")), barsOf(r).length ? "" : r.note]
    .filter(Boolean)
    .join("、");

const legendKinds = computed<ArTimeChartKind[]>(() => {
  if (!props.legend) return [];
  if (Array.isArray(props.legend)) return [...props.legend];
  const order: ArTimeChartKind[] = ["work", "preover", "overtime", "weekOver", "monthOver", "yearOver", "sixtyOver", "outhol", "lawhol", "night", "shift", "break", "missing"];
  const seen = new Set(props.rows.flatMap((r) => barsOf(r).map((b) => b.kind)));
  return order.filter((k) => seen.has(k));
});
const legendText = (k: ArTimeChartKind) =>
  kindName(k) + (props.mode === "month" ? (k === "shift" ? L.value.shiftLine : k === "night" ? L.value.nightLine : "") : "");
// stack: 1日を「積み上げ」で出す。shift の帯は下の細い線。それ以外の行は下から順の層（先頭の行＝基本の1段、2つ目から＝割増の半段）。
const STACK_BASE = 1;
const STACK_PREMIUM = 0.5;
interface StackBlock { key: string; bar: ArTimeChartBar; layer: number; start: number; end: number; bottom: number; height: number; tip: string }
const stackLines = computed(() => props.rows.flatMap((r) => barsOf(r).filter((b) => b.kind === "shift")));
const stackBlocks = computed<StackBlock[]>(() => {
  if (props.mode !== "stack") return [];
  return stackOf(props.rows.map((r) => barsOf(r)));
});
/** 層（下から順の帯の組）から、積み上げの四角を作る。先頭の層が1段、2つ目からは半段ずつ上に重ねる。シフトの帯は層にしない。 */
function stackOf(rowBars: readonly (readonly ArTimeChartBar[])[]): StackBlock[] {
  const layers = rowBars.map((bars) => bars.filter((b) => b.kind !== "shift")).filter((bars) => bars.length > 0);
  const cuts = [...new Set(layers.flatMap((bars) => bars.flatMap((b) => [b.start, b.end])))].sort((a, b) => a - b);
  const out: StackBlock[] = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const a = cuts[i] ?? 0;
    const b = cuts[i + 1] ?? a;
    let bottom = 0;
    layers.forEach((bars, layer) => {
      const bar = bars.find((x) => x.start <= a && x.end >= b);
      if (!bar) return;
      const height = layer === 0 ? STACK_BASE : STACK_PREMIUM;
      const prev = [...out].reverse().find((x) => x.layer === layer);
      if (prev && prev.end === a && prev.bar === bar && prev.bottom === bottom) prev.end = b;
      else out.push({ key: `${layer}:${a}`, bar, layer, start: a, end: b, bottom, height, tip: tipOf(bar) });
      bottom += height;
    });
  }
  return out;
}
/** month の stacked：1日の行の中に、ポップアップの1日のチャートと同じ積み上げを小さく描く（区分ごとの帯＝層）。 */
const rowStack = (r: ArTimeChartRow) => stackOf(tracksOf(r).length ? tracksOf(r).map((t) => t.bars) : [r.bars]);
const rowStackTotal = (r: ArTimeChartRow) => Math.max(0, ...rowStack(r).map((x) => x.bottom + x.height));
const rowShiftLines = (r: ArTimeChartRow) => barsOf(r).filter((b) => b.kind === "shift");
const stackedRowHeight = (r: ArTimeChartRow) => ({
  // 行の高さの下限はデザインが --ar-chart-row-min で決める（表とそろえるため）。
  minHeight: `max(var(--ar-chart-row-min, 0px), calc(var(--ar-chart-row-stack-unit, 14px) * ${Math.max(1, rowStackTotal(r))} + var(--ar-chart-row-stack-line, 4px) + 14px))`,
});
const rowBlockStyle = (x: StackBlock) => ({
  left: `${pct(x.start)}%`,
  width: `${pct(x.end) - pct(x.start)}%`,
  // 1.4：行の上から並べる（シフトの線→基本の段→割増の段）。下からだと、帯が1つだけの日は行の下に寄り、日ごとに高さがそろわなかった。
  top: `calc(6px + var(--ar-chart-row-stack-line, 4px) + 4px + var(--ar-chart-row-stack-unit, 14px) * ${x.bottom})`,
  height: `calc(var(--ar-chart-row-stack-unit, 14px) * ${x.height})`,
});
// シフトの線だけのとき（積む層が無いとき）は、上に空の段を残さない。
const stackTotal = computed(() => Math.max(0, ...stackBlocks.value.map((x) => x.bottom + x.height)));
const blockStyle = (x: StackBlock) => ({
  left: `${pct(x.start)}%`,
  width: `${pct(x.end) - pct(x.start)}%`,
  bottom: `calc(var(--ar-chart-stack-unit, 64px) * ${x.bottom})`,
  height: `calc(var(--ar-chart-stack-unit, 64px) * ${x.height})`,
});
/** 1.3：month だけ、日付とチャートの間に文字の列を並べる。 */
const infoColumns = computed(() => (props.mode === "month" ? (props.columns ?? []) : []));
const infoStyle = computed(() => ({ "--ar-chart-info-count": String(infoColumns.value.length) }));
const head = computed(() => props.headLabel ?? (props.mode === "month" ? "日付・形態" : "内容"));
</script>

<template>
  <div data-ar="time-chart" data-part="root" :data-mode="mode" :data-compact="compact ? '' : undefined" :data-info="infoColumns.length ? '' : undefined" role="group" :aria-label="label">
    <div v-if="legendKinds.length || hint" data-part="legend">
      <span v-for="k in legendKinds" :key="k" data-part="legend-item"><i data-part="swatch" :data-kind="k" :data-lane="lane(k)" aria-hidden="true" />{{ legendText(k) }}</span>
      <span v-if="hint" data-part="hint"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9" /><path d="M12 16v-4M12 8h.01" /></svg>{{ hint }}</span>
    </div>
    <div v-if="mode === 'stack' && !legendOnly" data-part="stack" role="group" :aria-label="label" :style="{ '--ar-chart-tick-width': `${Math.max(0, ticks.length - 1) * (compact ? 26 : 40)}px` }">
      <div data-part="stack-inner">
        <div v-if="stackBlocks.length" data-part="stack-plot" :style="{ height: `calc(var(--ar-chart-stack-unit, 64px) * ${stackTotal})` }">
          <ArTooltip v-for="x in stackBlocks" :key="x.key" :style="blockStyle(x)" placement="top" data-part="stack-block">
            <span data-part="block" :data-kind="x.bar.kind" :data-lifted="x.bottom > 0 ? '' : undefined" tabindex="0" :aria-label="x.tip" />
            <template #content><span data-part="tip">{{ x.tip }}</span></template>
          </ArTooltip>
        </div>
        <div data-part="stack-lines">
          <ArTooltip v-for="(line, i) in stackLines" :key="`line:${i}`" :style="{ left: `${pct(line.start)}%`, width: `${Math.max(minBarWidth, pct(line.end) - pct(line.start))}%` }" placement="top" data-part="stack-line">
            <span data-part="block" data-kind="shift" tabindex="0" :aria-label="tipOf(line)" />
            <template #content><span data-part="tip">{{ tipOf(line) }}</span></template>
          </ArTooltip>
        </div>
        <div data-part="stack-axis" aria-hidden="true">
          <span v-for="(t, index) in ticks" :key="t.m" data-part="stack-tick" :style="{ left: `${t.left}%` }"><i data-part="stack-tickline" />{{ t.text }}</span>
        </div>
      </div>
    </div>
    <div v-else-if="!legendOnly" data-part="grid" role="table" :aria-label="label" :style="{ '--ar-chart-tick-width': `${Math.max(0, ticks.length - 1) * 48}px` }">
      <div data-part="head" role="row">
        <div data-part="head-label" role="columnheader">{{ head }}</div>
        <div v-if="infoColumns.length" data-part="head-info" :style="infoStyle">
          <span v-for="c in infoColumns" :key="c.key" data-part="info-cell" role="columnheader">{{ c.label }}</span>
        </div>
        <div data-part="ticks" role="columnheader" aria-hidden="true">
          <span v-for="(t, index) in ticks" :key="t.m" data-part="tick" :style="{ left: `${t.left}%`, marginLeft: 0, transform: tickShift(index) }">{{ t.text }}</span>
        </div>
      </div>
      <div v-for="r in rows" :key="r.key" data-part="row" role="row" :data-tone="r.tone">
        <button
          v-if="mode === 'month'"
          type="button"
          data-part="row-label"
          role="rowheader"
          :aria-label="`${L.open.replace('{label}', r.label)}：${rowAria(r)}`"
          :style="stacked ? stackedRowHeight(r) : rowHeight(r)"
          @click="emit('select', r)"
        >
          <b data-part="date">{{ r.label }}<em v-if="wdText(r)" data-part="weekday" :data-weekday="wdTone(r)">({{ wdText(r) }})</em></b>
          <small v-if="r.sub" data-part="sub">{{ r.sub }}</small>
        </button>
        <div v-else data-part="row-label" role="rowheader" :style="rowHeight(r)">
          <b data-part="date">{{ r.label }}</b>
          <small v-if="r.sub" data-part="sub">{{ r.sub }}</small>
        </div>
        <div v-if="infoColumns.length" data-part="info" :style="infoStyle">
          <span v-for="c in infoColumns" :key="c.key" data-part="info-cell" role="cell">{{ r.cells?.[c.key] ?? "" }}</span>
        </div>
        <div data-part="lane" role="cell" :aria-label="rowAria(r)" :style="stacked ? stackedRowHeight(r) : rowHeight(r)" :data-stacked="stacked ? '' : undefined">
          <span v-for="t in ticks" :key="t.m" data-part="gridline" aria-hidden="true" :style="{ left: `${t.left}%` }" />
          <template v-if="stacked">
            <ArTooltip v-for="x in rowStack(r)" :key="x.key" :style="rowBlockStyle(x)" placement="top" data-row-block="">
              <span data-part="block" :data-kind="x.bar.kind" :data-lifted="x.bottom > 0 ? '' : undefined" tabindex="0" :aria-label="x.tip" />
              <template #content><span data-part="tip">{{ x.tip }}</span></template>
            </ArTooltip>
            <ArTooltip v-for="(line, i) in rowShiftLines(r)" :key="`shift:${i}`" :style="{ left: `${pct(line.start)}%`, width: `${Math.max(minBarWidth, pct(line.end) - pct(line.start))}%` }" placement="top" data-row-line="">
              <span data-part="block" data-kind="shift" tabindex="0" :aria-label="tipOf(line)" />
              <template #content><span data-part="tip">{{ tipOf(line) }}</span></template>
            </ArTooltip>
          </template>
          <template v-else>
            <ArTooltip v-for="b in placedBars(r)" :key="b.key" :data-lane="lane(b.bar.kind)" :data-track="b.track" :style="b.style" placement="top">
              <span data-part="bar" :data-kind="b.bar.kind" tabindex="0" :aria-label="b.tip"><span v-if="mode === 'day' && (b.bar.text ?? '') !== ''" data-part="bar-text">{{ b.bar.text }}</span></span>
              <template #content><span data-part="tip">{{ b.tip }}</span></template>
            </ArTooltip>
          </template>
          <span v-if="!barsOf(r).length && r.note" data-part="note">{{ r.note }}</span>
        </div>
      </div>
    </div>
  </div>
</template>
