package service_test

import (
	"context"
	"fmt"
	"io"
	"log/slog"
	"maps"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"connectrpc.com/connect"
	"github.com/davcs86/homelab-tenant-kit/go/acl"
	identityv1 "github.com/davcs86/homelab-tenant-kit/go/gen/tenantkit/identity/v1"
	"github.com/davcs86/homelab-tenant-kit/go/identity/local"
	"github.com/davcs86/homelab-tenant-kit/go/importer"
	"github.com/davcs86/homelab-tenant-kit/go/scaffold"
	kitstore "github.com/davcs86/homelab-tenant-kit/go/store"
	"google.golang.org/protobuf/types/known/timestamppb"

	"github.com/davcs86/happybabytracker/api/internal/auth"
	"github.com/davcs86/happybabytracker/api/internal/config"
	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/legacy"
	"github.com/davcs86/happybabytracker/api/internal/service"
	"github.com/davcs86/happybabytracker/api/internal/store/migrations"
	apiv1 "github.com/davcs86/happybabytracker/gen/happybabytracker/v1"
)

// testIssuer is OIDC_ISSUER in the invite tests: the provider the UI server's sealed claims come from.
const testIssuer = "https://sso.example.test"

// newLinkEnv is newEnv with OIDC_ISSUER set and AUTH_MODE mode.
func newLinkEnv(t *testing.T, mode config.AuthMode) env {
	t.Helper()
	return newEnvWith(t, map[string]string{"AUTH_MODE": string(mode), "OIDC_ISSUER": testIssuer}, service.Options{})
}

// setMode is a restart with AUTH_MODE m, keeping the limiter's counts, which a restart would clear.
func (e env) setMode(m config.AuthMode) { e.rt.Config.AuthMode = m }

// internalReq is a call from the UI server with no session: the service-only methods' caller.
func internalReq[T any](msg *T) *connect.Request[T] {
	req := connect.NewRequest(msg)
	req.Header().Set("Authorization", "Bearer "+internalToken)
	return req
}

func (e env) peek(token string) (*apiv1.PeekLinkResponse, error) {
	res, err := e.client.PeekLink(context.Background(), internalReq(&apiv1.PeekLinkRequest{Token: token}))
	if err != nil {
		return nil, err
	}
	return res.Msg, nil
}

var redeemSeq atomic.Int64

// redeem redeems the link from a fresh client address, so the limiter never interferes unless a test wants it to.
func (e env) redeem(token, password string) (*apiv1.RedeemLinkResponse, error) {
	return e.redeemFrom(fmt.Sprintf("test-addr-%d", redeemSeq.Add(1)), token, password)
}

func (e env) redeemFrom(addr, token, password string) (*apiv1.RedeemLinkResponse, error) {
	res, err := e.client.RedeemLink(context.Background(), internalReq(&apiv1.RedeemLinkRequest{Token: token, Password: password, ClientAddress: addr}))
	if err != nil {
		return nil, err
	}
	return res.Msg, nil
}

// claims are the sealed claims of a person in the given directory groups.
func claims(sub string, groups ...string) *apiv1.SSOClaims {
	return &apiv1.SSOClaims{Iss: testIssuer, Sub: sub, PreferredUsername: "person-" + sub, Groups: groups,
		AuthTime: timestamppb.New(time.Now())}
}

// parentClaims are the claims of a person in happybabytracker-parent.
func parentClaims(sub string) *apiv1.SSOClaims { return claims(sub, "happybabytracker-parent") }

func (e env) redeemSSO(token string, c *apiv1.SSOClaims, label string) (*apiv1.RedeemInviteSSOResponse, error) {
	res, err := e.client.RedeemInviteSSO(context.Background(), internalReq(&apiv1.RedeemInviteSSORequest{Token: token, Claims: c, DeviceLabel: label}))
	if err != nil {
		return nil, err
	}
	return res.Msg, nil
}

// invite has the admin create the parent and returns the parent's id and invite token.
func (e env) invite(t *testing.T, username string) (id, token string) {
	t.Helper()
	_, admin := e.asAdmin(t)
	res := e.createParent(t, admin, username)
	return res.GetParent().GetId(), tokenOf(t, res.GetInviteUrl(), "invite")
}

// resetLink has the admin issue the parent's link and returns its token, failing unless it is of kind.
func (e env) resetLink(t *testing.T, parentID, kind string) string {
	t.Helper()
	_, admin := e.asAdmin(t)
	res, err := e.client.IssueResetLink(context.Background(), as(admin, &apiv1.IssueResetLinkRequest{ParentId: parentID}))
	if err != nil {
		t.Fatal(err)
	}
	if kind == "invite" {
		return tokenOf(t, res.Msg.GetInviteUrl(), kind)
	}
	return tokenOf(t, res.Msg.GetResetUrl(), kind)
}

