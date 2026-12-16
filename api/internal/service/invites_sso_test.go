package service_test

import (
	"context"
	"strings"
	"testing"

	"connectrpc.com/connect"
	"github.com/davcs86/homelab-tenant-kit/go/identity"

	"github.com/davcs86/happybabytracker/api/internal/config"
	"github.com/davcs86/happybabytracker/api/internal/constants"
	apiv1 "github.com/davcs86/happybabytracker/gen/happybabytracker/v1"
)

// Moved from store's identities_test.go with store.RedeemInviteOIDC (B10): RedeemInviteSSO spends through
// store.SpendTokenTx and links through the kit's identity.Link in one transaction.

// linkUser gives userID an SSO identity at testIssuer, as a sign-in through the provider leaves one.
func (e env) linkUser(t *testing.T, userID, sub string) {
	t.Helper()
	tx, err := e.db.Writer().BeginTx(context.Background(), nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = tx.Rollback() }()
	if err := identity.Link(context.Background(), tx, userID, testIssuer, sub); err != nil {
		t.Fatal(err)
	}
	if err := tx.Commit(); err != nil {
		t.Fatal(err)
	}
}

// TestRedeemInviteOIDCRefusals: a reset link, an unknown, replaced or expired invite, and a disabled parent's invite
// are the one not_found, and none links an identity or spends the invite.
func TestRedeemInviteOIDCRefusals(t *testing.T) {
	e := newLinkEnv(t, config.AuthBoth)
	ctx := context.Background()
	_, admin := e.asAdmin(t)
	ana, old := e.invite(t, "ana")
	invite := e.resetLink(t, ana, "invite")
	_, err := e.redeemSSO(old, parentClaims("sub-ana"), "")
	sameError(t, "a replaced invite", err, notFound())
	_, err = e.redeemSSO(strings.Repeat("x", 43), parentClaims("sub-ana"), "")
	sameError(t, "an unknown token", err, notFound())
	if _, err := e.client.SetParentDisabled(ctx, as(admin, &apiv1.SetParentDisabledRequest{ParentId: ana, Disabled: true})); err != nil {
		t.Fatal(err)
	}
	_, err = e.redeemSSO(invite, parentClaims("sub-ana"), "")
	sameError(t, "a disabled parent", err, notFound())
	if _, err := e.client.SetParentDisabled(ctx, as(admin, &apiv1.SetParentDisabledRequest{ParentId: ana})); err != nil {
		t.Fatal(err)
	}
	if n := e.count(t, `SELECT COUNT(*) FROM identities WHERE issuer <> 'local'`); n != 0 {
		t.Fatalf("a refusal linked %d identities", n)
	}
	if _, err := e.redeemSSO(invite, parentClaims("sub-ana"), ""); err != nil {
		t.Fatalf("the invite after the refusals: %v", err)
	}

	bo, _ := e.invite(t, "bob")
	if _, err := e.redeem(e.resetLink(t, bo, "invite"), longPassword); err != nil {
		t.Fatal(err)
	}
	_, err = e.redeemSSO(e.resetLink(t, bo, "reset"), parentClaims("sub-bo"), "")
	sameError(t, "a reset link", err, notFound())

	_, cy := e.invite(t, "cyd")
	e.clock.set(t0.Add(constants.InviteTTL))
	_, err = e.redeemSSO(cy, parentClaims("sub-cy"), "")
	sameError(t, "an expired invite", err, notFound())
}

// TestRedeemInviteOIDCAlreadyLinked: the pair held by another parent or by the admin, or the parent already linked at
// the issuer, is already_linked; the refusal ends no session and the invite stays usable.
func TestRedeemInviteOIDCAlreadyLinked(t *testing.T) {
	for name, setup := range map[string]func(e env, ana string){
		"another parent holds the pair":      func(e env, _ string) { e.linkUser(t, e.addParent(t, "bob"), "sub-x") },
		"the admin holds the pair":           func(e env, _ string) { adminID, _ := e.asAdmin(t); e.linkUser(t, adminID, "sub-x") },
		"the parent already has this issuer": func(e env, ana string) { e.linkUser(t, ana, "sub-old") },
	} {
		t.Run(name, func(t *testing.T) {
			e := newLinkEnv(t, config.AuthBoth)
			ana, invite := e.invite(t, "ana")
			setup(e, ana)
			before, _, err := e.rt.Sessions.Create(context.Background(), ana, "local")
			if err != nil {
				t.Fatal(err)
			}
			_, err = e.redeemSSO(invite, parentClaims("sub-x"), "")
			wantRefusal(t, name, err, connect.CodeAlreadyExists, "already_linked", "")
			if n := e.count(t, `SELECT COUNT(*) FROM sessions WHERE user_id = ?`, ana); n != 1 || !e.sessionAlive(before) {
				t.Errorf("after the refusal the parent holds %d sessions, want the one from before", n)
			}
			if name == "the parent already has this issuer" {
				return
			}
			if _, err := e.redeemSSO(invite, parentClaims("sub-ana"), ""); err != nil {
				t.Errorf("the invite after the refusal: %v", err)
			}
		})
	}
}
