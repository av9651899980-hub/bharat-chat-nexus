import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { EDITABLE_STAFF_ROLES } from "./permission-scope";

describe("owner permission hierarchy", () => {
  it("keeps the owner outside the editable role matrix", () => {
    assert.deepEqual(EDITABLE_STAFF_ROLES, ["manager", "admin", "helper", "viewer"]);
    assert.equal((EDITABLE_STAFF_ROLES as readonly string[]).includes("owner"), false);
  });
});