// trySignIn is the kit's password sign-in.
func (e env) trySignIn(username, password string) error {
	req := connect.NewRequest(&identityv1.SignInRequest{Username: username, Password: password, ClientAddress: "192.0.2.9"})
	req.Header().Set("Authorization", "Bearer "+internalToken)
	_, err := e.sessions.SignIn(context.Background(), req)
	return err
}

// whoAmI is the session's user, through the kit's chain.
func (e env) whoAmI(t *testing.T, token string) *identityv1.User {
	t.Helper()
	res, err := e.sessions.WhoAmI(context.Background(), as(token, &identityv1.WhoAmIRequest{}))
	if err != nil {
		t.Fatalf("WhoAmI: %v", err)
	}
	return res.Msg.GetUser()
}

// wantSession fails unless the redeemed session is the parent's and lasts the parent's 720 hours from about now.
func wantSession(t *testing.T, e env, token string, expires *timestamppb.Timestamp, before time.Time, parentID string) {
	t.Helper()
	ttl := constants.ParentSessionTTL
	if at := expires.AsTime(); at.Before(before.Add(ttl).Truncate(time.Second)) || at.After(time.Now().Add(ttl)) {
		t.Errorf("expires_at %v, want %s from now", at, ttl)
	}
	if u := e.whoAmI(t, token); u.GetId() != parentID || !slices.Contains(u.GetRoles(), "parent") {
		t.Errorf("session user %s roles %v, want %s holding parent", u.GetId(), u.GetRoles(), parentID)
	}
}

const longPassword = "a chosen password, long enough"

func TestInviteRedeem(t *testing.T) {
	e := newEnv(t)
	id, token := e.invite(t, "ana")

	peek, err := e.peek(token)
	if err != nil || peek.GetKind() != "invite" || peek.GetUsername() != "ana" {
		t.Fatalf("peek = %v, %v", peek, err)
	}
	before := time.Now()
	res, err := e.redeem(token, longPassword)
	if err != nil {
		t.Fatalf("redeem: %v", err)
	}
	wantSession(t, e, res.GetSessionToken(), res.GetExpiresAt(), before, id)
	if err := e.trySignIn("ana", longPassword); err != nil {
		t.Errorf("sign-in with the chosen password: %v", err)
	}
	_, admin := e.asAdmin(t)
	if listed := e.listParents(t, admin); len(listed) != 1 || !listed[0].GetHasPassword() {
		t.Errorf("has_password after redemption: %v", listed)
	}
}

func TestTokenRefusals(t *testing.T) {
	e := newEnv(t)
	ctx := context.Background()

	t.Run("redeemed twice", func(t *testing.T) {
		_, token := e.invite(t, "twice")
		first, err := e.redeem(token, "first password, long enough")
		if err != nil {
			t.Fatalf("first: %v", err)
		}
		_, err = e.redeem(token, "second password, long enough")
		sameError(t, "second", err, notFound())
		_, err = e.peek(token)
		sameError(t, "peek", err, notFound())
		if !e.sessionAlive(first.GetSessionToken()) {
			t.Error("the first session was undone by the second redemption")
		}
		if err := e.trySignIn("twice", "second password, long enough"); err == nil {
			t.Error("the second password was accepted")
		}
	})

	t.Run("invite after 72h", func(t *testing.T) {
		_, token := e.invite(t, "lateinvite")
		e.clock.set(t0.Add(constants.InviteTTL))
		_, err := e.redeem(token, longPassword)
		sameError(t, "at 72h", err, notFound())
		e.clock.set(t0.Add(constants.InviteTTL + time.Second))
		_, err = e.redeem(token, longPassword)
		sameError(t, "after 72h", err, notFound())
		_, err = e.peek(token)
		sameError(t, "peek after 72h", err, notFound())
		e.clock.set(t0)
	})

	t.Run("reset after 1h", func(t *testing.T) {
		id := e.addParent(t, "lagging")
		token := e.resetLink(t, id, "reset")
		e.clock.set(t0.Add(constants.ResetTTL + time.Second))
		_, err := e.redeem(token, longPassword)
		sameError(t, "after 1h", err, notFound())
		e.clock.set(t0)
	})

	t.Run("disabled parent", func(t *testing.T) {
		id, token := e.invite(t, "blocked")
		_, admin := e.asAdmin(t)
		if _, err := e.client.SetParentDisabled(ctx, as(admin, &apiv1.SetParentDisabledRequest{ParentId: id, Disabled: true})); err != nil {
			t.Fatal(err)
		}
		_, err := e.redeem(token, "blocked password, long enough")
		sameError(t, "disabled", err, notFound())
		_, err = e.peek(token)
		sameError(t, "peek disabled", err, notFound())
		if _, err := e.client.SetParentDisabled(ctx, as(admin, &apiv1.SetParentDisabledRequest{ParentId: id})); err != nil {
			t.Fatal(err)
		}
		if err := e.trySignIn("blocked", "blocked password, long enough"); err == nil {
			t.Error("a refused redemption set a usable password")
		}
		if _, err := e.redeem(token, "blocked password, long enough"); err != nil {
			t.Errorf("the refusal burned the token: %v", err)
		}
	})

	t.Run("unknown token", func(t *testing.T) {
		_, err := e.redeem("not-a-token", longPassword)
		sameError(t, "unknown", err, notFound())
		_, err = e.peek("not-a-token")
		sameError(t, "peek unknown", err, notFound())
	})
}

