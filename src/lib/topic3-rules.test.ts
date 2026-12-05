import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { canDelegatePermission, canManageGroupMember, OWNER_PROTOCOLS } from "./topic3-rules";

describe("Topic 3 authorization", () => {
  it("preserves Owner authority for every permission", () => {
    assert.equal(canDelegatePermission(true, [], "manage_permissions"), true);
  });
  it("prevents staff granting powers they do not hold", () => {
    assert.equal(canDelegatePermission(false, ["view_reports"], "delete_group"), false);
    assert.equal(canDelegatePermission(false, ["view_reports"], "view_reports"), true);
  });
  it("prevents staff delegating permission administration", () => {
    assert.equal(canDelegatePermission(false, ["manage_permissions"], "manage_permissions"), false);
  });
  it("protects group creator and actor from member-management actions", () => {
    assert.equal(canManageGroupMember("creator", "creator", "admin", true), false);
    assert.equal(canManageGroupMember("creator", "admin", "admin", true), false);
    assert.equal(canManageGroupMember("creator", "member", "admin", true), true);
    assert.equal(canManageGroupMember("creator", "member", "user", false), false);
  });
  it("limits emergency switches to the requested four supported protocols", () => {
    assert.deepEqual(OWNER_PROTOCOLS, ["lockdown", "registration_freeze", "mute_groups", "broadcast_freeze"]);
  });
});