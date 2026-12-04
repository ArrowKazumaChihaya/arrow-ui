import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import ArTimeChart from "../src/components/ArTimeChart.vue";

// 年単位変形労働制の対象期間の枠を超えた残業（yearOver）
describe("ArTimeChart yearOver", () => {
  const rows = [
    {
      key: "2027-05-06",
      label: "5/6",
      bars: [
        { start: 540, end: 600, kind: "work" as const },
        { start: 600, end: 1020, kind: "yearOver" as const },
      ],
    },
  ];

  it("月のチャートでは残業の段に出て、凡例は月の法定外残業の次に並ぶ", () => {
    const wrapper = mount(ArTimeChart, { props: { mode: "month", rows, legend: true } });
    const bar = wrapper.find('[data-part="bar"][data-kind="yearOver"]');
    expect(bar.exists()).toBe(true);
    expect(bar.attributes("data-lane") ?? wrapper.find('[data-kind="yearOver"]').attributes("data-lane")).toBeDefined();
    const legend = wrapper.findAll('[data-part="legend-item"]').map((item) => item.text());
    expect(legend).toEqual(["通常勤務", "年の法定外残業"]);
  });

  it("名前を渡すとその名前で出る", () => {
    const wrapper = mount(ArTimeChart, {
      props: { mode: "month", rows, legend: true, labels: { kinds: { yearOver: "法定外残業(年)" } } },
    });
    expect(wrapper.findAll('[data-part="legend-item"]').map((item) => item.text())).toContain("法定外残業(年)");
  });
});
