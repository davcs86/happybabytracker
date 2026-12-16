// Command soak is the CI soak's load client (plan 6 Task B12, OQ-10 (b); migration spec §7.3). It shares the serving
// API container's network namespace with the UI (docker run --network container:<api>), so it reaches only
// 127.0.0.1, and plays the committed synthetic mix (mix.txt) as two synthetic parents and the admin, then prints what
// happened by request class. It is standard library only, so scripts/soak.sh builds it with no module download.
//
//	soak -mix <file> -users <file> [-duration 3m] [-rate 4] [-workers 4]
//	soak vapid-key
//
// The environment holds INTERNAL_API_TOKEN and OIDC_ISSUER, the API's dummy token and issuer. -users lists "<role>
// <username> <subject>" a line: the admin the import carried, and the parents the client first enrols as production
// does (the admin's CreateParent, then the invite redeemed through RedeemInviteSSO with dummy claims); each then signs
// in through the kit's CreateOIDCSession with the internal token and its role's group.
// vapid-key prints a fresh P-256 scalar in unpadded base64url, the API's dummy VAPID_PRIVATE_KEY. It prints counts,
// rates and enumerated outcomes only: never a token, session, username or kid name.
package main

import (
	"bytes"
	"context"
	"crypto/ecdh"
	"crypto/rand"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"math/big"
	"net/http"
	"os"
	"os/signal"
	"slices"
	"strings"
	"sync"
	"syscall"
	"time"
)

const (
	apiURL      = "http://127.0.0.1:9210"
	uiURL       = "http://127.0.0.1:9212"
	groupPrefix = "happybabytracker-"
	service     = "happybabytracker.v1.HappybabytrackerService/"
	sessions    = "tenantkit.identity.v1.SessionService/"
)

// Outcomes: ok is the answer the class expects; limited is a limit the API applied (an export already rendering, a
// kid's medication cap), which fails nothing; anything else is an error, by enumerated kind.
const (
	ok      = "ok"
	limited = "limited"
)

// class is one request class of the mix: as is "role" (played as a synthetic user of one of roles) or "none".
type class struct {
	as    string
	roles []string
	run   func(c *client, u *user) (string, error)
}

var classes = map[string]class{
	"sign-in":           {"role", []string{"parent", "admin"}, (*client).signInOut},
	"kid-create":        {"role", []string{"parent"}, (*client).kidCreate},
	"tracker-write":     {"role", []string{"parent"}, (*client).trackerWrite},
	"timeline-read":     {"role", []string{"parent"}, (*client).timelineRead},
	"export":            {"role", []string{"parent"}, (*client).export},
	"reminder-arm":      {"role", []string{"parent"}, (*client).reminderArm},
	"admin-parents":     {"role", []string{"admin"}, (*client).adminParents},
	"parent-enrol":      {"role", []string{"admin"}, (*client).parentEnrol},
	"admin-kid-refused": {"role", []string{"admin"}, (*client).adminKidRefused},
	"health":            {"none", nil, (*client).health},
	"ui-pages":          {"none", nil, (*client).uiPages},
}

type entry struct {
	name   string
	weight int
	role   string
}

type user struct {
	role, username, subject string
	mu                      sync.Mutex
	session                 string
	device                  string
}

type client struct {
	http    *http.Client
	token   string
	issuer  string
	byRole  map[string][]*user
	kidsMu  sync.Mutex
	kids    map[string][]string // by username: the kids the soak gave the user a grant on
	export1 sync.Mutex          // the API renders one export at a time (MaxConcurrentExports)
	statsMu sync.Mutex
	stats   map[string]*tally
}

type tally struct {
	n, ok, limited int
	errors         map[string]int
	ms             []int64
}

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, "soak:", err)
		os.Exit(1)
	}
}