// notFound is the one answer to an unusable link: unknown, used, expired, replaced or its parent disabled.
func notFound() error { return connect.NewError(connect.CodeNotFound, fmt.Errorf("not found")) }

func TestResetEndsSessions(t *testing.T) {
	e := newEnv(t)
	id, one := e.asParent(t, "ana")
	two := e.sessionFor(t, "ana", testParentPassword)
	_, other := e.asParent(t, "bob")

	token := e.resetLink(t, id, "reset")
	if peek, err := e.peek(token); err != nil || peek.GetKind() != "reset" || peek.GetUsername() != "ana" {
		t.Fatalf("peek = %v, %v", peek, err)
	}
	res, err := e.redeem(token, "brand new password, long enough")
	if err != nil {
		t.Fatalf("redeem: %v", err)
	}
	for _, old := range []string{one, two} {
		if e.sessionAlive(old) {
			t.Error("a session from before the reset survived it")
		}
	}
	if !e.sessionAlive(res.GetSessionToken()) || !e.sessionAlive(other) {
		t.Error("the new session or another parent's ended")
	}
	if err := e.trySignIn("ana", testParentPassword); err == nil {
		t.Error("the old password still works")
	}
	if err := e.trySignIn("ana", "brand new password, long enough"); err != nil {
		t.Errorf("the new password does not work: %v", err)
	}
}

func TestNewInviteReplacesOld(t *testing.T) {
	e := newEnv(t)
	id, first := e.invite(t, "ana")
	second := e.resetLink(t, id, "invite")
	_, err := e.redeem(first, "first password, long enough")
	sameError(t, "the replaced invite", err, notFound())
	if _, err := e.redeem(second, "second password, long enough"); err != nil {
		t.Fatalf("the newer invite: %v", err)
	}
	// With a password set, two resets replace each other too.
	r1, r2 := e.resetLink(t, id, "reset"), e.resetLink(t, id, "reset")
	_, err = e.redeem(r1, "reset password one, long enough")
	sameError(t, "the replaced reset", err, notFound())
	if _, err := e.redeem(r2, "reset password two, long enough"); err != nil {
		t.Fatalf("the newer reset: %v", err)
	}
}

func TestRedeemIsRateLimitedPerAddress(t *testing.T) {
	e := newEnv(t)
	for range constants.LoginAttemptsPerMinute {
		_, err := e.redeemFrom("203.0.113.7", "not-a-token", longPassword)
		sameError(t, "within the limit", err, notFound())
	}
	_, err := e.redeemFrom("203.0.113.7", "not-a-token", longPassword)
	wantRefusal(t, "over the limit", err, connect.CodeResourceExhausted, "rate_limited", "")
	if !retryAfter(err, constants.LimiterWindow) {
		t.Errorf("no retry after %s: %v", constants.LimiterWindow, err)
	}
	_, err = e.redeemFrom("203.0.113.9", "not-a-token", longPassword)
	sameError(t, "another address", err, notFound())
	for range 3 * constants.LoginAttemptsPerMinute {
		_, err := e.peek("not-a-token")
		sameError(t, "peek is not limited", err, notFound())
	}
}

// TestRedeemPasswordLength: the kit's local.SetPasswordTx sets the password, so its rule applies (at least
// local.MinPasswordLen characters, at most local.MaxPasswordLen bytes), and a refusal leaves the token usable.
func TestRedeemPasswordLength(t *testing.T) {
	e := newEnv(t)
	_, token := e.invite(t, "ana")
	for _, pw := range []string{"", strings.Repeat("a", local.MinPasswordLen-1), strings.Repeat("é", local.MinPasswordLen-1),
		strings.Repeat("a", local.MaxPasswordLen+1)} {
		_, err := e.redeem(token, pw)
		wantRefusal(t, fmt.Sprintf("%d characters", len([]rune(pw))), err, connect.CodeInvalidArgument, "invalid", "password")
	}
	if _, err := e.redeem(token, strings.Repeat("é", local.MinPasswordLen)); err != nil {
		t.Errorf("%d multibyte characters: %v (the refusals must not burn the token)", local.MinPasswordLen, err)
	}
}

