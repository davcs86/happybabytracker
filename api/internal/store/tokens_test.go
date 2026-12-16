package store

import (
	"database/sql"
	"errors"
	"fmt"
	"sync"
	"testing"
	"time"

	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/model"
)

func mustIssue(t *testing.T, s *Store, kind, parentID, hash string, expires time.Time) {
	t.Helper()
	if err := s.IssueToken(ctx, kind, parentID, []byte(hash), expires); err != nil {
		t.Fatal(err)
	}
}

func TestPeekToken(t *testing.T) {
	s := openMem(t)
	p := mustParent(t, s, "ana")
	exp := t0.Add(constants.InviteTTL)
	mustIssue(t, s, model.TokenInvite, p.ID, "tok", exp)

	kind, username, err := s.PeekToken(ctx, []byte("tok"), t0)
	if err != nil || kind != model.TokenInvite || username != "ana" {
		t.Fatalf("PeekToken = %q %q %v", kind, username, err)
	}
	if _, _, err := s.PeekToken(ctx, []byte("tok"), exp.Add(-time.Second)); err != nil {
		t.Errorf("1s before expiry: %v", err)
	}
	if _, _, err := s.PeekToken(ctx, []byte("tok"), exp); !errors.Is(err, ErrNotFound) {
		t.Errorf("at expiry: %v, want ErrNotFound", err)
	}
	if _, _, err := s.PeekToken(ctx, []byte("unknown"), t0); !errors.Is(err, ErrNotFound) {
		t.Errorf("unknown token: %v, want ErrNotFound", err)
	}

	if err := s.SetParentDisabled(ctx, p.ID, true, t0); err != nil {
		t.Fatal(err)
	}
	if _, _, err := s.PeekToken(ctx, []byte("tok"), t0); !errors.Is(err, ErrNotFound) {
		t.Errorf("disabled parent: %v, want ErrNotFound", err)
	}
	if err := s.SetParentDisabled(ctx, p.ID, false, t0); err != nil {
		t.Fatal(err)
	}
	if _, _, err := s.PeekToken(ctx, []byte("tok"), t0); err != nil {
		t.Errorf("re-enabled parent: %v", err)
	}
	mustSpend(t, s, "tok", t0)
	if _, _, err := s.PeekToken(ctx, []byte("tok"), t0); !errors.Is(err, ErrNotFound) {
		t.Errorf("used token: %v, want ErrNotFound", err)
	}
}

func TestIssueTokenReplacesUnusedOfTheSameKind(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	bob := mustParent(t, s, "bob")
	exp := t0.Add(time.Hour)
	mustIssue(t, s, model.TokenInvite, ana.ID, "ana-invite-1", exp)
	mustIssue(t, s, model.TokenReset, ana.ID, "ana-reset", exp)
	mustIssue(t, s, model.TokenInvite, bob.ID, "bob-invite", exp)
	mustIssue(t, s, model.TokenInvite, ana.ID, "ana-invite-2", exp)

	for hash, want := range map[string]bool{"ana-invite-1": false, "ana-invite-2": true, "ana-reset": true, "bob-invite": true} {
		_, _, err := s.PeekToken(ctx, []byte(hash), t0)
		if (err == nil) != want {
			t.Errorf("%s: err = %v, want usable = %v", hash, err, want)
		}
	}

	// A used token is a record, not a pending link: replacing leaves it alone.
	mustSpend(t, s, "ana-invite-2", t0)
	mustIssue(t, s, model.TokenInvite, ana.ID, "ana-invite-3", exp)
	var n int
	if err := s.r.QueryRow(`SELECT COUNT(*) FROM one_time_tokens WHERE parent_id = ? AND kind = 'invite' AND used_at IS NOT NULL`, ana.ID).Scan(&n); err != nil || n != 1 {
		t.Fatalf("used invites kept = %d, %v; want 1", n, err)
	}
}

func TestIssueTokenStoresOnlyTheHash(t *testing.T) {
	s := openMem(t)
	p := mustParent(t, s, "ana")
	exp := t0.Add(constants.ResetTTL)
	mustIssue(t, s, model.TokenReset, p.ID, "the-hash", exp)
	var hash []byte
	var expires int64
	var used *int64
	if err := s.r.QueryRow(`SELECT token_hash, expires_at, used_at FROM one_time_tokens WHERE parent_id = ?`, p.ID).Scan(&hash, &expires, &used); err != nil {
		t.Fatal(err)
	}
	if string(hash) != "the-hash" || expires != exp.Unix() || used != nil {
		t.Fatalf("row = %q %d %v; want the-hash %d NULL (unix seconds)", hash, expires, used, exp.Unix())
	}
}

// spend runs SpendTokenTx in its own transaction, as RedeemLink and RedeemInviteSSO open theirs.
func spend(s *Store, hash, kind string, now time.Time) (parentID string, err error) {
	err = s.inTx(ctx, func(tx *sql.Tx) error {
		parentID, err = SpendTokenTx(ctx, tx, []byte(hash), kind, now)
		return err
	})
	return parentID, err
}