func run() error {
	if len(os.Args) == 2 && os.Args[1] == "vapid-key" {
		k, err := vapidKey()
		if err != nil {
			return err
		}
		fmt.Println(k)
		return nil
	}
	mixFile := flag.String("mix", "", "the committed mix")
	usersFile := flag.String("users", "", `the synthetic parents and the admin, "<role> <username> <subject>" a line`)
	duration := flag.Duration("duration", 3*time.Minute, "how long to play the mix")
	rate := flag.Float64("rate", 4, "requests a second, all classes together")
	workers := flag.Int("workers", 4, "requests in flight at most")
	flag.Parse()
	if *mixFile == "" || *usersFile == "" || *rate <= 0 || *workers < 1 {
		return errors.New("usage: soak -mix <file> -users <file> [-duration d] [-rate r] [-workers n]")
	}
	mix, err := readMix(*mixFile)
	if err != nil {
		return err
	}
	byRole, err := readUsers(*usersFile)
	if err != nil {
		return err
	}
	// No proxy: the client reaches 127.0.0.1 only, and follows no redirect.
	c := &client{http: &http.Client{Timeout: 60 * time.Second, Transport: &http.Transport{Proxy: nil},
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }},
		token: os.Getenv("INTERNAL_API_TOKEN"), issuer: os.Getenv("OIDC_ISSUER"), byRole: byRole,
		kids: map[string][]string{}, stats: map[string]*tally{}}
	if c.token == "" || c.issuer == "" {
		return errors.New("INTERNAL_API_TOKEN and OIDC_ISSUER are required")
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	// The API imports nothing more (the marker is present) and the UI starts in seconds; both are given two minutes.
	for _, base := range []string{apiURL, uiURL} {
		if err := c.ready(ctx, base, 2*time.Minute); err != nil {
			return err
		}
	}
	// The admin enrols the parents through their invites, then every user signs in once before the mix, so a refusal
	// there stops the soak at once.
	admin := c.byRole["admin"][0]
	for _, u := range c.byRole["parent"] {
		if outcome, err := c.enrol(admin, u.username, u.subject); err != nil || outcome != ok {
			return fmt.Errorf("a synthetic parent could not be enrolled: %s %v", outcome, err)
		}
	}
	for _, role := range sortedKeys(c.byRole) {
		for _, u := range c.byRole[role] {
			if _, err := c.session(u, true); err != nil {
				return fmt.Errorf("a synthetic user of role %s could not sign in: %w", role, err)
			}
		}
	}
	// Each parent creates a kid and grants it to the other, and the first arms a reminder: the classes the mix needs
	// a kid for have one from the start, and the reminder is due by the API's next tick.
	for _, u := range c.byRole["parent"] {
		c.play(entry{name: "kid-create", role: "parent"}, u)
	}
	c.play(entry{name: "reminder-arm", role: "parent"}, c.byRole["parent"][0])
	fmt.Printf("soak: %d mix lines, %d synthetic users, %.1f requests/s for %s\n", len(mix), c.users(), *rate, *duration)

	total := 0
	for _, e := range mix {
		total += e.weight
	}
	jobs := make(chan entry)
	var wg sync.WaitGroup
	for range *workers {
		wg.Go(func() {
			for e := range jobs {
				c.play(e, nil)
			}
		})
	}
	began := time.Now()
	end := began.Add(*duration)
	tick := time.NewTicker(time.Duration(float64(time.Second) / *rate))
	report := time.NewTicker(time.Minute)
	defer tick.Stop()
	defer report.Stop()
	// Weighted round robin over a shuffled deck, so every class is played in proportion, from the first minute.
	var deck []entry
	skipped := 0
loop:
	for time.Now().Before(end) {
		select {
		case <-ctx.Done():
			break loop
		case <-report.C:
			c.progress(time.Since(began))
		case <-tick.C:
			if len(deck) == 0 {
				deck = shuffle(mix, total)
			}
			select {
			case jobs <- deck[0]:
				deck = deck[1:]
			default:
				skipped++ // every worker busy: the API is slower than the rate
			}
		}
	}
	close(jobs)
	wg.Wait()
	return c.summary(time.Since(began), skipped)
}

func shuffle(mix []entry, total int) []entry {
	deck := make([]entry, 0, total)
	for _, e := range mix {
		for range e.weight {
			deck = append(deck, e)
		}
	}
	for i := len(deck) - 1; i > 0; i-- {
		j := randInt(i + 1)
		deck[i], deck[j] = deck[j], deck[i]
	}
	return deck
}