// TestLinkMethodsAreServiceOnly: only the UI server's internal caller redeems; a session, the admin's included, is
// refused, as is a caller with no credential. GetRemindersHealth is public.
func TestLinkMethodsAreServiceOnly(t *testing.T) {
	e := newLinkEnv(t, config.AuthBoth)
	ctx := context.Background()
	_, token := e.invite(t, "ana")
	_, parent := e.asParent(t, "bob")
	_, admin := e.asAdmin(t)
	calls := func(req func(connect.AnyRequest)) map[string]error {
		peek := connect.NewRequest(&apiv1.PeekLinkRequest{Token: token})
		redeem := connect.NewRequest(&apiv1.RedeemLinkRequest{Token: token, Password: longPassword})
		sso := connect.NewRequest(&apiv1.RedeemInviteSSORequest{Token: token, Claims: parentClaims("sub-ana")})
		req(peek)
		req(redeem)
		req(sso)
		_, e1 := e.client.PeekLink(ctx, peek)
		_, e2 := e.client.RedeemLink(ctx, redeem)
		_, e3 := e.client.RedeemInviteSSO(ctx, sso)
		return map[string]error{"PeekLink": e1, "RedeemLink": e2, "RedeemInviteSSO": e3}
	}
	for name, err := range calls(func(connect.AnyRequest) {}) {
		wantCode(t, name+" anonymous", err, connect.CodeUnauthenticated)
	}
	for _, session := range []string{parent, admin} {
		for name, err := range calls(func(r connect.AnyRequest) {
			r.Header().Set("Authorization", "Bearer "+internalToken)
			r.Header().Set("X-Session-Token", session)
		}) {
			wantCode(t, name+" with a session", err, connect.CodePermissionDenied)
		}
	}
	if _, err := e.redeem(token, longPassword); err != nil {
		t.Fatalf("the token after the refusals: %v", err)
	}
	if _, err := e.client.GetRemindersHealth(ctx, connect.NewRequest(&apiv1.GetRemindersHealthRequest{})); err != nil {
		t.Errorf("GetRemindersHealth with no credential: %v", err)
	}
	for method, want := range map[string]string{"PeekLink": "service", "RedeemLink": "service", "RedeemInviteSSO": "service",
		"GetRemindersHealth": "public"} {
		rule := apiv1.Methods["/happybabytracker.v1.HappybabytrackerService/"+method]
		if got := map[bool]string{rule.Service: "service", rule.Public: "public"}[true]; got != want || rule.Permission != "" {
			t.Errorf("%s: %+v, want %s", method, rule, want)
		}
	}
}

func TestTokenAndPasswordNeverReachTheLog(t *testing.T) {
	e := newEnv(t)
	_, token := e.invite(t, "ana")
	if _, err := e.peek(token); err != nil {
		t.Fatal(err)
	}
	if _, err := e.redeem(token, "a secret password, long enough"); err != nil {
		t.Fatal(err)
	}
	wantNoLeak(t, e.log.String(), token, "a secret password", "ana")
}

func TestPasswordRedeemRefusedInOIDCLeavesTheTokenUsable(t *testing.T) {
	e := newLinkEnv(t, config.AuthOIDC)
	id, invite := e.invite(t, "ana")
	_, err := e.redeem(invite, longPassword)
	wantRefusal(t, "invite in oidc", err, connect.CodePermissionDenied, "mode_refused", "")
	_, err = e.redeem("not-a-token", longPassword)
	wantRefusal(t, "unknown token in oidc", err, connect.CodePermissionDenied, "mode_refused", "")
	for range constants.LoginAttemptsPerMinute + 1 {
		_, err := e.redeemFrom("203.0.113.20", invite, longPassword)
		wantRefusal(t, "repeated in oidc", err, connect.CodePermissionDenied, "mode_refused", "")
	}
	e.setMode(config.AuthBoth)
	if _, err := e.redeemFrom("203.0.113.20", invite, longPassword); err != nil {
		t.Fatalf("invite in both after the refusals, from the refused address: %v", err)
	}

	reset := e.resetLink(t, id, "reset")
	e.setMode(config.AuthOIDC)
	_, err = e.redeem(reset, "reset password, long enough")
	wantRefusal(t, "reset in oidc", err, connect.CodePermissionDenied, "mode_refused", "")
	e.setMode(config.AuthBoth)
	if _, err := e.redeem(reset, "reset password, long enough"); err != nil {
		t.Fatalf("reset in both after the refusal: %v", err)
	}
}

