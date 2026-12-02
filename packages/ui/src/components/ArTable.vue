<script setup lang="ts" generic="Row extends object">
/**
 * ArTable 1.10 — 表。右に続きがあるときの印は押すと右へ送る。
 * box（外枠の中の一覧）と board（シフト画面の「勤務メンバー」「勤務可能な人」）の2つの形。
 * 見出しの固定・左の列の固定・選ぶ・開く・合計の行・名前の列（頭文字の丸）・行の右端の操作を部品として持つ。
 * 並べ替えの印を押すと update:sort を出すだけで、データの並べ替えは製品が行う。
 * ページ送りは #below に ArPagination を置く。
 * sortableRows で行をドラッグ（つまみ）か Alt+↑↓ で並べ替え、update:rows と reorder を出す。
 * 1.1：右に止める列・2段の見出し（押すとまとまりが開く）・行をまたぐセル・表の中の小さな金額の入力・3段の金額・数字の下の差の行。
 * 1.4：横につなぐセル（列の colSpan）・行ぜんぶを1つのセル（fullRow と #full-row）。
 * 1.3：入力の行（editing・commit・cancel）・時間の組の段（editor="time-range"）。
 * 1.2：スロットの引数 Default（既定の表示）・段に分ける列（lines。段の高さを列をまたいで揃える）・入力の種類（文字・時刻・選ぶ）。
 */
import {
  computed,
  getCurrentInstance,
  h,
  markRaw,
  nextTick,
  onUpdated,
  onBeforeUnmount,
  onMounted,
  ref,
  useSlots,
  watch,
  type FunctionalComponent,
} from "vue";
import ArTableCellBody from "../internal/ArTableCellBody.vue";
import ArEmpty from "./ArEmpty.vue";
import ArIcon from "./ArIcon.vue";
import ArCheckbox from "./ArCheckbox.vue";
import { useDesignForm } from "../provider/context";
import type {
  ArTableColumnKind,
  ArRowKey,
  ArTableColumn,
  ArTableEditValue,
  ArTableColumnGroup,
  ArTableFooterValue,
  ArTableLabels,
  ArTableProps,
  ArTableReorder,
  ArTableRowEdit,
  ArTableSort,
} from "./ArTable.contract";
import { editKeyOf, isFilledRange, toTimeRanges } from "../internal/table";
import { actionsWidthMemo, viewOptionsMemo } from "../internal/tableMemo";
import ArButton from "./ArButton.vue";
import ArViewOptions from "./ArViewOptions.vue";
import type { ArViewOptionGroup } from "./ArViewOptions.contract";

const props = withDefaults(defineProps<ArTableProps<Row>>(), {
  variant: "box",
  fit: false,
  selectable: false,
  selected: () => [],
  sort: null,
  expandable: false,
  expanded: () => [],
  footer: null,
  stickyHeader: true,
  density: "regular",
  verticalAlign: "middle",
  emptyText: "データがありません",
  emptyIcon: undefined,
  blank: "—",
  rowOff: undefined,
  labels: () => ({}),
  // 渡されない時は undefined（並べ替えのない表）。false は「並べ替えのある表で、今だけ止めている」（追加・編集中など）。
  sortableRows: undefined,
  columnGroups: () => [],
  openGroups: () => [],
  edits: () => ({}),
  invalidCells: () => [],
  editing: () => [],
  fullRow: undefined,
  viewOptions: false,
  inputRows: false,
  viewOptionsLabels: () => ({}),
});
const emit = defineEmits<{
  "update:selected": [keys: ArRowKey[]];
  "update:sort": [sort: ArTableSort | null];
  "update:expanded": [keys: ArRowKey[]];
  "row-click": [row: Row, index: number];
  "update:rows": [rows: Row[]];
  reorder: [move: ArTableReorder];
  "update:openGroups": [keys: string[]];
  "update:edits": [edits: Record<string, ArTableEditValue>];
  commit: [edit: ArTableRowEdit<Row>];
  cancel: [edit: ArTableRowEdit<Row>];
}>();
const slots = useSlots();
/** 行を押すと何かが起きる表（row-click を受けている）だけ、行を押せる見た目（指のカーソル）にする。 */
const rowClickable = !!getCurrentInstance()?.vnode.props?.onRowClick;

/* ---- 2段の見出し・開け閉めするまとまり ---- */
const openSet = computed(() => new Set(props.openGroups));
const groupMap = computed(() => new Map(props.columnGroups.map((g) => [g.key, g])));
const groupOf = (c: ArTableColumn<Row>): ArTableColumnGroup | undefined =>
  c.group ? groupMap.value.get(c.group) : undefined;
const isGroupOpen = (k?: string) => !!k && openSet.value.has(k);
/** いま出す列（まとまりの開け閉めで出る列が変わる）。 */
const columnViewKey = (c: ArTableColumn<Row>) => (c.group ? "group:" + c.group : "column:" + c.key);
/** 表示内容の選び方を覚えておく鍵（同じ見出しの表を開き直しても同じ見え方にする）。 */
const viewMemoKey = props.caption ? `view:${props.caption}` : "";
const viewMemo = viewMemoKey ? viewOptionsMemo.get(viewMemoKey) : undefined;
/** 表示内容で隠している列。viewHidden の列は最初から隠しておく（後から増えた列も、選ばれるまで隠す）。 */
const hiddenViewKeys = ref<string[]>(
  viewMemo ? [...viewMemo.hidden] : props.columns.filter((c) => c.viewHidden).map((c) => "column:" + c.key),
);
/** 表示内容で並べ替えた列の順（列・まとまりの key）。空なら columns の順。 */
const viewOrder = ref<string[]>(viewMemo ? [...viewMemo.order] : []);
watch([hiddenViewKeys, viewOrder], () => {
  if (viewMemoKey) viewOptionsMemo.set(viewMemoKey, { hidden: [...hiddenViewKeys.value], order: [...viewOrder.value] });
});
const seenViewKeys = new Set(props.columns.map((c) => "column:" + c.key));
watch(
  () => props.columns.map((c) => c.key),
  () => {
    const added = props.columns.filter((c) => !seenViewKeys.has("column:" + c.key));
    added.forEach((c) => seenViewKeys.add("column:" + c.key));
    const hide = added.filter((c) => c.viewHidden).map((c) => "column:" + c.key);
    if (hide.length) hiddenViewKeys.value = [...hiddenViewKeys.value, ...hide];
  },
);
/**
 * だれの行か分かる列（コード・氏名・写真のある列）。表示内容で外せず、並べ替えでも動かさない。
 * 最初は隠す列（viewHidden：電話番号・読みなどの追加の列）は、種類がコード・氏名でも、だれの行かを示す列ではないので外せる。
 */
const isIdentityCol = (c: ArTableColumn<Row>) => !c.viewHidden && (c.kind === "code" || c.kind === "name" || !!c.avatar);
const requiredViewKeys = computed(
  () =>
    new Set(
      props.columns.filter((c, index) => index === 0 || c.key === "actions" || !!c.viewRequired || isIdentityCol(c)).map(columnViewKey),
    ),
);
/** 並べ替えで動かせない列（先頭・止めた列・操作の列）。その場所に残し、ほかの列だけを入れ替える。 */
const fixedViewKeys = computed(
  () =>
    new Set(
      props.columns
        .filter((c, index) => index === 0 || !!c.sticky || c.key === "actions" || c.kind === "actions" || isIdentityCol(c))
        .map(columnViewKey),
    ),
);
/** 表示内容で並べ替えた順の列。固定の列は元の位置、まとまり（折りたたむ列）はまとめて動かす。 */
const orderedColumns = computed(() => {
  const keys = [...new Set(props.columns.map(columnViewKey))];
  if (!props.viewOptions || !viewOrder.value.length) return props.columns;
  const at = new Map(viewOrder.value.map((k, i) => [k, i]));
  const movable = keys.filter((k) => !fixedViewKeys.value.has(k)).sort((a, b) => (at.get(a) ?? 1e9) - (at.get(b) ?? 1e9));
  let next = 0;
  const sequence = keys.map((k) => (fixedViewKeys.value.has(k) ? k : movable[next++]!));
  const byKey = new Map<string, ArTableColumn<Row>[]>();
  for (const c of props.columns) byKey.set(columnViewKey(c), [...(byKey.get(columnViewKey(c)) ?? []), c]);
  return sequence.flatMap((k) => byKey.get(k) ?? []);
});
/** 並べ替えた順を受け取る（avatar は列ではないので外す）。 */
const viewOrderSetter = computed({
  get: () => viewOrderAll.value,
  set: (keys: string[]) => (viewOrder.value = keys.filter((k) => k !== "avatar")),
});
/** 表示内容の項目の順（並べ替えの v-model:order）。 */
const viewOrderAll = computed(() => [
  ...new Set(orderedColumns.value.flatMap((c) => (c.avatar ? ["avatar", columnViewKey(c)] : [columnViewKey(c)]))),
]);
const viewGroups = computed<ArViewOptionGroup[]>(() => {
  // サムネイルは写真のある列（氏名）のすぐ前に置く（一番下に別に置かない）。
  const avatarOption = { key: "avatar", label: props.viewOptionsLabels.avatar ?? "サムネイル", fixed: true };
  const options = [
    ...new Map(
      orderedColumns.value
        .filter((c) => c.key !== "actions")
        .flatMap((c) => [
          ...(c.avatar ? ([["avatar", avatarOption]] as const) : []),
          [
            columnViewKey(c),
            {
              key: columnViewKey(c),
              label: groupOf(c)?.title ?? c.title ?? c.key,
              disabled: requiredViewKeys.value.has(columnViewKey(c)),
              fixed: fixedViewKeys.value.has(columnViewKey(c)),
            },
          ] as const,
        ]),
    ).values(),
  ];
  return [{ label: props.viewOptionsLabels.columns ?? "表示項目", options }];
});
const viewShown = computed({
  get: () =>
    viewGroups.value
      .flatMap((group) => group.options)
      .filter((option) => option.disabled || !hiddenViewKeys.value.includes(option.key))
      .map((option) => option.key),
  set: (keys: string[]) => {
    hiddenViewKeys.value = viewGroups.value
      .flatMap((group) => group.options)
      .filter((option) => !option.disabled && !keys.includes(option.key))
      .map((option) => option.key);
  },
});
const cols = computed(() =>
  orderedColumns.value.filter(
    (c) =>
      (!props.viewOptions ||
        requiredViewKeys.value.has(columnViewKey(c)) ||
        !hiddenViewKeys.value.includes(columnViewKey(c))) &&
      (!c.show || (c.show === "open") === isGroupOpen(c.group)),
  ),
);
type HeadCell =
  | { kind: "col"; key: string; col: ArTableColumn<Row>; rowspan: number; collapsed?: ArTableColumnGroup }
  | { kind: "group"; key: string; group: ArTableColumnGroup; colspan: number };
