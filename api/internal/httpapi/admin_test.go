package httpapi

import (
	"net/http"
	"strings"
	"testing"

	"github.com/davcs86/happybabytracker/api/internal/config"
)

const origin = "https://example.test"

// setMode switches the kit's AUTH_MODE and rebuilds its handler.
func (k *kit) setMode(m config.AuthMode) {
	k.t.Helper()
	k.Cfg.AuthMode = m
	k.Handler = NewHandler(k.deps())
}

func tokenOf(t *testing.T, link, kind string) string {
	t.Helper()
	prefix := origin + "/" + kind + "/"
	if !strings.HasPrefix(link, prefix) || len(link) != len(prefix)+43 {
		t.Fatalf("link %q is not %s<43 characters>", link, prefix)
	}
	return strings.TrimPrefix(link, prefix)
}

// createParent has the admin create the parent and returns the parent's id and invite token.
func (k *kit) createParent(admin, username string) (id, token string) {
	k.t.Helper()
	rec := k.do(http.MethodPost, "/v1/admin/parents", admin, map[string]string{"username": username, "display_name": "Name of " + username})
	if rec.Code != http.StatusCreated {
		k.t.Fatalf("create %s: %d %q", username, rec.Code, rec.Body.String())
	}
	m := bodyMap(k.t, rec)
	return m["parent"].(map[string]any)["id"].(string), tokenOf(k.t, m["invite_url"].(string), "invite")
}
