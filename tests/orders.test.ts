import { it, expect } from "vitest";
import {
  assigned,
  canTick,
  cents,
  closed,
  findOrders,
  type OrderRow,
} from "../src/data/orders";
it("allows all selected colleagues to complete a shared task and keeps older assignments", () => {
  const task = { label: "Hemel", done: false, assignee: "a" };
  expect(assigned(task)).toEqual(["a"]);
  expect(canTick(task, "b")).toBe(false);
  const shared = { ...task, assignees: ["a", "b"] };
  expect(canTick(shared, "a")).toBe(true);
  expect(canTick(shared, "b")).toBe(true);
  expect(canTick(shared, "c")).toBe(false);
  expect(canTick({ ...task, assignees: [] }, "c")).toBe(true);
});
const row: OrderRow = {
  id: "test",
  number: "LC-2026-001",
  title: "Sterrenhemel",
  status: "working",
  owner: "Test",
  due: null,
  customer: "Voorbeeld",
  car: "Mazda 3 AB-12-CD",
  customer_id: "a",
  vehicle_id: "v",
  planned_minutes: 210,
  actual: 90,
};
it("finds active work by order number or plate without punctuation", () => {
  const data = [row, { ...row, number: "other", status: "done" as const }];
  for (const query of [
    "lc2026001",
    "AB12CD",
    "voorBeeld",
    "ster",
    "Mazda3",
    "test",
  ])
    expect(findOrders(data, query, "open")).toEqual([row]);
  expect(findOrders(data, "", "done")).toHaveLength(1);
  expect(findOrders(data, "", "all")).toHaveLength(2);
  expect(closed("cancelled")).toBe(true);
  expect(closed("waiting")).toBe(false);
});
it("stores money in cents and preserves unknown costs", () => {
  expect(cents("19,99")).toBe(1999);
  expect(cents(" 0.1 ")).toBe(10);
  expect(cents("0")).toBe(0);
  expect(cents("")).toBeNull();
  for (const bad of ["-1", "12.257", "12345678", "1e4", "a"])
    expect(() => cents(bad)).toThrow();
});