const head = computed(() => {
  const list = cols.value;
  const banded = (c: ArTableColumn<Row>) => {
    const g = groupOf(c);
    return !!g && (!g.collapsible || isGroupOpen(g.key));
  };
  const two = list.some(banded);
  const top: HeadCell[] = [];
  const bottom: HeadCell[] = [];
  for (let i = 0; i < list.length; i++) {
    const c = list[i]!;
    const g = groupOf(c);
    if (g && banded(c)) {
      let n = 0;
      while (i + n < list.length && list[i + n]!.group === g.key) n++;
      top.push({ kind: "group", key: `g:${g.key}:${i}`, group: g, colspan: n });
      for (let j = 0; j < n; j++) bottom.push({ kind: "col", key: list[i + j]!.key, col: list[i + j]!, rowspan: 1 });
      i += n - 1;
    } else
      top.push({ kind: "col", key: c.key, col: c, rowspan: two ? 2 : 1, collapsed: g?.collapsible ? g : undefined });
  }
  // 開け閉めできるまとまりがある表は、閉じていても2段の高さにする（開け閉めで見出しの高さが変わらないように）。
  const tall = !two && list.some((c) => !!groupOf(c)?.collapsible);
  return { two, tall, top, bottom };
});
const headSpan = computed(() => (head.value.two ? 2 : undefined));
/** まとまりの最初の列（左に線）。 */
const groupStart = (c: ArTableColumn<Row>) => {
  const g = groupOf(c);
  if (!g || (g.collapsible && !isGroupOpen(g.key))) return false;
  const i = cols.value.indexOf(c);
  return i === 0 || cols.value[i - 1]!.group !== c.group;
};
function toggleGroups(keys: string | readonly string[]) {
  const ks = typeof keys === "string" ? [keys] : [...keys];
  const anyOpen = ks.some((k) => openSet.value.has(k));
  const next = new Set(props.openGroups);
  for (const k of ks) anyOpen ? next.delete(k) : next.add(k);
  emit("update:openGroups", [...next]);
}
const togglesOpen = (c: ArTableColumn<Row>) =>
  (typeof c.toggles === "string" ? [c.toggles] : [...(c.toggles ?? [])]).some((k) => openSet.value.has(k));

/* ---- 表の中の入力・段に分けた列・既定の表示 ---- */
/* 入力の行（editing）：その行だけ editor のある列を入力にする */
const editingSet = computed(() => new Set(props.editing));
const anyEditing = computed(() => props.editing.length > 0);
const isEditing = (row: Row) => editingSet.value.has(keyOf(row));
/** 入力にするか：edit を渡した列はそれに従い、省いた列は editing の行で editor があるとき。 */
const canEdit = (row: Row, c: ArTableColumn<Row>) =>
  c.edit === undefined ? isEditing(row) && !!c.editor : typeof c.edit === "function" ? c.edit(row) : !!c.edit;
const linesOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : [v]);
const isRangeCol = (c: ArTableColumn<Row>) => c.editor === "time-range";
const isLineCol = (c: ArTableColumn<Row>) => !!c.lines || isRangeCol(c);
/** 段に分ける列があるか（あれば1つの行を段の数の tr に分け、段のない列は段をまたぐ）。 */
const lineCols = computed(() => cols.value.filter(isLineCol));
const anyLines = computed(() => lineCols.value.length > 0);
/** 時間の組の列の今の組（入力中は edits の値。入力の行で最後が埋まっていれば空の組を1つ足す）。 */
function rangesOf(row: Row, c: ArTableColumn<Row>) {
  const k = editKeyOf(keyOf(row), c.key);
  const cur = k in props.edits ? toTimeRanges(props.edits[k]) : toTimeRanges(valueOf(row, c));
  if (canEdit(row, c) && c.appendEmpty !== false && (cur.length === 0 || isFilledRange(cur[cur.length - 1]!)))
    cur.push({ start: { time: null, day: "same" }, end: { time: null, day: "same" } });
  return cur;
}
/** 段に分けた列の段の値の並び。 */
const linesFor = (row: Row, c: ArTableColumn<Row>): unknown[] =>
  isRangeCol(c) ? rangesOf(row, c) : linesOf(valueOf(row, c));
/** 行の段の数＝段に分ける列の配列のいちばん長いもの。 */
const lineCount = (row: Row) => {
  let n = 1;
  for (const c of lineCols.value) {
    const v = isRangeCol(c) ? rangesOf(row, c) : valueOf(row, c);
    if (Array.isArray(v)) n = Math.max(n, v.length);
  }
  return n;
};
/** セルの値（段に分けた列ではその段の値）。 */
const cellValue = (row: Row, c: ArTableColumn<Row>, line?: number) =>
  line === undefined ? valueOf(row, c) : linesFor(row, c)[line];
const lineOf = (c: ArTableColumn<Row>, j: number) => (isLineCol(c) ? j : undefined);
/** 入力の行の今の値（列の key → 値）。 */
function rowValues(row: Row): Record<string, ArTableEditValue | readonly ArTableEditValue[]> {
  const out: Record<string, ArTableEditValue | readonly ArTableEditValue[]> = {};
  for (const c of props.columns) {
    if (!canEdit(row, c)) continue;
    const k = editKeyOf(keyOf(row), c.key);
    if (isRangeCol(c)) out[c.key] = rangesOf(row, c).filter(isFilledRange);
    else if (c.lines)
      out[c.key] = linesOf(valueOf(row, c)).map((v, j) =>
        `${k}:${j}` in props.edits ? props.edits[`${k}:${j}`]! : (v as ArTableEditValue),
      );
    else out[c.key] = k in props.edits ? props.edits[k]! : (valueOf(row, c) as ArTableEditValue);
  }
  return out;
}
function commitRow(row: Row) {
  emit("commit", { key: keyOf(row), row, values: rowValues(row) });
}
function cancelRow(row: Row) {
  const prefix = `${String(keyOf(row))}:`;
  const values = rowValues(row);
  const rest = Object.fromEntries(Object.entries(props.edits).filter(([k]) => !k.startsWith(prefix)));
  if (Object.keys(rest).length !== Object.keys(props.edits).length) emit("update:edits", rest);
  emit("cancel", { key: keyOf(row), row, values });
}
function onRowKey(e: KeyboardEvent, row: Row) {
  if (!isEditing(row) || e.defaultPrevented) return;
  if (e.key === "Escape") {
    e.preventDefault();
    cancelRow(row);
  } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    commitRow(row);
  }
}
function onEdit(k: string, v: ArTableEditValue) {
  emit("update:edits", { ...props.edits, [k]: v });
}
const bodyProps = (row: Row, c: ArTableColumn<Row>, i: number, line?: number) => ({
  row,
  showAvatar: !props.viewOptions || !hiddenViewKeys.value.includes("avatar"),
  col: c as ArTableColumn<object>,
  value: cellValue(row, c, line),
  rowKey: keyOf(row),
  index: i,
  line,
  variant: props.variant,
  edits: props.edits,
  invalidCells: props.invalidCells,
  blank: props.blank,
  editing: isEditing(row),
  lineValues: isRangeCol(c) ? linesFor(row, c) : undefined,
  labels: L.value,
  onEdit,
});
/**
 * スロットの引数 Default：既定の表示を描く部品。行と列ごとに同じ部品を返す（描き直しのたびに作り直さない）。
 * 中では今の列・行の順番を読み直すので、並べ替えや列の出し入れのあとも正しく描く。
 */