func mustSpend(t *testing.T, s *Store, hash string, now time.Time) {
	t.Helper()
	if _, err := spend(s, hash, "", now); err != nil {
		t.Fatal(err)
	}
}

// TestSpendTokenTx: the spend of RedeemToken (gone with httpapi; RedeemLink and RedeemInviteSSO spend through
// SpendTokenTx). The password and the sessions are the service's (TestInviteRedeem, TestResetEndsSessions).
func TestSpendTokenTx(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	exp := t0.Add(time.Hour)
	mustIssue(t, s, model.TokenReset, ana.ID, "tok", exp)

	later := t0.Add(time.Minute)
	if id, err := spend(s, "tok", model.TokenInvite, later); !errors.Is(err, ErrNotFound) {
		t.Fatalf("a reset spent as an invite = %q, %v; want ErrNotFound", id, err)
	}
	id, err := spend(s, "tok", model.TokenReset, later)
	if err != nil || id != ana.ID {
		t.Fatalf("SpendTokenTx = %q, %v; want %q", id, err, ana.ID)
	}
	var used int64
	if err := s.r.QueryRow(`SELECT used_at FROM one_time_tokens WHERE token_hash = ?`, []byte("tok")).Scan(&used); err != nil || used != later.Unix() {
		t.Errorf("used_at = %d, %v; want %d", used, err, later.Unix())
	}
	if _, err := spend(s, "tok", "", later); !errors.Is(err, ErrNotFound) {
		t.Errorf("second spend: %v, want ErrNotFound", err)
	}
}

func TestSpendTokenTxRefusalsLeaveTheTokenUsable(t *testing.T) {
	s := openMem(t)
	p := mustParent(t, s, "ana")
	exp := t0.Add(time.Hour)
	mustIssue(t, s, model.TokenInvite, p.ID, "tok", exp)

	if _, err := spend(s, "unknown", "", t0); !errors.Is(err, ErrNotFound) {
		t.Errorf("unknown: %v", err)
	}
	if _, err := spend(s, "tok", "", exp); !errors.Is(err, ErrNotFound) {
		t.Errorf("at expiry: %v", err)
	}
	if err := s.SetParentDisabled(ctx, p.ID, true, t0); err != nil {
		t.Fatal(err)
	}
	if _, err := spend(s, "tok", "", t0); !errors.Is(err, ErrNotFound) {
		t.Errorf("disabled parent: %v", err)
	}
	if err := s.SetParentDisabled(ctx, p.ID, false, t0); err != nil {
		t.Fatal(err)
	}
	// A spend rolled back by its caller leaves the token as it was.
	if err := s.inTx(ctx, func(tx *sql.Tx) error {
		if _, err := SpendTokenTx(ctx, tx, []byte("tok"), "", t0); err != nil {
			return err
		}
		return errors.New("the caller refuses")
	}); err == nil {
		t.Fatal("the refusing caller committed")
	}
	if _, err := spend(s, "tok", "", exp.Add(-time.Second)); err != nil {
		t.Errorf("refusals burned the token: %v", err)
	}
}

func TestSpendTokenTxRace(t *testing.T) {
	s := openMem(t)
	const rounds, workers = 40, 8
	exp := t0.Add(time.Hour)
	for round := 0; round < rounds; round++ {
		p := mustParent(t, s, fmt.Sprintf("user%d", round))
		tok := fmt.Sprintf("tok%d", round)
		mustIssue(t, s, model.TokenInvite, p.ID, tok, exp)

		var wg sync.WaitGroup
		results := make([]error, workers)
		start := make(chan struct{})
		for w := 0; w < workers; w++ {
			wg.Add(1)
			go func() {
				defer wg.Done()
				<-start
				_, results[w] = spend(s, tok, "", t0)
			}()
		}
		close(start)
		wg.Wait()

		winner := -1
		for w, err := range results {
			switch {
			case err == nil && winner == -1:
				winner = w
			case err == nil:
				t.Fatalf("round %d: workers %d and %d both spent the token", round, winner, w)
			case !errors.Is(err, ErrNotFound):
				t.Fatalf("round %d worker %d: %v, want ErrNotFound", round, w, err)
			}
		}
		if winner == -1 {
			t.Fatalf("round %d: nobody spent the token", round)
		}
	}
}

func TestPendingLinks(t *testing.T) {
	s := openMem(t)
	ana, bob := mustParent(t, s, "ana"), mustParent(t, s, "bob")
	mustParent(t, s, "cy")
	exp := t0.Add(time.Hour)
	mustIssue(t, s, model.TokenInvite, ana.ID, "a-invite", t0.Add(72*time.Hour))
	mustIssue(t, s, model.TokenReset, ana.ID, "a-reset", exp)
	mustIssue(t, s, model.TokenReset, bob.ID, "b-reset", exp)
	mustSpend(t, s, "b-reset", t0)
	got, err := s.PendingLinks(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 || got[ana.ID].Kind != model.TokenInvite || !got[ana.ID].ExpiresAt.Equal(t0.Add(72*time.Hour)) {
		t.Errorf("links = %v; want only ana's newest unused token (bob's was used, cy has none)", got)
	}
}
