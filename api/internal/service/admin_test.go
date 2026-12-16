package service_test

import (
	"context"
	"strings"
	"testing"
	"time"

	"connectrpc.com/connect"
	identityv1 "github.com/davcs86/homelab-tenant-kit/go/gen/tenantkit/identity/v1"

	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/model"
	apiv1 "github.com/davcs86/happybabytracker/gen/happybabytracker/v1"
)

// tokenOf returns the link's token, failing unless the link is testOrigin/kind/<43 characters>.
func tokenOf(t *testing.T, link, kind string) string {
	t.Helper()
	prefix := testOrigin + "/" + kind + "/"
	if !strings.HasPrefix(link, prefix) || len(link) != len(prefix)+43 {
		t.Fatalf("link %q is not %s<43 characters>", link, prefix)
	}
	return strings.TrimPrefix(link, prefix)
}

func (e env) createParent(t *testing.T, admin, username string) *apiv1.CreateParentResponse {
	t.Helper()
	res, err := e.client.CreateParent(context.Background(), as(admin, &apiv1.CreateParentRequest{Username: username, DisplayName: "Name of " + username}))
	if err != nil {
		t.Fatalf("create %s: %v", username, err)
	}
	return res.Msg
}

func (e env) listParents(t *testing.T, admin string) []*apiv1.AdminParent {
	t.Helper()
	res, err := e.client.ListParents(context.Background(), as(admin, &apiv1.ListParentsRequest{}))
	if err != nil {
		t.Fatal(err)
	}
	return res.Msg.GetParents()
}

// sessionAlive reports whether the session still authenticates, through the kit's WhoAmI.
func (e env) sessionAlive(token string) bool {
	_, err := e.sessions.WhoAmI(context.Background(), as(token, &identityv1.WhoAmIRequest{}))
	return err == nil
}

func TestAdminCreatesParent(t *testing.T) {
	e := newEnv(t)
	ctx := context.Background()
	_, admin := e.asAdmin(t)
	res, err := e.client.CreateParent(ctx, as(admin, &apiv1.CreateParentRequest{Username: " Ana ", DisplayName: "  Ana Díaz "}))
	if err != nil {
		t.Fatal(err)
	}
	p := res.Msg.GetParent()
	if p.GetUsername() != "ana" || p.GetDisplayName() != "Ana Díaz" || p.GetDisabled() || p.GetHasPassword() || p.GetSsoLinked() ||
		!p.GetCreatedAt().AsTime().Equal(t0) || p.GetId() == "" || p.GetLastActiveAt() != nil || p.GetLink() != nil {
		t.Fatalf("parent = %v", p)
	}
	token := tokenOf(t, res.Msg.GetInviteUrl(), "invite")
	if !res.Msg.GetExpiresAt().AsTime().Equal(t0.Add(constants.InviteTTL)) {
		t.Fatalf("expires_at = %v", res.Msg.GetExpiresAt().AsTime())
	}
	// One transaction: the user holds parent by assignment, has a profile, and the invite is stored by its hash.
	if n := e.count(t, `SELECT COUNT(*) FROM assignments WHERE user_id = ? AND role = 'parent'`, p.GetId()); n != 1 {
		t.Errorf("parent assignments = %d, want 1", n)
	}
	if n := e.count(t, `SELECT COUNT(*) FROM profiles WHERE user_id = ?`, p.GetId()); n != 1 {
		t.Errorf("profiles = %d, want 1", n)
	}
	if n := e.count(t, `SELECT COUNT(*) FROM one_time_tokens WHERE parent_id = ? AND kind = 'invite' AND used_at IS NULL`, p.GetId()); n != 1 {
		t.Errorf("invites = %d, want 1", n)
	}
	if n := e.count(t, `SELECT COUNT(*) FROM one_time_tokens WHERE token_hash = ?`, []byte(token)); n != 0 {
		t.Error("the token is stored in the clear")
	}

	for _, name := range []string{"ana", "ANA", " Ana ", "root-admin", " Root-Admin "} {
		_, err := e.client.CreateParent(ctx, as(admin, &apiv1.CreateParentRequest{Username: name, DisplayName: "Other"}))
		wantRefusal(t, name, err, connect.CodeAlreadyExists, "username_taken", "")
	}
	if got := len(e.listParents(t, admin)); got != 1 {
		t.Errorf("%d parents after the refusals, want 1", got)
	}
}