const defaults = new WeakMap<object, Map<string, FunctionalComponent>>();
function defaultOf(row: Row, c: ArTableColumn<Row>, line?: number): FunctionalComponent {
  let m = defaults.get(row);
  if (!m) defaults.set(row, (m = new Map()));
  const k = `${c.key}:${line ?? ""}`;
  let comp = m.get(k);
  if (!comp) {
    const fc: FunctionalComponent = (_p, ctx) => {
      const col = cols.value.find((x) => x.key === c.key) ?? c;
      return h(ArTableCellBody, { ...bodyProps(row, col, Math.max(0, props.rows.indexOf(row)), line), ...ctx.attrs });
    };
    fc.inheritAttrs = false;
    fc.displayName = "ArTableCellDefault";
    comp = markRaw(fc);
    m.set(k, comp);
  }
  return comp;
}
const spanOf = (row: Row, c: ArTableColumn<Row>, i: number) => (c.rowSpan ? c.rowSpan(row, i) : 1);
/** td の rowspan：段のない列は行の段の数ぶん（rowSpan でまたぐときは、またぐ行の段の数の合計）。 */
const rowspanOf = (row: Row, c: ArTableColumn<Row>, i: number) => {
  if (isLineCol(c)) return 1;
  const base = spanOf(row, c, i);
  if (!anyLines.value) return base;
  let n = 0;
  for (let k = i; k < Math.min(props.rows.length, i + Math.max(1, base)); k++) n += lineCount(props.rows[k]!);
  return n;
};
/** rowSpan でまたぐまとまりの途中の行（下の線を引かない。同じ日の時間帯の2行目などを1つに見せる）。 */
const spanContinues = computed(() => {
  const out = new Set<number>();
  const spanning = cols.value.filter((c) => c.rowSpan);
  if (!spanning.length) return out;
  props.rows.forEach((row, i) => {
    for (const c of spanning) {
      const n = spanOf(row, c, i);
      for (let k = i; k < i + n - 1; k++) out.add(k);
    }
  });
  return out;
});
const hoverKey = ref<ArRowKey | null>(null);

/** 形（ArDesign.forms.ArTable.selectHead）：label は見出しのチェックの左に「全選択」の文字を出す。 */
const selectHead = useDesignForm<"check" | "label">("ArTable", "selectHead", "check");
/** 形（ArDesign.forms.ArTable.dragHandle）：column は並べ替えのつまみを左の専用の列に、cell は1列目のセルの頭に置く。 */
const handleForm = useDesignForm<"column" | "cell">("ArTable", "dragHandle", "column");
/** 並べ替えのある表か（今止めていても、つまみの場所は空けたままにして列の幅を変えない）。 */
const reorderable = computed(() => props.sortableRows !== undefined);
const handleColumn = computed(() => reorderable.value && handleForm.value === "column");
/** 形（ArDesign.forms.ArTable.groupToggle）：chevron は開け閉めのボタンに ∨／›、menu は今の ARROW の Th の isToggle と同じ menu の絵。 */
const groupToggle = useDesignForm<"chevron" | "menu">("ArTable", "groupToggle", "chevron");
const L = computed<ArTableLabels>(() => ({
  selectAll: "すべて選ぶ",
  selectRow: "この行を選ぶ",
  expand: "開く",
  collapse: "閉じる",
  actions: "操作",
  dragHandle: "並べ替え（ドラッグ、または Alt+↑↓）",
  moved: "{n} 番目に移しました",
  commit: "確定",
  cancel: "取り消す",
  removeRange: "この時間を消す",
  scrollRight: "右の続きを見る",
  ...props.labels,
}));

const keyOf = (row: Row): ArRowKey =>
  typeof props.rowKey === "function" ? props.rowKey(row) : (row[props.rowKey] as ArRowKey);
const valueOf = (row: Row, col: ArTableColumn<Row>) =>
  col.value ? col.value(row) : (row as Record<string, unknown>)[col.key];
const isBlank = (v: unknown) => v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);
/** 寄せ。省くと数字の列は右、時刻の列（kind:time・timeRange）は中央、ほかは左。 */
const alignOf = (col: ArTableColumn<Row>) =>
  col.align ?? (col.numeric ? "end" : col.kind === "time" || col.kind === "timeRange" ? "center" : "start");
/** 合計の行のセル（span でつないだ列は飛ばす）。 */
const footCells = computed(() => {
  const out: {
    col: ArTableColumn<Row>;
    span: number;
    raw: ArTableFooterValue | undefined;
    label?: string;
    value: string | number;
    align?: "start" | "center" | "end";
  }[] = [];
  const list = cols.value;
  for (let i = 0; i < list.length; i++) {
    const col = list[i]!;
    const raw = props.footer?.[col.key];
    const obj = raw !== null && typeof raw === "object" ? raw : null;
    const span = Math.max(1, Math.min(obj?.span ?? 1, list.length - i));
    const value: string | number = obj ? obj.value : typeof raw === "string" || typeof raw === "number" ? raw : "";
    out.push({ col, span, raw, label: obj?.label, value, align: obj?.align });
    i += span - 1;
  }
  return out;
});
const hasActions = computed(() => !!slots.actions || anyEditing.value);
const editableTable = computed(() => props.columns.some((c) => "editor" in c && (c as { editor?: unknown }).editor !== undefined) || !!slots["edit-actions"]);
/** 操作の列の幅。入力できる表（editor のある列がある表）は、入力の行の［取り消し］［確定］が入る分を常に取っておく（編集・追加にしても列の幅が変わらない）。 */
/** 操作の欄の幅。幅を決めた表（sized）は、ボタンが横に並ぶ幅ぴったりにして広げない（ボタンの左に余白を作らない）。 */
const actionsColWidth = computed(() => {
  if (sized.value) return { width: `${actionsSlotWidth.value}px` };
  // 幅を決めない表も、ボタンを測れたら「ボタンの並び＋左右の余白」に固定する（列の中で左右の余白をそろえる）。
  const content = actionsContent.value.__actions;
  if (content) return { width: `${Math.ceil(content) + ACTIONS_PAD * 2}px` };
  if (props.actionsWidth !== undefined) return { width: `${props.actionsWidth}px` };
  if (editableTable.value) return { width: "136px" };
  return props.fit ? { width: "96px" } : undefined;
});

/* ---- 左に固定する列：見出しのセルの位置を測って left にする ---- */
const tableEl = ref<HTMLTableElement | null>(null);
const lefts = ref<Record<string, number>>({});
const isStart = (c: ArTableColumn<Row>) => c.sticky === true || c.sticky === "start";
/** 左に止める列。止めない列が手前にあってもよい（コードは横スクロールで隠れ、氏名だけ左に残る）。止めた列は、手前に止めた列の幅だけ右に貼りつく。 */
const stickyKeys = computed(() => cols.value.filter(isStart).map((c) => c.key));
const endKeys = computed(() => {
  const out: string[] = [];
  for (const c of [...cols.value].reverse()) {
    if (c.sticky !== "end") break;
    out.unshift(c.key);
  }
  return out;
});
const anySticky = computed(() => stickyKeys.value.length > 0);
const anyEnd = computed(() => endKeys.value.length > 0);
const lastSticky = computed(() => stickyKeys.value.at(-1));
const firstEnd = computed(() => endKeys.value[0]);
const rights = ref<Record<string, number>>({});
function measure() {
  const t = tableEl.value;
  if (t && head.value.two) {
    // 2段の見出しの下の段を、上の段の高さだけ下に貼りつける
    const top = t.querySelector<HTMLElement>("thead > tr")?.getBoundingClientRect().height ?? 0;
    rootEl.value?.style.setProperty("--ar-table-head-top", `${Math.round(top * 100) / 100}px`);
  }
  if (!t || (!anySticky.value && !anyEnd.value)) return;
  // 止める列の見出しの幅を端から足していく（スクロール中でも固定の位置に左右されない）
  const widthOf = (k: string) =>
    t.querySelector<HTMLElement>(`thead th[data-sticky-key="${k}"]`)?.getBoundingClientRect().width ?? 0;
  const out: Record<string, number> = {};
  let x = 0;
  if (anySticky.value)
    for (const k of [
      ...(props.selectable ? ["__select"] : []),
      ...(props.expandable ? ["__expand"] : []),
      ...stickyKeys.value,
    ]) {
      out[k] = Math.round(x * 100) / 100;
      x += widthOf(k);
    }
  const outR: Record<string, number> = {};
  let r = 0;
  for (const k of [...endKeys.value].reverse()) {
    outR[k] = Math.round(r * 100) / 100;
    r += widthOf(k);
  }
  const same = (a: Record<string, number>, b: Record<string, number>) =>
    Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([k, v]) => b[k] === v);
  if (!same(out, lefts.value)) lefts.value = out;
  if (!same(outR, rights.value)) rights.value = outR;
}
let ro: ResizeObserver | null = null;
/** 列の幅は文字や見た目の CSS が読み込まれたあとにも変わるので、見出しのセルの大きさを見張って測り直す。 */
function observe() {
  ro?.disconnect();
  const t = tableEl.value;
  if (!t || typeof ResizeObserver === "undefined") return;
  ro = new ResizeObserver(() => measure());
  ro.observe(t);
  t.querySelectorAll<HTMLElement>("thead th").forEach((th) => ro!.observe(th));
}
onMounted(() => {
  measure();
  observe();
});
onBeforeUnmount(() => ro?.disconnect());
watch(
  () => [cols.value, props.selectable, props.expandable, !!slots.actions],
  () => nextTick(() => (measure(), observe())),
);
const stick = (key: string) => (anySticky.value ? { left: `${lefts.value[key] ?? 0}px` } : undefined);
const colSticky = (c: ArTableColumn<Row>) => stickyKeys.value.includes(c.key);
const colEnd = (c: ArTableColumn<Row>) => endKeys.value.includes(c.key);
const stickAttr = (c: ArTableColumn<Row>) => (colSticky(c) ? "start" : colEnd(c) ? "end" : undefined);
const edgeAttr = (c: ArTableColumn<Row>) =>
  c.key === lastSticky.value ? "start" : c.key === firstEnd.value ? "end" : undefined;
const stickStyle = (c: ArTableColumn<Row>) =>
  colSticky(c) ? stick(c.key) : colEnd(c) ? { right: `${rights.value[c.key] ?? 0}px` } : undefined;

