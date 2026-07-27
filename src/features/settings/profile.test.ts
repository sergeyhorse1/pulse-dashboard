import { describe, expect, it } from "vitest";

import { NAME_MAX, profileSchema } from "./profile";

// Общая схема формы = клиентский резолвер (@hookform/resolvers) И серверная
// проверка. Тестируем её напрямую: то, что здесь красное, красное и на клиенте,
// и на сервере (одна схема на оба рубежа).
describe("profileSchema", () => {
  it("отбивает пустое имя", () => {
    expect(profileSchema.safeParse({ name: "" }).success).toBe(false);
  });

  it("отбивает имя из одних пробелов (после trim пусто)", () => {
    expect(profileSchema.safeParse({ name: "   " }).success).toBe(false);
  });

  it("отбивает имя длиннее лимита", () => {
    const long = "a".repeat(NAME_MAX + 1);
    expect(profileSchema.safeParse({ name: long }).success).toBe(false);
  });

  it("принимает валидное имя и тримит его", () => {
    const res = profileSchema.safeParse({ name: "  Ada Lovelace  " });
    expect(res.success).toBe(true);
    if (res.success) expect(res.data.name).toBe("Ada Lovelace");
  });

  it("принимает имя ровно на границе лимита", () => {
    const exact = "a".repeat(NAME_MAX);
    expect(profileSchema.safeParse({ name: exact }).success).toBe(true);
  });
});
