import { describe, expect, it } from "vitest";
import { describeRewardIssues, readRewardForm } from "./reward-form-data";

function form(entries: [string, string][]): FormData {
  const data = new FormData();
  for (const [name, value] of entries) data.append(name, value);
  return data;
}

describe("readRewardForm", () => {
  it("reads the fields and both locks", () => {
    const { input, values } = readRewardForm(
      form([
        ["name", "Sorvete"],
        ["icon", "gift"],
        ["priceXp", "90"],
        ["minStudyMinutes", "30"],
        ["weekdays", "6"],
        ["weekdays", "0"],
      ]),
    );

    expect(input).toEqual({
      name: "Sorvete",
      icon: "gift",
      priceXp: 90,
      minStudyMinutesToday: 30,
      allowedWeekdays: [6, 0],
    });
    expect(values.weekdays).toEqual([6, 0]);
  });

  it("treats blank locks as none", () => {
    const { input } = readRewardForm(
      form([
        ["name", "A"],
        ["icon", "tv"],
        ["priceXp", "5"],
        ["minStudyMinutes", " "],
      ]),
    );

    expect(input.minStudyMinutesToday).toBeNull();
    expect(input.allowedWeekdays).toBeNull();
  });

  it.each(["1.5", "-3", "abc", "1e3", "0x10", ""])(
    "turns %j into a number the application layer refuses",
    (price) => {
      const { input } = readRewardForm(form([["priceXp", price]]));

      expect(Number.isNaN(input.priceXp)).toBe(true);
    },
  );

  it("keeps an invalid weekday so it is refused, not dropped", () => {
    const { input } = readRewardForm(form([["weekdays", "9"]]));

    expect(input.allowedWeekdays).toEqual([9]);
  });
});

describe("describeRewardIssues", () => {
  it("explains each wrong field in pt-BR", () => {
    expect(describeRewardIssues(["name_required", "price_invalid"])).toEqual({
      name: "Dê um nome à recompensa.",
      price: "Informe um preço em XP, número inteiro de 1 a 1.000.000.",
    });
  });
});