/* ---- 横につなぐ（列の colSpan）・行ぜんぶを1つのセルに（fullRow） ---- */
interface ColLayout {
  span: Map<string, number>;
  hidden: Set<string>;
}
/** 行ごとに、横につなぐ数（列の key → n）と、またがれて出さない列。数は残りの列の数までに切る。 */
const layouts = computed(() => {
  const out = new Map<Row, ColLayout>();
  const list = cols.value;
  if (!list.some((c) => c.colSpan)) return out;
  props.rows.forEach((row, i) => {
    const span = new Map<string, number>();
    const hidden = new Set<string>();
    for (let k = 0; k < list.length; k++) {
      const c = list[k]!;
      if (hidden.has(c.key) || !c.colSpan) continue;
      const n = Math.max(1, Math.min(Math.floor(c.colSpan(row, i)) || 1, list.length - k));
      if (n < 2) continue;
      span.set(c.key, n);
      for (let m = 1; m < n; m++) hidden.add(list[k + m]!.key);
    }
    if (span.size) out.set(row, { span, hidden });
  });
  return out;
});
const colSpanOf = (row: Row, c: ArTableColumn<Row>) => layouts.value.get(row)?.span.get(c.key) ?? 1;
const isCovered = (row: Row, c: ArTableColumn<Row>) => !!layouts.value.get(row)?.hidden.has(c.key);
/** つないだセルがまたぐ列（自分を含む）。 */
const spannedCols = (row: Row, c: ArTableColumn<Row>) => {
  const k = cols.value.indexOf(c);
  return cols.value.slice(k, k + colSpanOf(row, c));
};
/** 止めた列：またぐ列がすべて左（右）に止めた列のときだけ止める。止めた列と止めない列をまたぐセルは止めない（横にスクロールすると一緒に動く）。 */
const cellStick = (row: Row, c: ArTableColumn<Row>): "start" | "end" | undefined => {
  if (colSpanOf(row, c) < 2) return stickAttr(c);
  const list = spannedCols(row, c);
  if (list.every(colSticky)) return "start";
  if (list.every(colEnd)) return "end";
  return undefined;
};
const cellStickStyle = (row: Row, c: ArTableColumn<Row>) => {
  const s = cellStick(row, c);
  if (s === "start") return stick(c.key);
  if (s === "end") {
    const last = spannedCols(row, c).at(-1)!;
    return { right: `${rights.value[last.key] ?? 0}px` };
  }
  return undefined;
};
const cellStickEdge = (row: Row, c: ArTableColumn<Row>) => {
  const s = cellStick(row, c);
  if (!s) return undefined;
  const list = spannedCols(row, c);
  if (s === "start") return list.some((x) => x.key === lastSticky.value) ? "start" : undefined;
  return c.key === firstEnd.value ? "end" : undefined;
};
const cellEdge = (row: Row, c: ArTableColumn<Row>) => {
  const list = spannedCols(row, c);
  return c === cols.value[0] ? "first" : list.at(-1) === cols.value[cols.value.length - 1] ? "last" : undefined;
};
const isFull = (row: Row) => !!props.fullRow?.(row);

/* ---- 選ぶ・開く・並べ替え ---- */
const selectedSet = computed(() => new Set(props.selected));
const allKeys = computed(() => props.rows.filter((r) => !isFull(r)).map(keyOf));
const allState = computed(() => {
  const n = allKeys.value.filter((k) => selectedSet.value.has(k)).length;
  return n === 0 ? "none" : n === allKeys.value.length ? "all" : "some";
});
const headCheck = ref<HTMLInputElement | null>(null);
watch(allState, (s) => headCheck.value && (headCheck.value.indeterminate = s === "some"), { flush: "post" });
onMounted(() => headCheck.value && (headCheck.value.indeterminate = allState.value === "some"));

function toggleAll() {
  emit("update:selected", allState.value === "all" ? [] : [...allKeys.value]);
}
function toggleRow(row: Row) {
  const k = keyOf(row);
  emit("update:selected", selectedSet.value.has(k) ? props.selected.filter((x) => x !== k) : [...props.selected, k]);
}
const isOpen = (row: Row) => props.expanded.includes(keyOf(row));
function toggleExpand(row: Row) {
  const k = keyOf(row);
  emit("update:expanded", isOpen(row) ? props.expanded.filter((x) => x !== k) : [...props.expanded, k]);
}
function cycleSort(col: ArTableColumn<Row>) {
  const cur = props.sort?.key === col.key ? props.sort.order : null;
  emit(
    "update:sort",
    cur === null ? { key: col.key, order: "asc" } : cur === "asc" ? { key: col.key, order: "desc" } : null,
  );
}
const orderOf = (col: ArTableColumn<Row>) => (props.sort?.key === col.key ? props.sort.order : undefined);
function ariaSort(col: ArTableColumn<Row>) {
  if (!col.sortable) return undefined;
  const o = orderOf(col);
  return o === "asc" ? "ascending" : o === "desc" ? "descending" : "none";
}
const rowState = (row: Row) =>
  [
    selectedSet.value.has(keyOf(row)) && "selected",
    isOpen(row) && "expanded",
    props.rowOff?.(row) && "off",
    dragging.value === keyOf(row) && "dragging",
    anyLines.value && hoverKey.value === keyOf(row) && lineCount(row) > 1 && "hover",
  ]
    .filter(Boolean)
    .join(" ") || undefined;
/* ---- 横スクロールの位置：固定列の影は、その列が実際に止まって、下に中身が流れているときだけ出す ----
   2列目だけを止める表もあるので「スクロールしたか」ではなく、端の固定列が本来の位置から止まる位置に来たかで決める。
   start：本来の左端（前の列の幅の合計）− 止める位置（left）より右へスクロールしたとき。
   end：本来の右端（後ろの列の幅の合計）− 止める位置（right）より手前にいるとき。 */
const viewportEl = ref<HTMLElement | null>(null);
const scrolledX = ref<"start" | "end" | "both" | undefined>(undefined);
function siblingsWidth(cell: Element, dir: "previous" | "next"): number {
  let w = 0;
  for (let p = dir === "previous" ? cell.previousElementSibling : cell.nextElementSibling; p; p = dir === "previous" ? p.previousElementSibling : p.nextElementSibling)
    w += p.getBoundingClientRect().width;
  return w;
}
/** 右に続きがあることを示す印（右端の影と ›）の高さ。表の枠（viewport）の高さに合わせる。 */
const viewportH = ref(0);
/** 右に止めた列（右端に貼りついた操作の列など）の幅。続きの印はその左に出す（止めた列のボタンと重ねない）。 */
const stickyEndW = ref(0);
/** 左に止めた列の幅（左の影はその右端に出す）と、表の枠の上端（影の縦の位置）。 */
const stickyStartW = ref(0);
const viewportTop = ref(0);
function measureScrollX() {
  const el = viewportEl.value;
  if (!el) return;
  const max = el.scrollWidth - el.clientWidth;
  const head = tableEl.value?.querySelector("thead");
  const startEdge = head?.querySelector<HTMLElement>('th[data-sticky-edge="start"]');
  const endEdge = head?.querySelector<HTMLElement>('th[data-sticky-edge="end"]');
  const startAt = startEdge ? Math.max(0, siblingsWidth(startEdge, "previous") - (parseFloat(getComputedStyle(startEdge).left) || 0)) : 0;
  const endAt = endEdge ? Math.max(0, siblingsWidth(endEdge, "next") - (parseFloat(getComputedStyle(endEdge).right) || 0)) : 0;
  const fromStart = el.scrollLeft > startAt + 1;
  const beforeEnd = max > 1 && el.scrollLeft < max - endAt - 1;
  scrolledX.value = fromStart && beforeEnd ? "both" : fromStart ? "start" : beforeEnd ? "end" : undefined;
  viewportH.value = el.offsetHeight;
  const vpRect = el.getBoundingClientRect();
  let left = vpRect.right;
  let right = vpRect.left;
  for (const th of Array.from(head?.querySelectorAll<HTMLElement>("tr:first-child > th") ?? [])) {
    const cs = getComputedStyle(th);
    if (cs.position !== "sticky") continue;
    const r = th.getBoundingClientRect();
    if (cs.right !== "auto") left = Math.min(left, r.left);
    else if (cs.left !== "auto") right = Math.max(right, r.right);
  }
  stickyEndW.value = Math.max(0, Math.round(vpRect.right - left));
  stickyStartW.value = Math.max(0, Math.round(right - vpRect.left));
  viewportTop.value = el.offsetTop;
}
let scrollRo: ResizeObserver | null = null;
onMounted(() => {
  measureScrollX();
  if (typeof ResizeObserver !== "undefined" && viewportEl.value) {
    // 枠の大きさだけでなく表そのものの幅が変わった時（読み込み・列の開閉・幅の計算のやり直し）も、影を出すか測り直す。
    scrollRo = new ResizeObserver(() => measureScrollX());
    scrollRo.observe(viewportEl.value);
    if (tableEl.value) scrollRo.observe(tableEl.value);
  }
});
// 行・編集の行・列が変わって描き直したあと：操作の列のボタンと見出しの幅を測り、影の要否も測り直す。
onUpdated(() => {
  measureContentWidths();
  measureScrollX();
});
onBeforeUnmount(() => scrollRo?.disconnect());
/* ---- 行の並べ替え（sortableRows） ---- */
const rootEl = ref<HTMLElement | null>(null);
const armed = ref<ArRowKey | null>(null);
const dragging = ref<ArRowKey | null>(null);
const dropAt = ref<{ key: ArRowKey; position: "before" | "after" } | null>(null);
const announce = ref("");
function moveRow(from: number, to: number, focus = false) {
  if (from === to || from < 0 || to < 0 || from >= props.rows.length || to >= props.rows.length) return;
  const next = [...props.rows];
  const [row] = next.splice(from, 1);
  next.splice(to, 0, row!);
  const key = keyOf(row!);
  emit("update:rows", next);
  emit("reorder", { key, from, to });
  announce.value = L.value.moved.replace("{n}", String(to + 1));
  if (focus)
    void nextTick(() =>
      Array.from(rootEl.value?.querySelectorAll<HTMLElement>('[data-part="drag-handle"]') ?? [])
        .find((el) => el.dataset.key === String(key))
        ?.focus(),
    );
}
function onHandleKey(e: KeyboardEvent, i: number) {
  if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
  e.preventDefault();
  moveRow(i, i + (e.key === "ArrowUp" ? -1 : 1), true);
}
function onRowDragStart(e: DragEvent, row: Row) {
  if (anyEditing.value) return e.preventDefault();
  if (!props.sortableRows || armed.value !== keyOf(row)) return e.preventDefault();
  dragging.value = keyOf(row);
  e.dataTransfer?.setData("text/plain", String(keyOf(row)));
  if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
}
function onRowDragOver(e: DragEvent, row: Row) {
  if (dragging.value === null) return;
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
  const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
  const y = box.height ? (e.clientY - box.top) / box.height : 1;
  dropAt.value = { key: keyOf(row), position: y < 0.5 ? "before" : "after" };
}
function onRowDrop(e: DragEvent) {
  e.preventDefault();
  const src = dragging.value;
  const at = dropAt.value;
  endDrag();
  if (src === null || !at) return;
  const from = allKeys.value.indexOf(src);
  let to = allKeys.value.indexOf(at.key) + (at.position === "after" ? 1 : 0);
  if (to > from) to -= 1;
  moveRow(from, to);
}
function endDrag() {
  dragging.value = null;
  dropAt.value = null;
  armed.value = null;
}
/*
 * ---- 列の幅：種類（kind）ごとに決まった幅（同じ種類はどの表でも同じ幅）。----
 * 列の幅は中身では変えない（行の追加・編集・0件でも同じ）。表は固定レイアウトで、はみ出す文字は「…」にし、マウスを乗せると全文を出す。
 * 表が入れ物より狭いときは、データの列を同じ割合で広げる（1.5倍まで）。それでも余るときは表を広げず左に置く。
 * 操作の列（kind:"actions"・actions の欄）はボタンの並び＋左右12px（測るまでは既定の幅）で、入れ物の幅では広げない。見出しは文字が入りきる幅より狭くしない。
 * 種類も幅もない列が1つでもある表は、今までどおり表の幅を自動で分け合う。
 */