// readMix reads "<class> <weight> <as>" lines; as is role:<role> or none. A class is listed once per role it is
// played as, and every class at least once, so a mix that leaves one out is refused rather than soaking less.
func readMix(path string) ([]entry, error) {
	b, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var mix []entry
	seen := map[string]bool{}
	for n, line := range strings.Split(string(b), "\n") {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		f := strings.Fields(line)
		var w int
		if len(f) != 3 || func() bool { _, err := fmt.Sscan(f[1], &w); return err != nil }() || w < 1 {
			return nil, fmt.Errorf("mix line %d: want <class> <weight ≥ 1> <as>", n+1)
		}
		cl, known := classes[f[0]]
		if !known || seen[f[0]+" "+f[2]] {
			return nil, fmt.Errorf("mix line %d: %q is not a class, or is listed twice as %s", n+1, f[0], f[2])
		}
		e := entry{name: f[0], weight: w}
		switch role := strings.TrimPrefix(f[2], "role:"); {
		case cl.as == "role" && strings.HasPrefix(f[2], "role:") && slices.Contains(cl.roles, role):
			e.role = role
		case cl.as == "none" && f[2] == "none":
		default:
			want := "none"
			if cl.as == "role" {
				want = "role:" + strings.Join(cl.roles, " or role:")
			}
			return nil, fmt.Errorf("mix line %d: %s is played as %s, not %s", n+1, f[0], want, f[2])
		}
		seen[f[0]+" "+f[2]] = true
		seen[f[0]] = true
		mix = append(mix, e)
	}
	for _, name := range sortedKeys(classes) {
		if !seen[name] {
			return nil, fmt.Errorf("the mix leaves out the class %s; every class is played", name)
		}
	}
	return mix, nil
}

// readUsers reads "<role> <username> <subject>" lines: at least two parents, for grants, and the admin.
func readUsers(path string) (map[string][]*user, error) {
	b, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	byRole := map[string][]*user{}
	names := map[string]bool{}
	for n, line := range strings.Split(strings.TrimSpace(string(b)), "\n") {
		f := strings.Fields(line)
		if len(f) != 3 || (f[0] != "parent" && f[0] != "admin") || names[f[1]] {
			return nil, fmt.Errorf("users line %d: want <parent|admin> <username> <subject>, each username once", n+1)
		}
		names[f[1]] = true
		byRole[f[0]] = append(byRole[f[0]], &user{role: f[0], username: f[1], subject: f[2]})
	}
	if len(byRole["parent"]) < 2 || len(byRole["admin"]) < 1 {
		return nil, errors.New("users: want at least two parents and the admin")
	}
	return byRole, nil
}