func TestAdminCreateParentValidation(t *testing.T) {
	e := newEnv(t)
	ctx := context.Background()
	_, admin := e.asAdmin(t)
	for _, c := range []struct{ name, user, display, field string }{
		{"short username", "ab", "Ok", "username"},
		{"non-ASCII username", "añb", "Ok", "username"},
		{"empty username", "", "Ok", "username"},
		{"username the kit refuses", ".ana", "Ok", "username"},
		{"empty display name", "ana", "", "display_name"},
		{"blank display name", "ana", " \t ", "display_name"},
		{"65 characters", "ana", strings.Repeat("a", constants.DisplayNameMaxLen+1), "display_name"},
		{"65 multibyte characters", "ana", strings.Repeat("é", constants.DisplayNameMaxLen+1), "display_name"},
	} {
		_, err := e.client.CreateParent(ctx, as(admin, &apiv1.CreateParentRequest{Username: c.user, DisplayName: c.display}))
		wantRefusal(t, c.name, err, connect.CodeInvalidArgument, "invalid", c.field)
	}
	if _, err := e.client.CreateParent(ctx, as(admin, &apiv1.CreateParentRequest{Username: "ana", DisplayName: strings.Repeat("é", constants.DisplayNameMaxLen)})); err != nil {
		t.Errorf("64 multibyte characters: %v", err)
	}
	_, err := e.client.CreateParent(ctx, as(admin, &apiv1.CreateParentRequest{Username: "bob", DisplayName: strings.Repeat("a", 257)}))
	wantCode(t, "over the contract's bound", err, connect.CodeInvalidArgument)
	if got := len(e.listParents(t, admin)); got != 1 {
		t.Errorf("%d parents exist after the refusals, want only the one valid create", got)
	}
	if n := e.count(t, `SELECT COUNT(*) FROM users`); n != 2 {
		t.Errorf("%d users, want the admin and one parent", n)
	}
}

func TestIssueResetLink(t *testing.T) {
	e := newEnv(t)
	ctx := context.Background()
	_, admin := e.asAdmin(t)
	ana, _ := e.asParent(t, "ana")
	res, err := e.client.IssueResetLink(ctx, as(admin, &apiv1.IssueResetLinkRequest{ParentId: ana}))
	if err != nil {
		t.Fatal(err)
	}
	if res.Msg.GetInviteUrl() != "" || !res.Msg.GetExpiresAt().AsTime().Equal(t0.Add(constants.ResetTTL)) {
		t.Fatalf("reset = %v", res.Msg)
	}
	tokenOf(t, res.Msg.GetResetUrl(), "reset")
	if n := e.count(t, `SELECT COUNT(*) FROM one_time_tokens WHERE parent_id = ? AND kind = 'reset' AND used_at IS NULL`, ana); n != 1 {
		t.Errorf("resets = %d, want 1", n)
	}
	if _, err := e.client.IssueResetLink(ctx, as(admin, &apiv1.IssueResetLinkRequest{ParentId: ana})); err != nil {
		t.Fatal(err)
	}
	if n := e.count(t, `SELECT COUNT(*) FROM one_time_tokens WHERE parent_id = ? AND kind = 'reset' AND used_at IS NULL`, ana); n != 1 {
		t.Errorf("a second reset left %d unused, want it to replace the first", n)
	}
}

func TestResetLinkForAParentWithoutAPasswordIsAnInvite(t *testing.T) {
	e := newEnv(t)
	ctx := context.Background()
	_, admin := e.asAdmin(t)
	created := e.createParent(t, admin, "ana")
	first := tokenOf(t, created.GetInviteUrl(), "invite")
	res, err := e.client.IssueResetLink(ctx, as(admin, &apiv1.IssueResetLinkRequest{ParentId: created.GetParent().GetId()}))
	if err != nil {
		t.Fatal(err)
	}
	if res.Msg.GetResetUrl() != "" || !res.Msg.GetExpiresAt().AsTime().Equal(t0.Add(constants.InviteTTL)) {
		t.Fatalf("got %v, want an invite of 72h", res.Msg)
	}
	if second := tokenOf(t, res.Msg.GetInviteUrl(), "invite"); second == first {
		t.Fatal("the same token twice")
	}
	if n := e.count(t, `SELECT COUNT(*) FROM one_time_tokens WHERE parent_id = ? AND kind = 'invite' AND used_at IS NULL`, created.GetParent().GetId()); n != 1 {
		t.Errorf("unused invites = %d, want the new one only", n)
	}
}