const KIND_WIDTH: Record<ArTableColumnKind, readonly [number, number]> = {
  select: [48, 48],
  index: [48, 48],
  color: [72, 72],
  time: [80, 64],
  count: [88, 64],
  flag: [96, 72],
  percent: [96, 72],
  code: [104, 72],
  yearmonth: [112, 88],
  date: [112, 88],
  status: [120, 88],
  amount: [104, 96],
  category: [128, 88],
  timeRange: [136, 104],
  datetime: [160, 120],
  branch: [168, 120],
  name: [200, 120],
  text: [240, 120],
  actions: [0, 0],
};
const MAX_STRETCH = 1.5;
/** 入れ物がこの幅より狭いときは詰めた幅（スマホ）。 */
const NARROW_WIDTH = 640;
/** 選択・つまみ・開閉の列の幅。 */
const SIDE_WIDTH = { drag: 40, select: 48, expand: 40 } as const;
/** 選択の列の幅（「全選択」の文字がある時は文字とチェックが入る幅）。 */
const selectColWidth = computed(() => Math.max(SIDE_WIDTH.select, headMin.value.__select ?? 0));
/** 操作の列の既定の幅：小さいボタン2つ（32px）と間・左右の余白。入力できる表は［取り消し］［確定］の入る幅。 */
const ACTIONS_WIDTH = 104;
const EDITABLE_ACTIONS_WIDTH = 136;
const isFixedCol = (c: ArTableColumn<Row>) => c.kind === "actions";
const sized = computed(
  () =>
    cols.value.length > 0 &&
    cols.value.every((c) => c.kind !== undefined || !!c.width),
);
const narrow = ref(false);
const fontScale = ref(1);
const stretch = ref(1);
/** 見出しの文字が入りきる幅（測ったもの。列の種類の幅より広い見出しは「…」にせずこの幅まで広げる）。 */
const headMin = ref<Record<string, number>>({});
function baseOf(c: ArTableColumn<Row>): number {
  if (isFixedCol(c)) return 0;
  const base = c.width ? c.width * fontScale.value : c.kind ? KIND_WIDTH[c.kind][narrow.value ? 1 : 0] * fontScale.value : 0;
  return Math.max(base, headMin.value[c.key] ?? 0);
}
/**
 * 操作の列のボタンの並びの幅（測ったもの。key は列の key、actions の欄は "__actions"）。
 * 列の幅は「ボタンの並び＋左右の余白」で決め、入れ物の幅やスクロールでは変えない。一度測った幅より狭くはしない
 * （編集の行のボタンなどで行ごとに並びが違っても、操作するたびに列の幅が動かないように）。
 */