func sortedKeys[V any](m map[string]V) []string {
	keys := make([]string, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	slices.Sort(keys)
	return keys
}

func (c *client) users() int {
	n := 0
	for _, us := range c.byRole {
		n += len(us)
	}
	return n
}

// play runs one request of class e, as u or else a user of e's role picked at random, and tallies its outcome.
func (c *client) play(e entry, u *user) {
	if u == nil && e.role != "" {
		u = pick(c.byRole[e.role])
	}
	began := time.Now()
	outcome, err := classes[e.name].run(c, u)
	if err != nil {
		outcome = "transport_error"
	}
	c.statsMu.Lock()
	defer c.statsMu.Unlock()
	t := c.stats[e.name]
	if t == nil {
		t = &tally{errors: map[string]int{}}
		c.stats[e.name] = t
	}
	t.n++
	switch outcome {
	case ok:
		t.ok++
		t.ms = append(t.ms, time.Since(began).Milliseconds())
	case limited:
		t.limited++
	default:
		t.errors[outcome]++
	}
}

func (c *client) progress(elapsed time.Duration) {
	c.statsMu.Lock()
	defer c.statsMu.Unlock()
	n, errs := 0, 0
	for _, t := range c.stats {
		n += t.n
		for _, e := range t.errors {
			errs += e
		}
	}
	fmt.Printf("soak: %s: %d requests, %d errors\n", elapsed.Round(time.Second), n, errs)
}

// summary prints a line per class and the error count, and fails on any error or on a class without one expected
// answer.
func (c *client) summary(elapsed time.Duration, skipped int) error {
	c.statsMu.Lock()
	defer c.statsMu.Unlock()
	n, errs := 0, 0
	var failed []string
	fmt.Printf("%-18s %8s %8s %8s %8s %8s %8s\n", "class", "requests", "ok", "limited", "errors", "p50_ms", "p95_ms")
	for _, name := range sortedKeys(classes) {
		t := c.stats[name]
		if t == nil {
			t = &tally{errors: map[string]int{}}
		}
		e := 0
		for _, v := range t.errors {
			e += v
		}
		slices.Sort(t.ms)
		fmt.Printf("%-18s %8d %8d %8d %8d %8d %8d\n", name, t.n, t.ok, t.limited, e, pct(t.ms, 50), pct(t.ms, 95))
		for _, kind := range sortedKeys(t.errors) {
			fmt.Printf("  error %s: %d\n", kind, t.errors[kind])
		}
		n += t.n
		errs += e
		if t.ok == 0 {
			failed = append(failed, name)
		}
	}
	fmt.Printf("soak: %d requests in %s (%.2f/s), %d ticks skipped with every worker busy\n", n,
		elapsed.Round(time.Second), float64(n)/elapsed.Seconds(), skipped)
	fmt.Printf("soak: errors=%d\n", errs)
	if errs > 0 || len(failed) > 0 {
		return fmt.Errorf("%d errors; classes with no expected answer: %v", errs, failed)
	}
	return nil
}

func pct(ms []int64, p int) int64 {
	if len(ms) == 0 {
		return 0
	}
	return ms[(len(ms)-1)*p/100]
}

func randInt(n int) int {
	v, err := rand.Int(rand.Reader, big.NewInt(int64(n)))
	if err != nil {
		panic(err)
	}
	return int(v.Int64())
}

func randHex(n int) string {
	b := make([]byte, n)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

func pick[T any](s []T) T { return s[randInt(len(s))] }

func status(code int) string { return fmt.Sprintf("status_%d", code) }

// vapidKey is a fresh P-256 private scalar in unpadded base64url, as the manifest's p256_scalar secret is.
func vapidKey() (string, error) {
	k, err := ecdh.P256().GenerateKey(rand.Reader)
	if err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(k.Bytes()), nil
}

// --- HTTP -------------------------------------------------------------------------------------------------------------

func (c *client) do(method, url string, header map[string]string, body []byte) (int, http.Header, []byte, error) {
	req, err := http.NewRequest(method, url, bytes.NewReader(body))
	if err != nil {
		return 0, nil, nil, err
	}
	for k, v := range header {
		req.Header.Set(k, v)
	}
	res, err := c.http.Do(req)
	if err != nil {
		return 0, nil, nil, err
	}
	defer res.Body.Close()
	b, err := io.ReadAll(io.LimitReader(res.Body, 32<<20))
	return res.StatusCode, res.Header, b, err
}

// rpc calls a Connect method with JSON, as the UI server does: the internal token, and the session if any.
func (c *client) rpc(method, session string, body any) (int, []byte, error) {
	b, err := json.Marshal(body)
	if err != nil {
		return 0, nil, err
	}
	h := map[string]string{"Content-Type": "application/json", "Authorization": "Bearer " + c.token,
		"Connect-Protocol-Version": "1"}
	if session != "" {
		h["X-Session-Token"] = session
	}
	code, _, out, err := c.do(http.MethodPost, apiURL+"/"+method, h, b)
	return code, out, err
}

// session returns u's session, signing in through CreateOIDCSession (the internal token, the issuer, the subject and
// the group of u's role) when u has none or fresh is set.
func (c *client) session(u *user, fresh bool) (string, error) {
	u.mu.Lock()
	defer u.mu.Unlock()
	if u.session != "" && !fresh {
		return u.session, nil
	}
	token, outcome, err := c.signIn(u)
	if err != nil {
		return "", err
	}
	if outcome != ok {
		return "", errors.New(outcome)
	}
	u.session = token
	return token, nil
}

func (c *client) signIn(u *user) (string, string, error) {
	code, b, err := c.rpc(sessions+"CreateOIDCSession", "", map[string]any{
		"issuer": c.issuer, "subject": u.subject, "username": u.username, "groups": []string{groupPrefix + u.role},
	})
	if err != nil {
		return "", "", err
	}
	if code != http.StatusOK {
		return "", "sign_in_" + status(code), nil
	}
	var res struct {
		SessionToken string `json:"sessionToken"`
		User         struct {
			Roles []string `json:"roles"`
		} `json:"user"`
	}
	if json.Unmarshal(b, &res) != nil || res.SessionToken == "" {
		return "", "no_session_token", nil
	}
	if !slices.Equal(res.User.Roles, []string{u.role}) {
		return "", "sign_in_roles", nil
	}
	return res.SessionToken, ok, nil
}

// signInOut signs a user in and out again, as a browser's sign-in and sign-out do through the UI server.
func (c *client) signInOut(u *user) (string, error) {
	token, outcome, err := c.signIn(u)
	if err != nil || outcome != ok {
		return outcome, err
	}
	code, _, err := c.rpc(sessions+"SignOut", "", map[string]string{"sessionToken": token})
	switch {
	case err != nil:
		return "", err
	case code != http.StatusOK:
		return "sign_out_" + status(code), nil
	}
	return ok, nil
}

// call calls a happybabytracker method as u, signing in again once if the session has ended, and decodes a 200's
// body into out when out is not nil.
func (c *client) call(u *user, method string, body, out any) (int, error) {
	code, _, err := c.callBody(u, method, body, out)
	return code, err
}

// callBody is call, also returning the answer's body: a refusal's Connect error.
func (c *client) callBody(u *user, method string, body, out any) (int, []byte, error) {
	for attempt := 0; ; attempt++ {
		s, err := c.session(u, false)
		if err != nil {
			return 0, nil, err
		}
		code, b, err := c.rpc(service+method, s, body)
		if err == nil && code == http.StatusOK && out != nil && json.Unmarshal(b, out) != nil {
			return 0, nil, fmt.Errorf("%s: the answer is not its JSON", method)
		}
		if err != nil || code != http.StatusUnauthorized || attempt > 0 {
			return code, b, err
		}
		u.mu.Lock()
		if u.session == s {
			u.session = ""
		}
		u.mu.Unlock()
	}
}

// refused reports whether b is the Connect error code with the message, as the API words a refusal.
func refused(b []byte, code, message string) bool {
	var e struct{ Code, Message string }
	return json.Unmarshal(b, &e) == nil && e.Code == code && e.Message == message
}

// expect is the outcome of a call that must answer 200: ok, or the method's status as an error kind.
func expect(method string, code int, err error) (string, error) {
	switch {
	case err != nil:
		return "", err
	case code == http.StatusOK:
		return ok, nil
	}
	return method + "_" + status(code), nil
}

// ready waits for base's /healthz to answer 200.
func (c *client) ready(ctx context.Context, base string, wait time.Duration) error {
	end := time.Now().Add(wait)
	for {
		if code, _, _, err := c.do(http.MethodGet, base+"/healthz", nil, nil); err == nil && code == http.StatusOK {
			return nil
		}
		if time.Now().After(end) {
			return fmt.Errorf("%s/healthz did not answer 200 within %s", base, wait)
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(500 * time.Millisecond):
		}
	}
}

// --- The parents ------------------------------------------------------------------------------------------------------

func (c *client) addKid(username, kid string) {
	c.kidsMu.Lock()
	defer c.kidsMu.Unlock()
	c.kids[username] = append(c.kids[username], kid)
}

// kidOf is a kid u holds a grant on, the newest more often; "" before u has one.
func (c *client) kidOf(u *user) string {
	c.kidsMu.Lock()
	defer c.kidsMu.Unlock()
	ks := c.kids[u.username]
	if len(ks) == 0 {
		return ""
	}
	if randInt(2) == 0 {
		return ks[len(ks)-1]
	}
	return pick(ks)
}

func day(t time.Time) string { return t.UTC().Format(time.DateOnly) }

func at(ago time.Duration) string { return time.Now().Add(-ago).UTC().Format(time.RFC3339) }

// kidCreate creates a kid, which makes u its guardian, grants it to another parent as caregiver or guardian, and
// reads its access list back: both grants.
func (c *client) kidCreate(u *user) (string, error) {
	var created struct {
		Kid struct {
			ID   string `json:"id"`
			Role string `json:"role"`
		} `json:"kid"`
	}
	code, err := c.call(u, "CreateKid", map[string]any{"name": "Soak Kid " + randHex(3),
		"birthDate": day(time.Now().AddDate(0, 0, -30-randInt(300))), "sex": pick([]string{"female", "male"}),
		"timeZone": "UTC"}, &created)
	if out, err := expect("CreateKid", code, err); out != ok {
		return out, err
	}
	if created.Kid.ID == "" || created.Kid.Role != "guardian" {
		return "CreateKid_not_guardian", nil
	}
	c.addKid(u.username, created.Kid.ID)
	var other *user
	for other == nil || other == u {
		other = pick(c.byRole["parent"])
	}
	code, err = c.call(u, "SetAccess", map[string]any{"kidId": created.Kid.ID, "username": other.username,
		"role": pick([]string{"caregiver", "guardian"})}, nil)
	if out, err := expect("SetAccess", code, err); out != ok {
		return out, err
	}
	c.addKid(other.username, created.Kid.ID)
	var access struct {
		Grants []struct {
			Role string `json:"role"`
		} `json:"grants"`
	}
	code, err = c.call(u, "ListAccess", map[string]any{"kidId": created.Kid.ID}, &access)
	if out, err := expect("ListAccess", code, err); out != ok {
		return out, err
	}
	if len(access.Grants) != 2 {
		return "ListAccess_grants", nil
	}
	return ok, nil
}

// trackerWrite records a bottle, a diaper or a finished sleep in the last two hours, as a guardian or a caregiver.
func (c *client) trackerWrite(u *user) (string, error) {
	kid := c.kidOf(u)
	if kid == "" {
		return "no_kid", nil
	}
	var method string
	var body map[string]any
	switch randInt(3) {
	case 0:
		method, body = "CreateBottle", map[string]any{"kidId": kid, "at": at(time.Duration(randInt(120)) * time.Minute),
			"contents": map[string]any{"values": []string{pick([]string{"formula", "breast_milk"})}},
			"volume":   map[string]any{"unit": "ml", "amount": 30 + randInt(150)}}
	case 1:
		method, body = "CreateDiaper", map[string]any{"kidId": kid, "at": at(time.Duration(randInt(120)) * time.Minute),
			"kind": pick([]string{"wet", "dirty", "both", "dry"})}
	default:
		start := time.Duration(30+randInt(90)) * time.Minute
		method, body = "CreateSleep", map[string]any{"kidId": kid, "startedAt": at(start), "endedAt": at(start - 20*time.Minute)}
	}
	code, err := c.call(u, method, body, nil)
	return expect(method, code, err)
}

// timelineRead reads what the home page reads: the kids, then one kid's timeline, home and last week's summary.
func (c *client) timelineRead(u *user) (string, error) {
	var list struct {
		Kids []struct {
			ID string `json:"id"`
		} `json:"kids"`
	}
	code, err := c.call(u, "ListKids", map[string]any{}, &list)
	if out, err := expect("ListKids", code, err); out != ok {
		return out, err
	}
	if len(list.Kids) == 0 {
		return "no_kid", nil
	}
	kid := pick(list.Kids).ID
	var timeline struct {
		Items []json.RawMessage `json:"items"`
	}
	code, err = c.call(u, "ListTimeline", map[string]any{"kidId": kid, "limit": 50}, &timeline)
	if out, err := expect("ListTimeline", code, err); out != ok {
		return out, err
	}
	code, err = c.call(u, "GetHome", map[string]any{"kidId": kid}, nil)
	if out, err := expect("GetHome", code, err); out != ok {
		return out, err
	}
	code, err = c.call(u, "GetSummary", map[string]any{"kidId": kid, "from": day(time.Now().AddDate(0, 0, -6)),
		"to": day(time.Now())}, nil)
	return expect("GetSummary", code, err)
}

// export renders last week's PDF of a kid; the API renders one at a time, so the client never asks for two.
func (c *client) export(u *user) (string, error) {
	kid := c.kidOf(u)
	if kid == "" {
		return "no_kid", nil
	}
	c.export1.Lock()
	defer c.export1.Unlock()
	var res struct {
		File struct {
			Content     []byte `json:"content"`
			ContentType string `json:"contentType"`
		} `json:"file"`
	}
	code, b, err := c.callBody(u, "ExportPdf", map[string]any{"kidId": kid, "from": day(time.Now().AddDate(0, 0, -6)),
		"to": day(time.Now()), "modules": []string{"bottles", "diapers", "sleep"}}, &res)
	switch {
	case err != nil:
		return "", err
	case refused(b, "unavailable", "busy"):
		return limited, nil
	case code != http.StatusOK:
		return "ExportPdf_" + status(code), nil
	case res.File.ContentType != "application/pdf" || !bytes.HasPrefix(res.File.Content, []byte("%PDF-")):
		return "ExportPdf_not_pdf", nil
	}
	return ok, nil
}

// reminderArm gives u a push device (a dummy endpoint under .invalid, which the API's fake sender never dials),
// opts it in for a kid, and starts an hourly medication course a minute ago: its first dose is due at once, so the
// API's next reminder tick materialises it and delivers it to the device.
func (c *client) reminderArm(u *user) (string, error) {
	kid := c.kidOf(u)
	if kid == "" {
		return "no_kid", nil
	}
	device, err := c.device(u)
	if err != nil || device == "" {
		return "UpsertPushDevice_refused", err
	}
	code, err := c.call(u, "SetPushOptin", map[string]any{"kidId": kid, "deviceId": device}, nil)
	if out, err := expect("SetPushOptin", code, err); out != ok {
		return out, err
	}
	code, b, err := c.callBody(u, "CreateMedication", map[string]any{"kidId": kid, "name": "Soak medication",
		"dose": "1 ml", "schedule": map[string]any{"kind": "every", "hours": 1}, "startAt": at(time.Minute), "active": true}, nil)
	if err == nil && refused(b, "failed_precondition", "limit") {
		return limited, nil // the kid's medication cap (MaxMedicationsPerKid)
	}
	return expect("CreateMedication", code, err)
}

// device is u's push device, registered once with a fresh dummy key pair.
func (c *client) device(u *user) (string, error) {
	u.mu.Lock()
	id := u.device
	u.mu.Unlock()
	if id != "" {
		return id, nil
	}
	key, err := ecdh.P256().GenerateKey(rand.Reader)
	if err != nil {
		return "", err
	}
	secret := make([]byte, 16)
	_, _ = rand.Read(secret)
	var res struct {
		Device struct {
			ID string `json:"id"`
		} `json:"device"`
	}
	enc := base64.RawURLEncoding
	code, err := c.call(u, "UpsertPushDevice", map[string]any{"endpoint": "https://push.soak.invalid/" + randHex(16),
		"keys":  map[string]string{"p256dh": enc.EncodeToString(key.PublicKey().Bytes()), "auth": enc.EncodeToString(secret)},
		"label": "Soak"}, &res)
	if err != nil || code != http.StatusOK {
		return "", err
	}
	u.mu.Lock()
	defer u.mu.Unlock()
	if u.device == "" {
		u.device = res.Device.ID
	}
	return u.device, nil
}

// --- The admin --------------------------------------------------------------------------------------------------------

func (c *client) adminParents(u *user) (string, error) {
	var res struct {
		Parents []json.RawMessage `json:"parents"`
	}
	code, err := c.call(u, "ListParents", map[string]any{}, &res)
	if out, err := expect("ListParents", code, err); out != ok {
		return out, err
	}
	if len(res.Parents) == 0 {
		return "ListParents_empty", nil
	}
	return ok, nil
}

// enrol creates a parent as the admin's CreateParent does (the user, profile and invite in one transaction), then
// redeems the invite as the UI server does after the provider's callback: RedeemInviteSSO with the internal token and
// dummy claims at the issuer, which links the identity and starts the parent's session.
func (c *client) enrol(admin *user, username, subject string) (string, error) {
	var created struct {
		InviteURL string `json:"inviteUrl"`
	}
	code, err := c.call(admin, "CreateParent", map[string]any{"username": username, "displayName": "Soak Parent"}, &created)
	if out, err := expect("CreateParent", code, err); out != ok {
		return out, err
	}
	_, token, found := strings.Cut(created.InviteURL, "/invite/")
	if !found || token == "" || strings.Contains(token, "/") {
		return "CreateParent_no_invite", nil
	}
	code, b, err := c.rpc(service+"RedeemInviteSSO", "", map[string]any{"token": token, "deviceLabel": "Soak",
		"claims": map[string]any{"iss": c.issuer, "sub": subject, "preferredUsername": username,
			"groups": []string{groupPrefix + "parent"}, "authTime": time.Now().UTC().Format(time.RFC3339)}})
	if out, err := expect("RedeemInviteSSO", code, err); out != ok {
		return out, err
	}
	var res struct {
		SessionToken string `json:"sessionToken"`
	}
	if json.Unmarshal(b, &res) != nil || res.SessionToken == "" {
		return "RedeemInviteSSO_no_session", nil
	}
	return ok, nil
}

// parentEnrol enrols a throwaway parent, who plays nothing else.
func (c *client) parentEnrol(u *user) (string, error) {
	return c.enrol(u, "soak-e"+randHex(4), randHex(16))
}

// adminKidRefused: the admin never sees a kid; the kid list and a kid the soak made answer permission denied.
func (c *client) adminKidRefused(u *user) (string, error) {
	code, err := c.call(u, "ListKids", map[string]any{}, nil)
	switch {
	case err != nil:
		return "", err
	case code != http.StatusForbidden:
		return "ListKids_" + status(code), nil
	}
	kid := c.kidOf(c.byRole["parent"][0])
	if kid == "" {
		return ok, nil
	}
	code, err = c.call(u, "GetKid", map[string]any{"kidId": kid}, nil)
	switch {
	case err != nil:
		return "", err
	case code != http.StatusForbidden:
		return "GetKid_" + status(code), nil
	}
	return ok, nil
}

// --- Nobody -----------------------------------------------------------------------------------------------------------

// health asks what the platform's probes ask: the API's /healthz, the UI's /healthz and /healthz/api, each 200.
func (c *client) health(*user) (string, error) {
	for _, url := range []string{apiURL + "/healthz", uiURL + "/healthz", uiURL + "/healthz/api"} {
		code, _, _, err := c.do(http.MethodGet, url, nil, nil)
		if err != nil {
			return "", err
		}
		if code != http.StatusOK {
			return strings.ReplaceAll(strings.TrimPrefix(url, "http://127.0.0.1:"), "/", "_") + "_" + status(code), nil
		}
	}
	return ok, nil
}

// uiPages renders the sign-in page, and sends an anonymous visitor of the home page to it.
func (c *client) uiPages(*user) (string, error) {
	code, _, _, err := c.do(http.MethodGet, uiURL+"/login", nil, nil)
	switch {
	case err != nil:
		return "", err
	case code != http.StatusOK:
		return "login_" + status(code), nil
	}
	code, h, _, err := c.do(http.MethodGet, uiURL+"/", nil, nil)
	switch {
	case err != nil:
		return "", err
	case code != http.StatusSeeOther || h.Get("Location") != "/login":
		return "home_" + status(code), nil
	}
	return ok, nil
}