func TestAdminListShowsNoKidData(t *testing.T) {
	e := newEnv(t)
	_, admin := e.asAdmin(t)
	bob, _ := e.asParent(t, "bob")
	e.mustKid(t, bob)
	e.createParent(t, admin, "ana")
	rows := e.listParents(t, admin)
	if len(rows) != 2 || rows[0].GetUsername() != "ana" || rows[0].GetHasPassword() || rows[1].GetUsername() != "bob" || !rows[1].GetHasPassword() {
		t.Fatalf("rows = %v", rows)
	}
	if fields := rows[0].ProtoReflect().Descriptor().Fields(); fields.Len() != 9 {
		t.Errorf("a parent row has %d fields; a new one needs this test's review for kid data", fields.Len())
	}
}

func TestAdminListWhenEmpty(t *testing.T) {
	e := newEnv(t)
	_, admin := e.asAdmin(t)
	res, err := e.client.ListParents(context.Background(), as(admin, &apiv1.ListParentsRequest{}))
	if err != nil || len(res.Msg.GetParents()) != 0 {
		t.Fatalf("empty list: %v %v", res, err)
	}
}

func TestAdminListLastActiveAndLink(t *testing.T) {
	e := newEnv(t)
	_, admin := e.asAdmin(t)
	bob, _ := e.asParent(t, "bob")
	e.asParent(t, "bob")
	seen := t0.Add(2 * time.Hour)
	if _, err := e.db.Writer().Exec(`UPDATE sessions SET last_seen_at = CASE WHEN rowid = (SELECT MAX(rowid) FROM sessions WHERE user_id = ?) THEN ? ELSE ? END WHERE user_id = ?`,
		bob, seen.Unix(), t0.Unix(), bob); err != nil {
		t.Fatal(err)
	}
	e.createParent(t, admin, "ana")

	rows := e.listParents(t, admin)
	ana, bobRow := rows[0], rows[1]
	if ana.GetLastActiveAt() != nil || !bobRow.GetLastActiveAt().AsTime().Equal(seen) {
		t.Errorf("last_active_at: ana %v, bob %v; want unset and the newest use", ana.GetLastActiveAt(), bobRow.GetLastActiveAt())
	}
	link := ana.GetLink()
	if link.GetKind() != "invite" || !link.GetIssuedAt().AsTime().Equal(t0) || !link.GetExpiresAt().AsTime().Equal(t0.Add(constants.InviteTTL)) {
		t.Errorf("ana link = %v", link)
	}
	if bobRow.GetLink() != nil {
		t.Errorf("bob link = %v, want unset", bobRow.GetLink())
	}

	e.clock.set(t0.Add(constants.InviteTTL + time.Hour)) // an expired link is still listed, so the line can say so
	if e.listParents(t, admin)[0].GetLink() == nil {
		t.Error("an expired unused link was dropped")
	}
}

func TestDisableEndsSessionsAndChannels(t *testing.T) {
	e := newEnv(t)
	ctx := context.Background()
	_, admin := e.asAdmin(t)
	ana, tok := e.asParent(t, "ana")
	_, other := e.asParent(t, "bob")
	e.mustKid(t, ana)
	e.mustDevice(t, tok, testEndpoint)
	e.mustNtfy(t, tok)
	if _, err := e.client.SetParentDisabled(ctx, as(admin, &apiv1.SetParentDisabledRequest{ParentId: ana, Disabled: true})); err != nil {
		// ana is kid's only guardian: the disable is refused.
		wantRefusal(t, "disable of the last guardian", err, connect.CodeFailedPrecondition, "sole_guardian", "")
	} else {
		t.Fatal("the disable of a kid's last guardian succeeded")
	}
	if !e.sessionAlive(tok) {
		t.Fatal("a refused disable ended the session")
	}

	cid, cidTok := e.asParent(t, "cid")
	e.mustDevice(t, cidTok, "https://push.example.com/cid")
	e.mustNtfy(t, cidTok)
	if _, err := e.client.SetParentDisabled(ctx, as(admin, &apiv1.SetParentDisabledRequest{ParentId: cid, Disabled: true})); err != nil {
		t.Fatal(err)
	}
	if e.sessionAlive(cidTok) {
		t.Error("the disabled parent's session still works")
	}
	if !e.sessionAlive(other) {
		t.Error("another parent's session ended")
	}
	for q, want := range map[string]int{
		`SELECT COUNT(*) FROM push_subscriptions WHERE parent_id = ?`: 0,
		`SELECT COUNT(*) FROM ntfy_topics WHERE parent_id = ?`:        0,
		`SELECT COUNT(*) FROM sessions WHERE user_id = ?`:             0,
		`SELECT COUNT(*) FROM users WHERE id = ? AND disabled`:        1,
	} {
		if n := e.count(t, q, cid); n != want {
			t.Errorf("%s = %d, want %d", q, n, want)
		}
	}
	rows := e.listParents(t, admin)
	if !rows[2].GetDisabled() || rows[2].GetLastActiveAt() != nil {
		t.Errorf("list: %v, want cid disabled with no activity", rows[2])
	}
	e.sessionRefused(t, "cid")

	if _, err := e.client.SetParentDisabled(ctx, as(admin, &apiv1.SetParentDisabledRequest{ParentId: cid})); err != nil {
		t.Fatal(err)
	}
	e.sessionFor(t, "cid", testParentPassword)
}