func TestRedeemSSOModes(t *testing.T) {
	e := newLinkEnv(t, config.AuthLocal)
	_, invite := e.invite(t, "ana")
	_, err := e.redeemSSO(invite, parentClaims("sub-ana"), "")
	wantRefusal(t, "sso in local", err, connect.CodePermissionDenied, "mode_refused", "")
	if _, err := e.redeem(invite, longPassword); err != nil {
		t.Fatalf("password redemption in local after the refusal: %v", err)
	}

	for _, m := range []config.AuthMode{config.AuthOIDC, config.AuthBoth} {
		e.setMode(m)
		id, invite := e.invite(t, "bo-"+string(m))
		before := time.Now()
		res, err := e.redeemSSO(invite, parentClaims("sub-"+string(m)), "")
		if err != nil {
			t.Fatalf("%s: %v", m, err)
		}
		wantSession(t, e, res.GetSessionToken(), res.GetExpiresAt(), before, id)
		_, err = e.redeemSSO(invite, parentClaims("sub-again"), "")
		sameError(t, string(m)+" again", err, notFound())
		_, other := e.invite(t, "cy-"+string(m))
		_, err = e.redeemSSO(other, parentClaims("sub-"+string(m)), "")
		wantRefusal(t, string(m)+" a taken identity", err, connect.CodeAlreadyExists, "already_linked", "")
		if _, err := e.redeemSSO(other, parentClaims("sub-cy-"+string(m)), ""); err != nil {
			t.Errorf("%s: the token after already_linked: %v", m, err)
		}
	}
	_, err = e.redeemSSO(strings.Repeat("x", 43), parentClaims("sub-z"), "")
	sameError(t, "unknown token", err, notFound())
}

func TestRedeemSSOEndsOtherSessions(t *testing.T) {
	e := newLinkEnv(t, config.AuthBoth)
	id, invite := e.invite(t, "ana")
	before, _, err := e.rt.Sessions.Create(context.Background(), id, "local")
	if err != nil || !e.sessionAlive(before) {
		t.Fatalf("seeded session: %v", err)
	}
	res, err := e.redeemSSO(invite, parentClaims("sub-ana"), "")
	if err != nil {
		t.Fatal(err)
	}
	if e.sessionAlive(before) {
		t.Error("a session from before the redemption survived it")
	}
	if !e.sessionAlive(res.GetSessionToken()) {
		t.Error("the returned session does not authenticate")
	}
}

func TestSSOValidation(t *testing.T) {
	edge := "https://sso.example.test/" + strings.Repeat("a", constants.OIDCIssuerMaxLen-len("https://sso.example.test/"))
	e := newEnvWith(t, map[string]string{"AUTH_MODE": "oidc", "OIDC_ISSUER": edge}, service.Options{})
	_, invite := e.invite(t, "ana")
	long := edge + "a"
	cases := []struct {
		field, iss, sub, label string
	}{
		{"iss", "", "s", ""},
		{"iss", "http://sso.example.test", "s", ""},
		{"iss", long, "s", ""},
		{"iss", "local", "s", ""},
		{"iss", "https://", "s", ""},
		{"iss", testIssuer, "s", ""}, // a well-formed issuer that is not OIDC_ISSUER
		{"sub", edge, "", ""},
		{"sub", edge, strings.Repeat("s", constants.OIDCSubjectMaxLen+1), ""},
		{"device_label", edge, "s", "bad!"},
		{"device_label", edge, "s", strings.Repeat("a", 49)},
	}
	for _, c := range cases {
		cl := parentClaims(c.sub)
		cl.Iss, cl.PreferredUsername = c.iss, "person"
		_, err := e.redeemSSO(invite, cl, c.label)
		wantRefusal(t, fmt.Sprintf("%+v", c), err, connect.CodeInvalidArgument, "invalid", c.field)
	}
	cl := parentClaims(strings.Repeat("s", constants.OIDCSubjectMaxLen))
	cl.Iss, cl.PreferredUsername = edge, "person"
	if _, err := e.redeemSSO(invite, cl, strings.Repeat("a", 48)); err != nil {
		t.Errorf("redeem at the limits: %v", err)
	}
}

