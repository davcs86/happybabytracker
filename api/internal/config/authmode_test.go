package config

import (
	"go/ast"
	"go/parser"
	"go/token"
	"reflect"
	"strconv"
	"testing"
)

// kitAuthModeDefault is the default the kit-owned main.go gives AUTH_MODE (its settings struct's default tag).
func kitAuthModeDefault(t *testing.T) string {
	t.Helper()
	f, err := parser.ParseFile(token.NewFileSet(), "../../cmd/happybabytracker-api/main.go", nil, 0)
	if err != nil {
		t.Fatal(err)
	}
	var def string
	found := false
	ast.Inspect(f, func(n ast.Node) bool {
		field, ok := n.(*ast.Field)
		if !ok || field.Tag == nil {
			return true
		}
		tag, err := strconv.Unquote(field.Tag.Value)
		if err != nil || reflect.StructTag(tag).Get("env") != "AUTH_MODE" {
			return true
		}
		def, found = reflect.StructTag(tag).Lookup("default")
		return false
	})
	if !found {
		t.Fatal("main.go's settings give AUTH_MODE no default; this test must follow what serve does with it unset")
	}
	return def
}

// TestUnsetAuthModeIsTheKits: serve reads AUTH_MODE twice, in the kit's main.go (sign-in) and in Load (invite and
// reset redemption); unset, both must read the same mode.
func TestUnsetAuthModeIsTheKits(t *testing.T) {
	kit := kitAuthModeDefault(t)
	for _, val := range []string{"\x00unset", ""} {
		cfg, err := Load(env(map[string]string{"AUTH_MODE": val}))
		if err != nil || string(cfg.AuthMode) != kit {
			t.Errorf("AUTH_MODE %q: the tenant reads %q (%v), the kit's main.go %q", val, cfg.AuthMode, err, kit)
		}
	}
}