// sessionRefused fails unless the parent's sign-in is refused.
func (e env) sessionRefused(t *testing.T, username string) {
	t.Helper()
	req := connect.NewRequest(&identityv1.SignInRequest{Username: username, Password: testParentPassword, ClientAddress: "192.0.2.1"})
	req.Header().Set("Authorization", "Bearer "+internalToken)
	if _, err := e.sessions.SignIn(context.Background(), req); err == nil {
		t.Fatalf("%s signed in", username)
	}
}

func TestUnknownParentIsNotFound(t *testing.T) {
	e := newEnv(t)
	ctx := context.Background()
	admin, adminTok := e.asAdmin(t)
	for _, id := range []string{"no-such-parent", admin} {
		_, reset := e.client.IssueResetLink(ctx, as(adminTok, &apiv1.IssueResetLinkRequest{ParentId: id}))
		wantCode(t, "reset "+id, reset, connect.CodeNotFound)
		_, disable := e.client.SetParentDisabled(ctx, as(adminTok, &apiv1.SetParentDisabledRequest{ParentId: id, Disabled: true}))
		sameError(t, "disable "+id, disable, reset)
		_, enable := e.client.SetParentDisabled(ctx, as(adminTok, &apiv1.SetParentDisabledRequest{ParentId: id}))
		sameError(t, "enable "+id, enable, reset)
		_, unlink := e.client.UnlinkParent(ctx, as(adminTok, &apiv1.UnlinkParentRequest{ParentId: id}))
		sameError(t, "unlink "+id, unlink, reset)
	}
	if !e.sessionAlive(adminTok) {
		t.Error("the admin's own id was changed")
	}
}

func TestUnlinkParentSSO(t *testing.T) {
	e := newEnv(t)
	ctx := context.Background()
	_, admin := e.asAdmin(t)
	ana, tok := e.asParent(t, "ana")
	bob, _ := e.asParent(t, "bob")
	e.mustKid(t, bob)
	e.link(t, ana, "sub-ana")
	tok2 := e.sessionFor(t, "ana", testParentPassword)
	e.mustDevice(t, tok, testEndpoint)
	e.mustNtfy(t, tok)
	if !e.listParents(t, admin)[0].GetSsoLinked() {
		t.Fatal("not linked before the unlink")
	}

	if _, err := e.client.UnlinkParent(ctx, as(admin, &apiv1.UnlinkParentRequest{ParentId: ana})); err != nil {
		t.Fatal(err)
	}
	for q, want := range map[string]int{
		`SELECT COUNT(*) FROM identities WHERE user_id = ? AND issuer <> 'local'`: 0,
		`SELECT COUNT(*) FROM identities WHERE user_id = ? AND issuer = 'local'`:  1,
		`SELECT COUNT(*) FROM sessions WHERE user_id = ?`:                         0,
		`SELECT COUNT(*) FROM push_subscriptions WHERE parent_id = ?`:             0,
		`SELECT COUNT(*) FROM ntfy_topics WHERE parent_id = ?`:                    0,
		// The last single sign-on identity gone, the person holds no role in the kit (spec 2026-12-09 §8.3).
		`SELECT COUNT(*) FROM assignments WHERE user_id = ?`:     0,
		`SELECT COUNT(*) FROM directory_roles WHERE user_id = ?`: 0,
	} {
		if n := e.count(t, q, ana); n != want {
			t.Errorf("%s = %d, want %d", q, n, want)
		}
	}
	for _, s := range []string{tok, tok2} {
		if e.sessionAlive(s) {
			t.Error("a session survived the unlink")
		}
	}
	if e.listParents(t, admin)[0].GetSsoLinked() {
		t.Error("still linked after the unlink")
	}
}