// The kit's end-to-end harness runs its stub provider on plain http to loopback (scripts/ui-e2e.sh): as OIDC_ISSUER
// it is accepted, as the kit accepts it for sign-in; plain http to any other host stays refused (TestSSOValidation).
func TestSSOLoopbackIssuer(t *testing.T) {
	for _, iss := range []string{"http://127.0.0.1:13001", "http://localhost:13001", "http://[::1]:13001"} {
		e := newEnvWith(t, map[string]string{"AUTH_MODE": "oidc", "OIDC_ISSUER": iss}, service.Options{})
		_, invite := e.invite(t, "ana")
		cl := parentClaims("sub-ana")
		cl.Iss = iss
		if _, err := e.redeemSSO(invite, cl, ""); err != nil {
			t.Errorf("%s: %v", iss, err)
		}
	}
	e := newEnvWith(t, map[string]string{"AUTH_MODE": "oidc", "OIDC_ISSUER": "http://sso.example.test"}, service.Options{})
	_, invite := e.invite(t, "ana")
	cl := parentClaims("sub-ana")
	cl.Iss = "http://sso.example.test"
	_, err := e.redeemSSO(invite, cl, "")
	wantRefusal(t, "plain http, not loopback", err, connect.CodeInvalidArgument, "invalid", "iss")
}

func TestSSOValidationOrder(t *testing.T) {
	e := newLinkEnv(t, config.AuthLocal)
	_, invite := e.invite(t, "ana")
	bad, label := claims(""), "bad!"
	bad.Iss = "http://x"
	_, err := e.redeemSSO(invite, bad, label)
	wantRefusal(t, "local", err, connect.CodePermissionDenied, "mode_refused", "")
	e.setMode(config.AuthOIDC)
	goodLabel := "Firefox on Mac"
	goodIss := claims("")
	for field, c := range map[string]struct {
		cl    *apiv1.SSOClaims
		label string
	}{"device_label": {bad, label}, "iss": {bad, goodLabel}, "sub": {goodIss, goodLabel}} {
		_, err := e.redeemSSO(invite, c.cl, c.label)
		wantRefusal(t, field, err, connect.CodeInvalidArgument, "invalid", field)
	}
	if _, err := e.redeemSSO(invite, parentClaims("sub-ana"), ""); err != nil {
		t.Errorf("the token after the refusals: %v", err)
	}
}

func TestSSOSessionsListTheDeviceLabel(t *testing.T) {
	e := newLinkEnv(t, config.AuthBoth)
	current := func(token string) string {
		t.Helper()
		res, err := e.sessions.ListSessions(context.Background(), as(token, &identityv1.ListSessionsRequest{}))
		if err != nil {
			t.Fatal(err)
		}
		for _, s := range res.Msg.GetSessions() {
			if s.GetCurrent() {
				return s.GetDeviceLabel()
			}
		}
		t.Fatal("no current session listed")
		return ""
	}
	_, invite := e.invite(t, "ana")
	res, err := e.redeemSSO(invite, parentClaims("sub-ana"), "Firefox on Mac")
	if err != nil {
		t.Fatal(err)
	}
	if got := current(res.GetSessionToken()); got != "Firefox on Mac" {
		t.Errorf("device_label = %q", got)
	}
	_, other := e.invite(t, "bob")
	if res, err = e.redeemSSO(other, parentClaims("sub-bob"), ""); err != nil {
		t.Fatal(err)
	}
	if got := current(res.GetSessionToken()); got != "" {
		t.Errorf("without a label: device_label = %q, want none", got)
	}
}

// A password redemption names its browser as a sign-in does (owner, 2026-12-16); a malformed label is refused.
func TestRedeemLinkListsTheDeviceLabel(t *testing.T) {
	e := newEnv(t)
	current := func(token string) string {
		t.Helper()
		res, err := e.sessions.ListSessions(context.Background(), as(token, &identityv1.ListSessionsRequest{}))
		if err != nil {
			t.Fatal(err)
		}
		for _, s := range res.Msg.GetSessions() {
			if s.GetCurrent() {
				return s.GetDeviceLabel()
			}
		}
		t.Fatal("no current session listed")
		return ""
	}
	redeem := func(token, label string) (*apiv1.RedeemLinkResponse, error) {
		res, err := e.client.RedeemLink(context.Background(), internalReq(&apiv1.RedeemLinkRequest{
			Token: token, Password: longPassword, ClientAddress: fmt.Sprintf("test-addr-%d", redeemSeq.Add(1)), DeviceLabel: label}))
		if err != nil {
			return nil, err
		}
		return res.Msg, nil
	}
	_, invite := e.invite(t, "ana")
	_, err := redeem(invite, "bad!")
	wantRefusal(t, "malformed label", err, connect.CodeInvalidArgument, "invalid", "device_label")
	res, err := redeem(invite, "Firefox on Linux")
	if err != nil {
		t.Fatal(err)
	}
	if got := current(res.GetSessionToken()); got != "Firefox on Linux" {
		t.Errorf("device_label = %q", got)
	}
	_, other := e.invite(t, "bob")
	if res, err = redeem(other, ""); err != nil {
		t.Fatal(err)
	}
	if got := current(res.GetSessionToken()); got != "" {
		t.Errorf("without a label: device_label = %q, want none", got)
	}
}

