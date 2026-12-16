// Package golden is the format of the recorded goldens and the in-process harness that records and replays them.
package golden

import (
	"bytes"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"
)

// T0 is the clock every golden is recorded and replayed at; every fixture is written before it.
var T0 = time.Date(2026, 12, 2, 18, 0, 0, 0, time.UTC)

const (
	// Origin is PUBLIC_ORIGIN for the recordings: the .ics UID and URL carry it.
	Origin = "https://hbt.example.test"
	// InternalToken is INTERNAL_API_TOKEN for the recordings: a test value.
	InternalToken = "record-goldens-internal-token-not-a-secret"
	// Issuer is the OIDC issuer of every fixture SSO identity.
	Issuer = "https://auth.legacy.example"
	// FixturePassword is every fixture local password: a test value.
	FixturePassword = "legacy-fixture-password-not-a-secret"
)

// SessionToken is the plain token of username's fixture session (testdata/legacy/README.md).
func SessionToken(username string) string { return "legacy-fixture-session-" + username }

// Golden is one recorded request: the fixture it runs on, the fixture user it runs as, and what came back. The body
// is the sibling file BodyFile, byte for byte.
type Golden struct {
	Fixture  string   `json:"fixture"`
	As       string   `json:"as"`
	Request  Request  `json:"request"`
	Response Response `json:"response"`
	BodyFile string   `json:"body_file"`
}

type Request struct {
	Method string          `json:"method"`
	Path   string          `json:"path"`
	Body   json.RawMessage `json:"body,omitempty"`
}

// Response holds the status and every header, names lower-cased; json sorts the names.
type Response struct {
	Status  int               `json:"status"`
	Headers map[string]string `json:"headers"`
}

// Families are the golden directories the harness records and replays, each holding <case>.json and its body file.
var Families = []string{"ics", "pdf"}

// Marshal is the golden file's bytes: indented JSON and a final newline.
func Marshal(g *Golden) ([]byte, error) {
	var b bytes.Buffer
	enc := json.NewEncoder(&b)
	enc.SetEscapeHTML(false)
	enc.SetIndent("", "  ")
	if err := enc.Encode(g); err != nil {
		return nil, err
	}
	return b.Bytes(), nil
}

func Read(path string) (*Golden, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var g Golden
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&g); err != nil {
		return nil, fmt.Errorf("%s: %w", path, err)
	}
	return &g, nil
}

// Files lists dir/family/*.json in name order.
func Files(dir, family string) ([]string, error) {
	files, err := filepath.Glob(filepath.Join(dir, family, "*.json"))
	sort.Strings(files)
	return files, err
}

var uuidRE = regexp.MustCompile(`[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}`)

// NormaliseIDs replaces each distinct UUID in b by <uuid:n>, numbered by first appearance. Fixture ids are UUIDv7,
// whose first 48 bits are the wall clock when the fixture was written, so two recordings differ only there.
func NormaliseIDs(b []byte) []byte {
	seen := map[string]string{}
	return uuidRE.ReplaceAllFunc(b, func(id []byte) []byte {
		n, ok := seen[string(id)]
		if !ok {
			n = "<uuid:" + strconv.Itoa(len(seen)+1) + ">"
			seen[string(id)] = n
		}
		return []byte(n)
	})
}

// HasID reports whether s holds a UUID.
func HasID(s string) bool { return uuidRE.MatchString(s) }

// FirstDifference names the first differing line of two texts.
func FirstDifference(got, want []byte) string {
	g, w := strings.Split(string(got), "\n"), strings.Split(string(want), "\n")
	for i := 0; i < len(g) || i < len(w); i++ {
		var a, b string
		if i < len(g) {
			a = g[i]
		}
		if i < len(w) {
			b = w[i]
		}
		if a != b {
			return "line " + strconv.Itoa(i+1) + "\n got: " + clip(a) + "\nwant: " + clip(b)
		}
	}
	return "lengths differ"
}

func clip(s string) string {
	if len(s) > 300 {
		return s[:300] + "…"
	}
	return s
}

// swVersionRE is SvelteKit's build version in the service worker: kit.version.name defaults to the build's
// Date.now(), and the global's name is a hash of it. ui/e2e/pwa.spec.ts applies the same replacement.
var swVersionRE = regexp.MustCompile("globalThis\\.__sveltekit_[0-9a-z]+=\\{(.*?)version:`[0-9]+`\\}")

// NormaliseServiceWorker replaces the build version and the global's name, once each, by placeholders, as the
// service-worker golden holds them.
func NormaliseServiceWorker(b []byte) ([]byte, error) {
	if n := len(swVersionRE.FindAllIndex(b, -1)); n != 1 {
		return nil, fmt.Errorf("service-worker.js: %d build-version globals, want 1", n)
	}
	return swVersionRE.ReplaceAll(b, []byte("globalThis.__sveltekit_{{version_hash}}={${1}version:`{{version}}`}")), nil
}
