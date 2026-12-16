package acl_test

import (
	"errors"
	"maps"
	"slices"
	"strings"
	"testing"

	kitacl "github.com/davcs86/homelab-tenant-kit/go/acl"

	aclfiles "github.com/davcs86/happybabytracker/api/acl"
)

// TestRolesYAML pins the role model of the Phase 6 plan, Task B4 (OQ-13).
func TestRolesYAML(t *testing.T) {
	roles, err := kitacl.LoadRoles(aclfiles.FS, "roles.yaml")
	if err != nil {
		t.Fatal(err)
	}
	if got, want := slices.Sorted(maps.Keys(roles.Roles())), []string{"admin", "caregiver", "guardian", "parent"}; !slices.Equal(got, want) {
		t.Fatalf("roles %v, want %v", got, want)
	}
	for role, grantOnly := range map[string]bool{"admin": false, "parent": false, "guardian": true, "caregiver": true} {
		if roles.IsGrantOnly(role) != grantOnly {
			t.Errorf("%s: grant-only %v, want %v", role, !grantOnly, grantOnly)
		}
	}
	if err := roles.CheckRoles([]string{"admin", "parent"}); !errors.Is(err, kitacl.ErrRoleConflict) {
		t.Errorf("admin with parent: %v, want %v", err, kitacl.ErrRoleConflict)
	}
	if !roles.DeniesAsNotFound("kid") {
		t.Error("kid: deny_as_not_found is off")
	}
	for _, p := range roles.Roles()["admin"] {
		if strings.HasPrefix(p, "tenantkit_users:") {
			t.Errorf("admin holds %s", p)
		}
	}
}
