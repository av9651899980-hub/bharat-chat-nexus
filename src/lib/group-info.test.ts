import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { canEditGroupInfo } from "./group-info";

describe("group information edit access", () => {
  it("allows admins to edit group information regardless of the member setting", () => {
    assert.equal(canEditGroupInfo(true, true), true);
    assert.equal(canEditGroupInfo(true, false), true);
  });

  it("allows non-admin members only when admins-only editing is turned off", () => {
    assert.equal(canEditGroupInfo(false, true), false);
    assert.equal(canEditGroupInfo(false, false), true);
  });
});