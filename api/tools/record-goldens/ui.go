package main

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
)

// uiFiles are the built UI's static files the goldens hold, as the Node adapter serves them from build/client.
var uiFiles = []string{"service-worker.js", "manifest.webmanifest"}

// swVersionRE is SvelteKit's build version in the service worker: kit.version.name defaults to the build's
// Date.now(), and the global's name is a hash of it. ui/e2e/pwa.spec.ts applies the same replacement.
var swVersionRE = regexp.MustCompile("globalThis\\.__sveltekit_[0-9a-z]+=\\{(.*?)version:`[0-9]+`\\}")

// normaliseServiceWorker replaces the build version and the global's name, once each, by placeholders.
func normaliseServiceWorker(b []byte) ([]byte, error) {
	if n := len(swVersionRE.FindAllIndex(b, -1)); n != 1 {
		return nil, fmt.Errorf("service-worker.js: %d build-version globals, want 1", n)
	}
	return swVersionRE.ReplaceAll(b, []byte("globalThis.__sveltekit_{{version_hash}}={${1}version:`{{version}}`}")), nil
}

// recordUI runs `pnpm build` in ui and copies each of uiFiles into dir/ui; the service worker is normalised.
func recordUI(dir, ui string) error {
	cmd := exec.Command("pnpm", "build")
	cmd.Dir = ui
	if out, err := cmd.CombinedOutput(); err != nil {
		return fmt.Errorf("pnpm build: %w\n%s", err, out)
	}
	if err := os.MkdirAll(filepath.Join(dir, "ui"), 0o755); err != nil {
		return err
	}
	for _, f := range uiFiles {
		b, err := os.ReadFile(filepath.Join(ui, "build", "client", f))
		if err != nil {
			return err
		}
		if f == "service-worker.js" {
			if b, err = normaliseServiceWorker(b); err != nil {
				return err
			}
		}
		if err := os.WriteFile(filepath.Join(dir, "ui", f), b, 0o644); err != nil {
			return err
		}
	}
	return nil
}

// toolVersions names the Node and pnpm that built the UI, for SOURCE.
func toolVersions() (string, error) {
	var out []string
	for _, c := range [][]string{{"node", "--version"}, {"pnpm", "--version"}} {
		b, err := exec.Command(c[0], c[1:]...).Output()
		if err != nil {
			return "", fmt.Errorf("%s --version: %w", c[0], err)
		}
		out = append(out, c[0]+" "+strings.TrimSpace(string(b)))
	}
	return strings.Join(out, ", "), nil
}