// TestUnlinkWithNothingLinkedEndsSessionsAndChannels: legacy's unlink ends the sessions and channels of a parent with
// only a local identity, keeping their roles and running no role-loss hook (spec 2026-12-09 §8.3).
func TestUnlinkWithNothingLinkedEndsSessionsAndChannels(t *testing.T) {
	e := newEnv(t)
	ctx := context.Background()
	_, admin := e.asAdmin(t)
	ana, tok := e.asParent(t, "ana")
	e.mustKid(t, ana)
	e.mustDevice(t, tok, testEndpoint)
	e.mustNtfy(t, tok)
	if _, err := e.client.UnlinkParent(ctx, as(admin, &apiv1.UnlinkParentRequest{ParentId: ana})); err != nil {
		t.Fatal(err)
	}
	for q, want := range map[string]int{
		`SELECT COUNT(*) FROM sessions WHERE user_id = ?`:                        0,
		`SELECT COUNT(*) FROM push_subscriptions WHERE parent_id = ?`:            0,
		`SELECT COUNT(*) FROM ntfy_topics WHERE parent_id = ?`:                   0,
		`SELECT COUNT(*) FROM assignments WHERE user_id = ? AND role = 'parent'`: 1,
		`SELECT COUNT(*) FROM grants WHERE user_id = ?`:                          1,
	} {
		if n := e.count(t, q, ana); n != want {
			t.Errorf("%s = %d, want %d", q, n, want)
		}
	}
	if e.sessionAlive(tok) {
		t.Error("the session survived")
	}
	e.sessionFor(t, "ana", testParentPassword)
}

// TestUnlinkOfTheLastGuardianIsRefused: the pre-change hook refuses the last-identity unlink of a kid's last guardian,
// changing nothing (spec 2026-12-09 §8.3).
func TestUnlinkOfTheLastGuardianIsRefused(t *testing.T) {
	e := newEnv(t)
	ctx := context.Background()
	_, admin := e.asAdmin(t)
	ana, _ := e.asParent(t, "ana")
	e.mustKid(t, ana)
	e.link(t, ana, "sub-ana")
	tok := e.sessionFor(t, "ana", testParentPassword)
	_, err := e.client.UnlinkParent(ctx, as(admin, &apiv1.UnlinkParentRequest{ParentId: ana}))
	wantRefusal(t, "unlink of the last guardian", err, connect.CodeFailedPrecondition, "sole_guardian", "")
	if n := e.count(t, `SELECT COUNT(*) FROM identities WHERE user_id = ? AND issuer <> 'local'`, ana); n != 1 {
		t.Errorf("identities = %d after the refusal, want 1", n)
	}
	if !e.sessionAlive(tok) {
		t.Error("a refused unlink ended the session")
	}
}

// link gives the parent a single sign-on identity as the legacy SSO path did (store.LinkIdentity).
func (e env) link(t *testing.T, parentID, sub string) {
	t.Helper()
	if err := e.rt.Store.LinkIdentity(context.Background(), model.Principal{Kind: "parent", ParentID: parentID}, "https://sso.example.test", sub, time.Now()); err != nil {
		t.Fatal(err)
	}
}

// TestAdminOnlyMethodsRefuseParents: a parent, and a user with no role, gets permission_denied on every admin method.
func TestAdminOnlyMethodsRefuseParents(t *testing.T) {
	e := newEnv(t)
	ctx := context.Background()
	ana, parent := e.asParent(t, "ana")
	_, none := e.signIn(t, "nobody")
	for _, token := range []string{parent, none} {
		for name, call := range map[string]func() error{
			"ListParents": func() error {
				_, err := e.client.ListParents(ctx, as(token, &apiv1.ListParentsRequest{}))
				return err
			},
			"CreateParent": func() error {
				_, err := e.client.CreateParent(ctx, as(token, &apiv1.CreateParentRequest{Username: "bob", DisplayName: "Bob"}))
				return err
			},
			"IssueResetLink": func() error {
				_, err := e.client.IssueResetLink(ctx, as(token, &apiv1.IssueResetLinkRequest{ParentId: ana}))
				return err
			},
			"SetParentDisabled": func() error {
				_, err := e.client.SetParentDisabled(ctx, as(token, &apiv1.SetParentDisabledRequest{ParentId: ana, Disabled: true}))
				return err
			},
			"UnlinkParent": func() error {
				_, err := e.client.UnlinkParent(ctx, as(token, &apiv1.UnlinkParentRequest{ParentId: ana}))
				return err
			},
		} {
			wantCode(t, name, call(), connect.CodePermissionDenied)
		}
	}
}