func TestSSOLogCarriesNoSubject(t *testing.T) {
	e := newLinkEnv(t, config.AuthBoth)
	const sub, label = "sub-unique-8841", "Unique Label Phone"
	_, invite := e.invite(t, "ana")
	res, err := e.redeemSSO(invite, parentClaims(sub), label)
	if err != nil {
		t.Fatal(err)
	}
	_, _ = e.redeemSSO(invite, parentClaims(sub), label)
	bad := parentClaims(sub)
	bad.Iss = "http://bad.example"
	_, _ = e.redeemSSO(invite, bad, "")
	log := e.log.String()
	if !strings.Contains(log, `"action":"RedeemInviteSSO"`) {
		t.Errorf("the redemption was not audited:\n%s", log)
	}
	wantNoLeak(t, log, sub, testIssuer, "sso.example", "person-", label, invite, res.GetSessionToken(), "ana")
}

// tableCounts are the rows of every table a redemption writes, and the invite's spend.
func (e env) tableCounts(t *testing.T, token string) map[string]int {
	t.Helper()
	out := map[string]int{}
	for _, table := range []string{"users", "identities", "assignments", "directory_roles", "sessions", "grants", "tenantkit_role_cleanup"} {
		out[table] = e.count(t, `SELECT count(*) FROM `+table)
	}
	out["spent"] = e.count(t, `SELECT count(*) FROM one_time_tokens WHERE token_hash = ? AND used_at IS NOT NULL`, auth.HashToken(token))
	out["signed_in"] = e.count(t, `SELECT count(*) FROM users WHERE signed_in_at IS NOT NULL`)
	return out
}

// TestAdminGroupPersonRedeemingAParentInviteIsRefused (plan 6 B8 matrix): a person in the admin group, in both
// groups (exclusive), or in no role group who redeems a parent invite is refused, and nothing changes: the invite
// stays usable.
func TestAdminGroupPersonRedeemingAParentInviteIsRefused(t *testing.T) {
	e := newLinkEnv(t, config.AuthOIDC)
	id, invite := e.invite(t, "ana")
	want := e.tableCounts(t, invite)
	for name, c := range map[string]*apiv1.SSOClaims{
		"admin group": claims("sub-admin", "happybabytracker-admin"),
		"both groups": claims("sub-both", "happybabytracker-admin", "happybabytracker-parent"),
		"no role":     claims("sub-none", "happybabytracker", "sso_people"),
	} {
		_, err := e.redeemSSO(invite, c, "")
		wantRefusal(t, name, err, connect.CodePermissionDenied, "no_access", "")
		if got := e.tableCounts(t, invite); !maps.Equal(got, want) {
			t.Errorf("%s: rows %v after the refusal, want %v", name, got, want)
		}
	}
	res, err := e.redeemSSO(invite, parentClaims("sub-ana"), "")
	if err != nil {
		t.Fatalf("the invite after the refusals: %v", err)
	}
	wantSession(t, e, res.GetSessionToken(), res.GetExpiresAt(), time.Now().Add(-time.Minute), id)
}

// TestInvitedParentWhoRedeemsCanCreateAKidAndIsGrantedIt (plan 6 B8 matrix): the session RedeemInviteSSO starts holds
// parent, so CreateKid succeeds, and the kid is theirs at once: they read it, and they are its active guardian.
func TestInvitedParentWhoRedeemsCanCreateAKidAndIsGrantedIt(t *testing.T) {
	e := newLinkEnv(t, config.AuthOIDC)
	ctx := context.Background()
	id, invite := e.invite(t, "ana")
	res, err := e.redeemSSO(invite, parentClaims("sub-ana"), "")
	if err != nil {
		t.Fatal(err)
	}
	token := res.GetSessionToken()
	created, err := e.client.CreateKid(ctx, as(token, &apiv1.CreateKidRequest{Name: ptrTo("Nova"), BirthDate: ptrTo("2026-01-02"),
		Sex: ptrTo("female"), TimeZone: ptrTo("Europe/Madrid")}))
	if err != nil {
		t.Fatalf("CreateKid as the redeemed parent: %v", err)
	}
	kid := created.Msg.GetKid().GetId()
	if got, err := e.client.GetKid(ctx, as(token, &apiv1.GetKidRequest{KidId: kid})); err != nil || got.Msg.GetKid().GetRole() != "guardian" {
		t.Fatalf("GetKid: %v, %v; want the redeemed parent as guardian", got, err)
	}
	tx, err := e.db.Reader().BeginTx(ctx, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = tx.Rollback() }()
	holders, err := acl.ActiveHolders(ctx, tx, testRoles(t), "kid", kid, "guardian", time.Now())
	if err != nil || !slices.Equal(holders, []string{id}) {
		t.Errorf("the kid's active guardians %v (%v), want the redeemed parent", holders, err)
	}
}