const actionsContent = ref<Record<string, number>>({});
/** 測った幅を覚えておく鍵（同じ表を開き直した時・行が0件の時もその幅を使う）。 */
const memoKey = computed(() => `${props.caption ?? ""}|${cols.value.map((c) => c.key).join(",")}|${fontScale.value}|${narrow.value}`);
watch(
  memoKey,
  (key) => {
    const memo = actionsWidthMemo.get(key);
    if (memo) actionsContent.value = { ...memo, ...actionsContent.value };
  },
  { immediate: true },
);
/** 操作の列の、ボタンの左右の余白。 */
const ACTIONS_PAD = 8;
/** 小さいボタンの大きさ（測る前の既定の幅を、ボタン2つ分としてここから出す）。 */
const controlSm = ref(0);
function actionsWidthOf(key: string, fallback: number): number {
  const content = actionsContent.value[key];
  if (content) return Math.ceil(content) + ACTIONS_PAD * 2;
  // まだ測っていない（行が0件など）：ボタン2つ分。入力できる表などで決まった幅を渡されたら、その幅より狭くはしない。
  const twoButtons = controlSm.value ? controlSm.value * 2 + 8 + ACTIONS_PAD * 2 : 0;
  return twoButtons && fallback === ACTIONS_WIDTH ? twoButtons : Math.round(fallback * fontScale.value);
}
/** 操作の列（kind:"actions"）の幅。 */
function fixedColWidth(c: ArTableColumn<Row>): number {
  return actionsWidthOf(c.key, c.width ?? ACTIONS_WIDTH);
}
/** actions の欄（slot）の幅。 */
const actionsSlotWidth = computed(() =>
  actionsWidthOf("__actions", props.actionsWidth ?? (editableTable.value ? EDITABLE_ACTIONS_WIDTH : ACTIONS_WIDTH)),
);
/** 見出しに差し込んだ中身（「全選択」の文字とチェックなど）の、折り返さない時の幅＋見出しの左右の余白。 */
function naturalHeadWidth(th: HTMLElement): number {
  const probe = document.createElement("div");
  probe.style.cssText = "position:absolute;left:0;top:0;visibility:hidden;pointer-events:none;width:max-content;white-space:nowrap;display:flex;align-items:center";
  for (const node of Array.from(th.childNodes)) probe.appendChild(node.cloneNode(true));
  th.appendChild(probe);
  const width = probe.getBoundingClientRect().width;
  probe.remove();
  const cs = getComputedStyle(th);
  return width + (Number.parseFloat(cs.paddingLeft) || 0) + (Number.parseFloat(cs.paddingRight) || 0);
}
let headCanvas: CanvasRenderingContext2D | null | undefined;
/** 見出しの文字を測るための canvas（使えない環境では null）。 */
function headMeasureContext(): CanvasRenderingContext2D | null {
  if (headCanvas === undefined) {
    try {
      headCanvas = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
    } catch {
      headCanvas = null;
    }
  }
  return headCanvas;
}
/** 操作の列のボタンの並び（広がる時だけ書き換える）と、見出しの文字が入りきる幅を測る。 */
function measureContentWidths(): void {
  const t = tableEl.value;
  if (!t) return;
  const actions: Record<string, number> = { ...actionsContent.value };
  let actionsChanged = false;
  for (const td of Array.from(t.querySelectorAll<HTMLElement>("tbody td"))) {
    // 操作の列（kind:"actions"）は列の key、actions の欄は "__actions"。
    const key = td.dataset.kind === "actions" ? td.dataset.actionsKey : td.dataset.col === "actions" ? "__actions" : undefined;
    if (!key) continue;
    const buttons = Array.from(td.querySelectorAll<HTMLElement>('[data-ar="button"]'));
    if (!buttons.length) continue;
    let left = Infinity;
    let right = -Infinity;
    let sum = 0;
    for (const b of buttons) {
      const r = b.getBoundingClientRect();
      if (r.width === 0) continue;
      left = Math.min(left, r.left);
      right = Math.max(right, r.right);
      sum += r.width;
    }
    // 列が狭くてボタンが重なる・折り返す時も、横に並べた幅（ボタンの幅＋間）で測る。
    const parent = buttons[0]?.parentElement ?? null;
    const gap = parent && buttons.every((b) => b.parentElement === parent) ? Number.parseFloat(getComputedStyle(parent).columnGap) || 0 : 0;
    const w = Math.max(right - left, gap ? sum + gap * (buttons.length - 1) : 0);
    if (w > 0 && w > (actions[key] ?? 0) + 0.5) {
      actions[key] = w;
      actionsChanged = true;
    }
  }
  if (actionsChanged) {
    actionsContent.value = actions;
    actionsWidthMemo.set(memoKey.value, actions);
  }
  if (!sized.value) return;
  const heads: Record<string, number> = { ...headMin.value };
  let headsChanged = false;
  const ctx = headMeasureContext();
  for (const th of ctx ? Array.from(t.querySelectorAll<HTMLTableCellElement>("thead th[data-col-key]")) : []) {
    const key = th.dataset.colKey;
    const col = cols.value.find((c) => c.key === key);
    if (!key || !col || isFixedCol(col) || th.colSpan > 1) continue;
    // 見出しに部品を差し込んだ列（head-<key> の欄）は、中身そのものの幅を測る。
    if (slots[`head-${key}`]) {
      const need = Math.ceil(naturalHeadWidth(th) + 2);
      if (need !== heads[key]) {
        heads[key] = need;
        headsChanged = true;
      }
      continue;
    }
    if (!col.title) continue;
    // 見出しの文字の幅はフォントから直接測る（表の並びに左右されない）。並べ替えの印・余白の分を足す。
    // 並べ替えのボタン・開閉のボタン（閉じた列の「支給合計」など）は、アイコンと間の分も足す。
    const control = th.querySelector<HTMLElement>('[data-part="sort"],[data-part="group-toggle"]');
    const textEl = control?.dataset.part === "sort" ? (control.querySelector<HTMLElement>("span") ?? control) : (control ?? th);
    const cs = getComputedStyle(textEl);
    // cs.font（まとめた書き方）は font-variant などの指定で空になることがある（空だと既定の小さい字体で測ってしまう）。
    ctx!.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const spacing = Number.parseFloat(cs.letterSpacing) || 0;
    const text = ctx!.measureText(col.title).width + spacing * col.title.length;
    const thCs = getComputedStyle(th);
    let extra = (Number.parseFloat(thCs.paddingLeft) || 0) + (Number.parseFloat(thCs.paddingRight) || 0);
    if (control) {
      const icon = control.querySelector("svg")?.getBoundingClientRect().width ?? 0;
      const controlCs = getComputedStyle(control);
      extra +=
        icon +
        (Number.parseFloat(controlCs.columnGap) || 0) +
        (Number.parseFloat(controlCs.paddingLeft) || 0) +
        (Number.parseFloat(controlCs.paddingRight) || 0);
    }
    const need = Math.ceil(text + extra + 2);
    if (need !== heads[key]) {
      heads[key] = need;
      headsChanged = true;
    }
  }
  // 「全選択」の文字のある選択の列（select-head="label"）も、文字とチェックが入る幅にする。
  const selectTh = t.querySelector<HTMLElement>('thead th[data-col="select"]');
  if (selectTh && selectHead.value === "label") {
    const need = Math.ceil(naturalHeadWidth(selectTh) + 2);
    if (need !== heads.__select) {
      heads.__select = need;
      headsChanged = true;
    }
  }
  if (headsChanged) headMin.value = heads;
  if (actionsChanged || headsChanged) relayout();
}
function colWidth(c: ArTableColumn<Row>): number {
  return isFixedCol(c) ? fixedColWidth(c) : Math.floor(baseOf(c) * stretch.value);
}
/** 列の幅（col の style）。 */
function colStyle(c: ArTableColumn<Row>): Record<string, string> | undefined {
  if (!sized.value) return c.width ? { width: `${c.width}px` } : undefined;
  return { width: `${colWidth(c)}px` };
}
const sideWidth = computed(
  () =>
    (handleColumn.value ? SIDE_WIDTH.drag : 0) +
    (props.selectable ? selectColWidth.value : 0) +
    (props.expandable ? SIDE_WIDTH.expand : 0),
);
/** 種類を決めた表の幅（列の幅の合計。中身では変わらない）。 */
const tableStyle = computed(() => {
  if (!sized.value) return undefined;
  const total =
    sideWidth.value +
    cols.value.reduce((sum, c) => sum + colWidth(c), 0) +
    (hasActions.value ? actionsSlotWidth.value : 0);
  return { width: `${total}px` };
});
/** 表の上のボタンの並びの幅：表と同じ幅（入れ物より広い表は入れ物の幅）にして、右端を表の右端にそろえる。 */
const toolbarStyle = computed(() =>
  tableStyle.value ? { width: `min(100%, ${tableStyle.value.width})` } : undefined,
);
const stretchCols = computed(() => cols.value.filter((c) => !isFixedCol(c)));
function relayout(): void {
  if (!sized.value) return;
  const root = rootEl.value;
  const vp = viewportEl.value;
  if (!root || !vp) return;
  const scale = Number.parseFloat(getComputedStyle(root).getPropertyValue("--ar-font-scale")) || 1;
  const body = tableEl.value?.querySelector("tbody") ?? root;
  // 行がまだ無い時の操作の列の幅に使う、表の中のボタンの大きさ（デザインが表の中のボタンを大きくしている時はその大きさ）。
  const bodyStyle = getComputedStyle(body);
  controlSm.value =
    Number.parseFloat(bodyStyle.getPropertyValue("--ar-table-action-size")) ||
    Number.parseFloat(bodyStyle.getPropertyValue("--ar-size-control-sm")) ||
    0;
  const isNarrow = root.clientWidth < NARROW_WIDTH;
  if (scale !== fontScale.value || isNarrow !== narrow.value) {
    // 文字の大きさや詰めた幅が変わったら、ボタンの並びと見出しを測り直す。
    actionsContent.value = {};
    headMin.value = {};
    void nextTick(() => measureContentWidths());
  }
  fontScale.value = scale;
  narrow.value = isNarrow;
  const avail = root.clientWidth - (vp.offsetWidth - vp.clientWidth);
  const fixed =
    sideWidth.value +
    cols.value.filter(isFixedCol).reduce((sum, c) => sum + fixedColWidth(c), 0) +
    (hasActions.value ? actionsSlotWidth.value : 0);
  const data = stretchCols.value.reduce((sum, c) => sum + baseOf(c), 0);
  stretch.value = data > 0 ? Math.min(MAX_STRETCH, Math.max(1, (avail - fixed) / data)) : 1;
}
/** はみ出して「…」になったセルには、マウスを乗せた時に全文を出す（title）。 */
function showClippedText(event: MouseEvent): void {
  if (!(event.target instanceof Element)) return;
  const cell = event.target.closest<HTMLElement>("td,th");
  if (!cell || !tableEl.value?.contains(cell)) return;
  // 切れている要素（いちばん内側）の文字だけを出す（氏名の頭文字の丸などは入れない）。
  const clipped = [cell, ...Array.from(cell.querySelectorAll<HTMLElement>("*"))]
    .filter((el) => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).textOverflow === "ellipsis")
    .pop();
  const text = (clipped?.innerText ?? "").replace(/\s+/g, " ").trim();
  if (clipped && text) {
    cell.title = text;
    cell.dataset.clipTitle = "";
  } else if (cell.dataset.clipTitle !== undefined) {
    cell.removeAttribute("title");
    delete cell.dataset.clipTitle;
  }
}
let widthRo: ResizeObserver | null = null;
onMounted(() => {
  relayout();
  void nextTick(() => {
    measureContentWidths();
    measureScrollX();
  });
  if (typeof ResizeObserver !== "undefined" && rootEl.value) {
    let last = -1;
    widthRo = new ResizeObserver(() => {
      const w = rootEl.value?.clientWidth ?? 0;
      if (w === last) return;
      last = w;
      relayout();
    });
    widthRo.observe(rootEl.value);
  }
});
onBeforeUnmount(() => widthRo?.disconnect());
watch(
  () => cols.value.map((c) => `${c.key}:${c.kind ?? ""}:${c.width ?? ""}`).join(","),
  () => relayout(),
);
const colspan = computed(
  () =>
    cols.value.length +
    (props.selectable ? 1 : 0) +
    (props.expandable ? 1 : 0) +
    (hasActions.value ? 1 : 0) +
    (handleColumn.value ? 1 : 0),
);
</script>

