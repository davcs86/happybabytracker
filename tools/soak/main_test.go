package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestCommittedMixPlaysEveryClass(t *testing.T) {
	mix, err := readMix("mix.txt")
	if err != nil {
		t.Fatal(err)
	}
	played := map[string]bool{}
	for _, e := range mix {
		played[e.name] = true
	}
	for name := range classes {
		if !played[name] {
			t.Errorf("mix.txt leaves out %s", name)
		}
	}
	for _, role := range []string{"parent", "admin"} {
		found := false
		for _, e := range mix {
			found = found || e.role == role
		}
		if !found {
			t.Errorf("mix.txt plays nothing as role:%s", role)
		}
	}
}

func TestMixRefusals(t *testing.T) {
	every := ""
	for _, name := range sortedKeys(classes) {
		as := "none"
		if classes[name].as == "role" {
			as = "role:" + classes[name].roles[0]
		}
		every += name + " 1 " + as + "\n"
	}
	for name, mix := range map[string]string{
		"unknown class":     every + "no-such-class 1 none\n",
		"listed twice":      every + "health 1 none\n",
		"class left out":    strings.Join(strings.Split(every, "\n")[1:], "\n"),
		"weight zero":       strings.Replace(every, "health 1", "health 0", 1),
		"role not allowed":  strings.Replace(every, "admin-parents 1 role:admin", "admin-parents 1 role:parent", 1),
		"role where none":   strings.Replace(every, "health 1 none", "health 1 role:parent", 1),
		"none where a role": strings.Replace(every, "export 1 role:parent", "export 1 none", 1),
		"too few fields":    every + "health 1\n",
	} {
		path := filepath.Join(t.TempDir(), "mix.txt")
		if err := os.WriteFile(path, []byte(mix), 0o600); err != nil {
			t.Fatal(err)
		}
		if _, err := readMix(path); err == nil {
			t.Errorf("%s: the mix was accepted", name)
		}
	}
	path := filepath.Join(t.TempDir(), "mix.txt")
	if err := os.WriteFile(path, []byte(every), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := readMix(path); err != nil {
		t.Errorf("a mix of every class once: %v", err)
	}
}

func TestUsersNeedTwoParentsAndTheAdmin(t *testing.T) {
	for name, users := range map[string]string{
		"one parent":    "parent p1 s1\nadmin a sa\n",
		"no admin":      "parent p1 s1\nparent p2 s2\n",
		"unknown role":  "parent p1 s1\nparent p2 s2\nadmin a sa\nguardian g sg\n",
		"bad line":      "parent p1\nparent p2 s2\nadmin a sa\n",
		"same username": "parent p1 s1\nparent p1 s2\nadmin a sa\n",
	} {
		path := filepath.Join(t.TempDir(), "users")
		if err := os.WriteFile(path, []byte(users), 0o600); err != nil {
			t.Fatal(err)
		}
		if _, err := readUsers(path); err == nil {
			t.Errorf("%s: the users were accepted", name)
		}
	}
	path := filepath.Join(t.TempDir(), "users")
	if err := os.WriteFile(path, []byte("parent p1 s1\nparent p2 s2\nadmin a sa\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	byRole, err := readUsers(path)
	if err != nil {
		t.Fatal(err)
	}
	if len(byRole["parent"]) != 2 || len(byRole["admin"]) != 1 {
		t.Errorf("got %d parents and %d admins, want 2 and 1", len(byRole["parent"]), len(byRole["admin"]))
	}
}

func TestVAPIDKeyIsAScalar(t *testing.T) {
	k, err := vapidKey()
	if err != nil {
		t.Fatal(err)
	}
	if len(k) != 43 || strings.Trim(k, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_") != "" {
		t.Errorf("not 43 base64url characters: %d", len(k))
	}
}