const (
	// fixtureIssuer and the accounts fixture's ids are testdata/legacy's (its README).
	fixtureIssuer = "https://auth.legacy.example"
	invitedID     = "01a27b1d-b535-76ab-90c6-2cbcd53d0671"
)

// TestPreCutoverInviteLinksTheImportedParent (plan 6 B8 matrix): an invite minted by the legacy API and carried by the
// import links the imported parent it names, creating no user.
func TestPreCutoverInviteLinksTheImportedParent(t *testing.T) {
	t.Setenv("OIDC_ISSUER", fixtureIssuer)
	ctx := context.Background()
	from, dataDir := t.TempDir(), t.TempDir()
	b, err := os.ReadFile("../../../testdata/legacy/hbt-v12-accounts.db")
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(from, "happybabytracker.db"), b, 0o600); err != nil {
		t.Fatal(err)
	}
	db, err := kitstore.Open(ctx, kitstore.Config{Driver: "sqlite", DataDir: dataDir, Name: "happybabytracker", SecureDelete: true})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = db.Close() })
	if err := migrations.Run(ctx, db, testRoles(t)); err != nil {
		t.Fatal(err)
	}
	if out, err := importer.Run(ctx, db, importer.Settings{DataDir: dataDir, From: from, File: "happybabytracker.db"}, legacy.New(),
		slog.New(slog.NewJSONHandler(io.Discard, nil))); err != nil {
		t.Fatalf("import: %v %v", err, out.Problems)
	}
	e := newEnvOn(t, db, map[string]string{"AUTH_MODE": "oidc", "OIDC_ISSUER": fixtureIssuer}, service.Options{})
	// The fixture's clock: parent-invited's invite is unused and unexpired.
	e.clock.set(time.Date(2026, 12, 2, 9, 0, 0, 0, time.UTC))
	const invite = "legacy-fixture-invite-parent-invited"
	users := e.count(t, `SELECT count(*) FROM users`)
	c := parentClaims("sub-parent-invited")
	c.Iss, c.PreferredUsername = fixtureIssuer, "parent-invited"
	before := time.Now()
	res, err := e.redeemSSO(invite, c, "")
	if err != nil {
		t.Fatalf("redeem: %v", err)
	}
	wantSession(t, e, res.GetSessionToken(), res.GetExpiresAt(), before, invitedID)
	if got := e.count(t, `SELECT count(*) FROM users`); got != users {
		t.Errorf("%d users after the redemption, want the %d imported", got, users)
	}
	if n := e.count(t, `SELECT count(*) FROM identities WHERE user_id = ? AND issuer = ? AND subject = ?`, invitedID, fixtureIssuer,
		"sub-parent-invited"); n != 1 {
		t.Errorf("parent-invited holds %d such identities, want 1", n)
	}
}

// TestSessionPoliciesFollowTenantkitYAML: the redeemed session's lifetimes and the role groups' prefix are
// tenantkit.yaml's, as main.go renders them.
func TestSessionPoliciesFollowTenantkitYAML(t *testing.T) {
	raw, err := os.ReadFile("../../../tenantkit.yaml")
	if err != nil {
		t.Fatal(err)
	}
	cfg, err := scaffold.ParseConfig(raw)
	if err != nil {
		t.Fatal(err)
	}
	wantDef, wantRoles := cfg.SessionPolicies()
	def, roles := service.SessionPolicies()
	if def.TTL != wantDef.TTL || def.Sliding != wantDef.Sliding || def.TouchInterval != wantDef.TouchInterval || len(roles) != len(wantRoles) {
		t.Errorf("default %+v and %d roles, want %+v and %d", def, len(roles), wantDef, len(wantRoles))
	}
	for role, w := range wantRoles {
		if p, ok := roles[role]; !ok || p.TTL != w.TTL || p.Sliding != w.Sliding || p.TouchInterval != w.TouchInterval {
			t.Errorf("%s: %+v, want %+v", role, p, w)
		}
	}
	if service.GroupPrefix != cfg.Name+"-" {
		t.Errorf("group prefix %q, want %q", service.GroupPrefix, cfg.Name+"-")
	}
}