<template>
  <div
    ref="rootEl"
    data-ar="table"
    data-part="root"
    :data-variant="variant"
    :data-fit="fit || undefined"
    :data-sized="sized || undefined"
    :data-input-rows="inputRows || editableTable || undefined"
    :data-density="density"
    :data-vertical-align="verticalAlign"
    :data-sticky-header="stickyHeader || undefined"
    :data-sortable="sortableRows || undefined"
    :data-scrolled-x="scrolledX"
  >
    <!-- 表の上のボタン（toolbar）。表が横いっぱいでないときも、表の右端にそろえる。 -->
    <div v-if="$slots.toolbar" data-part="toolbar" :style="toolbarStyle"><slot name="toolbar" /></div>
    <div ref="viewportEl" data-part="viewport" role="region" :aria-label="caption" tabindex="0" @scroll.passive="measureScrollX">
      <table ref="tableEl" data-part="table" :style="tableStyle" @mouseover="showClippedText">
        <caption data-ar-visually-hidden>
          {{
            caption
          }}
        </caption>
        <colgroup>
          <col v-if="handleColumn" data-col="drag" :style="sized ? { width: `${SIDE_WIDTH.drag}px` } : undefined" />
          <col v-if="selectable" data-col="select" :style="sized ? { width: `${selectColWidth}px` } : undefined" />
          <col v-if="expandable" data-col="expand" :style="sized ? { width: `${SIDE_WIDTH.expand}px` } : undefined" />
          <col
            v-for="c in cols"
            :key="c.key"
            :data-stretch="(sized && !isFixedCol(c)) || undefined"
            :style="colStyle(c)"
          />
          <col v-if="hasActions" data-col="actions" :style="actionsColWidth" />
        </colgroup>
        <thead data-part="head" :data-tiers="head.two ? 2 : head.tall ? 'closed' : undefined">
          <tr>
            <th v-if="handleColumn" data-part="header-cell" data-col="drag" scope="col" :rowspan="headSpan">
              <span data-ar-visually-hidden>{{ L.dragHandle }}</span>
            </th>
            <th
              v-if="selectable"
              data-part="header-cell"
              data-col="select"
              :data-sticky="anySticky ? 'start' : undefined"
              :data-sticky-key="anySticky ? '__select' : undefined"
              :style="stick('__select')"
              scope="col"
              :rowspan="headSpan"
            >
              <span v-if="selectHead === 'label'" data-part="select-text" aria-hidden="true">{{
                L.selectAllText ?? "全選択"
              }}</span>
              <span
                data-part="check"
                :data-state="allState === 'all' ? 'checked' : allState === 'some' ? 'indeterminate' : undefined"
              >
                <input
                  ref="headCheck"
                  data-part="select"
                  type="checkbox"
                  :checked="allState === 'all'"
                  :disabled="!rows.length"
                  :aria-label="L.selectAll"
                  @change="toggleAll"
                />
                <ArCheckbox
                  decorative
                  data-part="check-box"
                  :model-value="allState === 'all'"
                  :indeterminate="allState === 'some'"
                  :disabled="!rows.length"
                />
              </span>
            </th>
            <th
              v-if="expandable"
              data-part="header-cell"
              data-col="expand"
              :data-sticky="anySticky ? 'start' : undefined"
              :data-sticky-key="anySticky ? '__expand' : undefined"
              :style="stick('__expand')"
              scope="col"
              :rowspan="headSpan"
            />
            <template v-for="h in head.top" :key="h.key">
              <th
                v-if="h.kind === 'group'"
                data-part="header-cell"
                data-group-cell
                :data-edge-end="(!hasActions && cols[cols.length - 1]?.group === h.group.key) || undefined"
                scope="colgroup"
                :colspan="h.colspan"
                :data-collapsible="h.group.collapsible || undefined"
                :data-group-start="true"
                @click.self="h.group.collapsible && toggleGroups(h.group.key)"
              >
                <button
                  v-if="h.group.collapsible"
                  type="button"
                  data-part="group-toggle"
                  aria-expanded="true"
                  @click="toggleGroups(h.group.key)"
                >
                  <ArIcon v-if="groupToggle === 'menu'" name="menu" size="sm" /><ArIcon
                    v-else
                    line
                    name="cd"
                    size="sm"
                  />{{ h.group.title }}<span data-ar-visually-hidden>{{ h.group.openHint ?? "閉じる" }}</span>
                </button>
                <template v-else>{{ h.group.title }}</template>
              </th>
              <th
                v-else
                data-part="header-cell"
                scope="col"
                :rowspan="h.rowspan > 1 ? h.rowspan : undefined"
                :data-align="alignOf(h.col)"
                :data-wrap="h.col.wrap || undefined"
                :data-kind="h.col.kind"
                :data-col-key="h.col.key"
                :data-edge-end="(!hasActions && h.col === cols[cols.length - 1]) || undefined"
                :data-sticky="stickAttr(h.col)"
                :data-sticky-key="stickAttr(h.col) ? h.col.key : undefined"
                :data-sticky-edge="edgeAttr(h.col)"
                :style="[stickStyle(h.col), !sized && !fit && h.col.width ? { minWidth: `${h.col.width}px` } : undefined]"
                :aria-sort="ariaSort(h.col)"
                :data-person="h.col.avatar ? (h.col.sub ? 'with-sub' : 'single') : undefined"
                :data-total="h.col.total || undefined"
                :data-collapsed="h.collapsed ? true : undefined"
                @click.self="h.collapsed && toggleGroups(h.collapsed.key)"
              >
                <slot :name="`head-${h.col.key}`" :column="h.col">
                  <button
                    v-if="h.collapsed"
                    type="button"
                    data-part="group-toggle"
                    aria-expanded="false"
                    @click="toggleGroups(h.collapsed.key)"
                  >
                    <ArIcon v-if="groupToggle === 'menu'" name="menu" size="sm" /><ArIcon
                      v-else
                      line
                      name="cr"
                      size="sm"
                    />{{ h.col.title }}<span data-ar-visually-hidden>{{ h.collapsed.closedHint ?? "内訳" }}</span>
                  </button>
                  <button
                    v-else-if="h.col.toggles"
                    type="button"
                    data-part="group-toggle"
                    data-toggle="column"
                    :aria-expanded="togglesOpen(h.col)"
                    @click="toggleGroups(h.col.toggles)"
                  >
                    <ArIcon v-if="groupToggle === 'menu'" name="menu" size="sm" /><ArIcon
                      v-else
                      line
                      :name="togglesOpen(h.col) ? 'minus' : 'plus'"
                      size="sm"
                    />{{ h.col.title }}
                  </button>
                  <button
                    v-else-if="h.col.sortable"
                    type="button"
                    data-part="sort"
                    :data-order="orderOf(h.col)"
                    @click="cycleSort(h.col)"
                  >
                    <span>{{ h.col.title }}</span>
                    <svg
                      data-part="sort-icon"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <path data-dir="asc" data-shape="chevron" d="m8 9 4-4 4 4" />
                      <path data-dir="desc" data-shape="chevron" d="m8 15 4 4 4-4" />
                      <path data-dir="asc" data-shape="caret" d="M12 2.5 20 11H4Z" />
                      <path data-dir="desc" data-shape="caret" d="M12 21.5 4 13h16Z" />
                    </svg>
                  </button>
                  <span v-else-if="h.col.kind === 'actions'" data-ar-visually-hidden>{{ h.col.title }}</span>
                  <template v-else>{{ h.col.title }}</template>
                </slot>
              </th>
            </template>
            <th
              v-if="hasActions"
              data-part="header-cell"
              data-col="actions"
              data-col-key="__actions"
              data-edge-end
              data-align="end"
              scope="col"
              :rowspan="headSpan"
            >
              <span data-ar-visually-hidden>{{ L.actions }}</span>
            </th>
          </tr>
          <tr v-if="head.two" data-tier="2">
            <template v-for="h in head.bottom" :key="h.key">
              <th
                v-if="h.kind === 'col'"
                data-part="header-cell"
                scope="col"
                :data-align="alignOf(h.col)"
                :data-wrap="h.col.wrap || undefined"
                :data-total="h.col.total || undefined"
                :data-group-start="groupStart(h.col) || undefined"
                :data-kind="h.col.kind"
                :data-col-key="h.col.key"
                :data-edge-end="(!hasActions && h.col === cols[cols.length - 1]) || undefined"
                :aria-sort="ariaSort(h.col)"
              >
                <slot :name="`head-${h.col.key}`" :column="h.col">
                  <button
                    v-if="h.col.sortable"
                    type="button"
                    data-part="sort"
                    :data-order="orderOf(h.col)"
                    @click="cycleSort(h.col)"
                  >
                    <span>{{ h.col.title }}</span>
                    <svg
                      data-part="sort-icon"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <path data-dir="asc" data-shape="chevron" d="m8 9 4-4 4 4" />
                      <path data-dir="desc" data-shape="chevron" d="m8 15 4 4 4-4" />
                      <path data-dir="asc" data-shape="caret" d="M12 2.5 20 11H4Z" />
                      <path data-dir="desc" data-shape="caret" d="M12 21.5 4 13h16Z" />
                    </svg>
                  </button>
                  <template v-else>{{ h.col.title }}</template>
                </slot>
              </th>
            </template>
          </tr>
        </thead>
        <tbody v-if="$slots['before-rows']" data-part="before-rows">
          <tr>
            <td :colspan="colspan"><slot name="before-rows" /></td>
          </tr>
        </tbody>
        <tbody data-part="body">
          <!-- 表の中に追加の段（before-rows）があるときは、「データがありません」を重ねて出さない。 -->
          <tr v-if="!rows.length && !$slots['before-rows']">
            <td data-part="empty" :colspan="colspan">
              <slot name="empty"><ArEmpty :text="emptyText" :icon="emptyIcon" /></slot>
            </td>
          </tr>
          <template v-for="(row, i) in rows" :key="keyOf(row)">
            <tr
              v-if="isFull(row)"
              data-part="row"
              data-full
              :data-state="rowState(row)"
              :data-clickable="rowClickable || undefined"
              @click="emit('row-click', row, i)"
            >
              <td data-part="cell" data-full :colspan="colspan"><slot name="full-row" :row="row" :index="i" /></td>
            </tr>
            <tr
              v-for="j in isFull(row) ? 0 : anyLines ? lineCount(row) : 1"
              :key="j"
              data-part="row"
              :data-state="rowState(row)"
              :data-clickable="rowClickable || undefined"
              :data-line="anyLines ? j - 1 : undefined"
              :data-line-last="anyLines && j === lineCount(row) ? '' : undefined"
              :data-span-continue="(spanContinues.has(i) && (!anyLines || j === lineCount(row))) || undefined"
              :data-drop="
                dropAt?.key === keyOf(row) &&
                dragging !== keyOf(row) &&
                j === (dropAt.position === 'before' ? 1 : anyLines ? lineCount(row) : 1)
                  ? dropAt.position
                  : undefined
              "
              :draggable="sortableRows && armed === keyOf(row) ? 'true' : undefined"
              @click="emit('row-click', row, i)"
              @dragstart="onRowDragStart($event, row)"
              @dragover="onRowDragOver($event, row)"
              @drop="onRowDrop"
              @dragend="endDrag"
              @keydown="onRowKey($event, row)"
              @mouseenter="anyLines && (hoverKey = keyOf(row))"
              @mouseleave="anyLines && hoverKey === keyOf(row) && (hoverKey = null)"
            >
              <template v-if="j === 1">
                <td
                  v-if="handleColumn"
                  data-part="cell"
                  data-col="drag"
                  :rowspan="anyLines && lineCount(row) > 1 ? lineCount(row) : undefined"
                  @click.stop
                >
                  <button
                    type="button"
                    data-part="drag-handle"
                    :data-key="keyOf(row)"
                    :aria-label="L.dragHandle"
                    :disabled="anyEditing || !sortableRows || undefined"
                    :data-idle="!sortableRows || undefined"
                    @click.stop
                    @keydown="onHandleKey($event, i)"
                    @mousedown="armed = keyOf(row)"
                    @mouseup="dragging === null && (armed = null)"
                    @touchstart.passive="armed = keyOf(row)"
                  >
                    <ArIcon name="grip" size="sm" />
                  </button>
                </td>
                <td
                  v-if="selectable"
                  data-part="cell"
                  data-col="select"
                  :rowspan="anyLines && lineCount(row) > 1 ? lineCount(row) : undefined"
                  :data-sticky="anySticky ? 'start' : undefined"
                  :style="stick('__select')"
                  @click.stop
                >
                  <span data-part="check" :data-state="selectedSet.has(keyOf(row)) ? 'checked' : undefined">
                    <input
                      data-part="select"
                      type="checkbox"
                      :checked="selectedSet.has(keyOf(row))"
                      :aria-label="L.selectRow"
                      @change="toggleRow(row)"
                    />
                    <ArCheckbox decorative data-part="check-box" :model-value="selectedSet.has(keyOf(row))" />
                  </span>
                </td>
                <td
                  v-if="expandable"
                  data-part="cell"
                  data-col="expand"
                  :rowspan="anyLines && lineCount(row) > 1 ? lineCount(row) : undefined"
                  :data-sticky="anySticky ? 'start' : undefined"
                  :style="stick('__expand')"
                  @click.stop
                >
                  <button
                    type="button"
                    data-part="expand-toggle"
                    :aria-expanded="isOpen(row)"
                    :aria-label="isOpen(row) ? L.collapse : L.expand"
                    @click="toggleExpand(row)"
                  >
                    <ArIcon line name="cr" size="sm" />
                  </button>
                </td>
              </template>
              <template v-for="c in cols" :key="c.key">
                <td
                  v-if="(j === 1 || isLineCol(c)) && spanOf(row, c, i) > 0 && !isCovered(row, c)"
                  data-part="cell"
                  :rowspan="rowspanOf(row, c, i) > 1 ? rowspanOf(row, c, i) : undefined"
                  :colspan="colSpanOf(row, c) > 1 ? colSpanOf(row, c) : undefined"
                  :data-align="alignOf(c)"
                  :data-numeric="c.numeric || undefined"
                  :data-emphasis="c.emphasis"
                  :data-wrap="c.wrap || undefined"
                  :data-kind="c.kind"
                  :data-actions-key="c.kind === 'actions' ? c.key : undefined"
                  :data-blank="
                    (!canEdit(row, c) && isBlank(cellValue(row, c, lineOf(c, j - 1))) && (!isLineCol(c) || j === 1)) ||
                    undefined
                  "
                  :data-sticky="cellStick(row, c)"
                  :data-sticky-edge="cellStickEdge(row, c)"
                  :data-total="c.total || undefined"
                  :data-group-start="groupStart(c) || undefined"
                  :data-editing="canEdit(row, c) || undefined"
                  :data-line-cell="(anyLines && isLineCol(c)) || undefined"
                  :data-edge="cellEdge(row, c)"
                  :style="cellStickStyle(row, c)"
                >
                  <button
                    v-if="reorderable && !handleColumn && c === cols[0] && j === 1"
                    type="button"
                    data-part="drag-handle"
                    :data-key="keyOf(row)"
                    :aria-label="L.dragHandle"
                    :disabled="anyEditing || !sortableRows || undefined"
                    :data-idle="!sortableRows || undefined"
                    @click.stop
                    @keydown="onHandleKey($event, i)"
                    @mousedown="armed = keyOf(row)"
                    @mouseup="dragging === null && (armed = null)"
                    @touchstart.passive="armed = keyOf(row)"
                  >
                    <ArIcon name="grip" size="sm" />
                  </button>
                  <slot
                    :name="`cell-${c.key}`"
                    :row="row"
                    :value="cellValue(row, c, lineOf(c, j - 1))"
                    :index="i"
                    :line="lineOf(c, j - 1)"
                    :Default="defaultOf(row, c, lineOf(c, j - 1))"
                  >
                    <ArTableCellBody v-bind="bodyProps(row, c, i, lineOf(c, j - 1))" />
                  </slot>
                </td>
              </template>
              <!-- 編集中の行の［キャンセル］［確定］は右端に止める（表が横にはみ出しても、横に動かさずに押せるように）。 -->
              <td
                v-if="hasActions && j === 1"
                data-part="cell"
                data-col="actions"
                data-align="end"
                :data-sticky="isEditing(row) && !anyEnd ? 'end' : undefined"
                :data-sticky-edge="isEditing(row) && !anyEnd ? 'end' : undefined"
                :style="isEditing(row) && !anyEnd ? { right: '0px' } : undefined"
                :rowspan="anyLines && lineCount(row) > 1 ? lineCount(row) : undefined"
                @click.stop
              >
                <span v-if="isEditing(row)" data-part="actions" data-kind="edit">
                  <slot name="edit-actions" :row="row" :commit="() => commitRow(row)" :cancel="() => cancelRow(row)">
                    <ArButton tone="secondary" size="sm" icon="x" :label="L.cancel" @click="cancelRow(row)" />
                    <ArButton tone="primary" size="sm" icon="check" :label="L.commit" @click="commitRow(row)" />
                  </slot>
                </span>
                <span v-else data-part="actions"><slot name="actions" :row="row" :index="i" /></span>
              </td>
            </tr>
            <tr v-if="expandable && isOpen(row)" data-part="expanded-row">
              <td v-if="handleColumn" data-col="drag" />
              <td v-if="selectable" data-col="select" />
              <td :colspan="colspan - (selectable ? 1 : 0) - (handleColumn ? 1 : 0)">
                <slot name="expanded" :row="row" />
              </td>
            </tr>
          </template>
        </tbody>
        <tfoot v-if="footer" data-part="foot">
          <tr>
            <td v-if="handleColumn" data-part="cell" data-col="drag" />
            <td
              v-if="selectable"
              data-part="cell"
              data-col="select"
              :data-sticky="anySticky ? 'start' : undefined"
              :style="stick('__select')"
            />
            <td
              v-if="expandable"
              data-part="cell"
              data-col="expand"
              :data-sticky="anySticky ? 'start' : undefined"
              :style="stick('__expand')"
            />
            <td
              v-for="f in footCells"
              :key="f.col.key"
              data-part="cell"
              :colspan="f.span > 1 ? f.span : undefined"
              :data-align="f.align ?? alignOf(f.col)"
              :data-numeric="f.col.numeric || undefined"
              :data-sticky="stickAttr(f.col)"
              :data-sticky-edge="edgeAttr(f.col)"
              :data-total="f.col.total || undefined"
              :data-group-start="groupStart(f.col) || undefined"
              :style="stickStyle(f.col)"
            >
              <slot :name="`foot-${f.col.key}`" :value="f.raw">
                <template v-if="f.label !== undefined">
                  <small data-part="foot-label">{{ f.label }}</small>
                  <b data-part="foot-value">{{ f.value }}</b>
                </template>
                <template v-else>{{ f.value }}</template>
              </slot>
            </td>
            <td v-if="hasActions" data-part="cell" data-col="actions" />
          </tr>
        </tfoot>
      </table>
    </div>
    <!-- 横に続きがあるときだけ、隠れている側の端にほんのり影を出す（止めた列があればその列の内側の端）。出る・消えるはふわっと。 -->
    <div
      data-part="scroll-shade"
      data-side="start"
      aria-hidden="true"
      :data-on="(scrolledX === 'start' || scrolledX === 'both') || undefined"
      :style="{ top: `${viewportTop}px`, height: `${viewportH}px`, left: `${stickyStartW}px` }"
    />
    <div
      data-part="scroll-shade"
      data-side="end"
      aria-hidden="true"
      :data-on="(scrolledX === 'end' || scrolledX === 'both') || undefined"
      :style="{ top: `${viewportTop}px`, height: `${viewportH}px`, right: `${stickyEndW}px` }"
    />
    <div v-if="viewOptions || $slots.below" data-part="below">
      <ArViewOptions
        v-if="viewOptions"
        v-model="viewShown"
        v-model:order="viewOrderSetter"
        sortable
        :groups="viewGroups"
        :label="viewOptionsLabels.label ?? '表示内容'"
        :labels="{ all: viewOptionsLabels.all ?? 'すべて表示', close: viewOptionsLabels.close ?? '閉じる' }"
        :disabled="editing.length > 0"
      />
      <slot name="below" />
    </div>
    <span v-if="sortableRows" data-part="status" data-ar-visually-hidden aria-live="polite">{{ announce }}</span>
  </div>
</template>
