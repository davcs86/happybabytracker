package service_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"connectrpc.com/connect"

	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/model"
	"github.com/davcs86/happybabytracker/api/internal/schedule"
	"github.com/davcs86/happybabytracker/api/internal/service"
	"github.com/davcs86/happybabytracker/api/internal/store"
	apiv1 "github.com/davcs86/happybabytracker/gen/happybabytracker/v1"
)

// remindersHealth is what the UI's /healthz/reminders asks, with no credential.
func (e env) remindersHealth() error {
	_, err := e.client.GetRemindersHealth(context.Background(), connect.NewRequest(&apiv1.GetRemindersHealthRequest{}))
	return err
}

// unavailable is GetRemindersHealth's one failure, naming nothing.
func unavailable() error { return connect.NewError(connect.CodeUnavailable, errors.New("unavailable")) }

// courseDue gives a new parent's new kid an hourly course starting at due.
func (e env) courseDue(t *testing.T, due time.Time) (parentID, kidID string) {
	t.Helper()
	ctx := context.Background()
	parentID = e.addParent(t, "gwen")
	kidID = e.mustKid(t, parentID)
	if _, err := e.rt.Store.CreateMedication(ctx, kidID, parentID, model.Medication{Name: "Amoxicillin", Dose: "2.5 ml", Active: true,
		StartAt: due, Schedule: schedule.Schedule{Kind: schedule.KindEvery, EveryHours: 1}}, due); err != nil {
		t.Fatal(err)
	}
	return parentID, kidID
}

// dueDelivery makes one pending ntfy delivery for a reminder due at due.
func (e env) dueDelivery(t *testing.T, due time.Time) {
	t.Helper()
	ctx := context.Background()
	parentID, kidID := e.courseDue(t, due)
	if _, _, err := e.rt.Store.SetNtfyTopic(ctx, parentID, e.rt.Config.Ntfy.TopicPrefix, false, due); err != nil {
		t.Fatal(err)
	}
	if err := e.rt.Store.SetNtfyOptin(ctx, kidID, parentID); err != nil {
		t.Fatal(err)
	}
	if n, err := e.rt.Store.OpenDue(ctx, due, store.Channels{Ntfy: true}); err != nil || n != 1 {
		t.Fatalf("OpenDue = %d, %v", n, err)
	}
}

func (e env) settle(t *testing.T, at time.Time, o store.Outcome) {
	t.Helper()
	got, err := e.rt.Store.ClaimDeliveries(context.Background(), at, 8)
	if err != nil || len(got) != 1 {
		t.Fatalf("claim: %d, %v", len(got), err)
	}
	if err := e.rt.Store.SettleDelivery(context.Background(), got[0].ID, store.Settle{Outcome: o}, at); err != nil {
		t.Fatal(err)
	}
}

// TestRemindersHealth is legacy httpapi TestRemindersHealth (Open value 30) on GetRemindersHealth.
func TestRemindersHealth(t *testing.T) {
	stale := constants.ReminderHealthStale
	due := t0
	for _, tc := range []struct {
		name  string
		setup func(t *testing.T, e env) // runs after the delivery exists; may settle it
		now   time.Time
		ok    bool
	}{
		{"nothing stuck", func(*testing.T, env) {}, due.Add(stale - time.Second), true},
		{"pending past the window", func(*testing.T, env) {}, due.Add(stale + time.Second), false},
		{"sending past the window", func(t *testing.T, e env) {
			if got, err := e.rt.Store.ClaimDeliveries(context.Background(), due, 8); err != nil || len(got) != 1 {
				t.Fatalf("claim: %d, %v", len(got), err)
			}
		}, due.Add(stale + time.Second), false},
		{"failed just now", func(t *testing.T, e env) { e.settle(t, due, store.OutcomeFailed) }, due.Add(stale - time.Second), false},
		{"failed longer ago than the window", func(t *testing.T, e env) { e.settle(t, due, store.OutcomeFailed) }, due.Add(stale + time.Second), true},
		{"sent", func(t *testing.T, e env) { e.settle(t, due, store.OutcomeSent) }, due.Add(stale + time.Second), true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			e := newEnv(t)
			e.dueDelivery(t, due)
			tc.setup(t, e)
			e.clock.set(tc.now)
			err := e.remindersHealth()
			if tc.ok && err != nil {
				t.Fatalf("err %v, want healthy", err)
			}
			if !tc.ok {
				sameError(t, "unhealthy", err, unavailable())
			}
		})
	}
}

// TestRemindersHealthWithNoChannelConfigured: with no channel no delivery is opened, so a due reminder is no failure.
func TestRemindersHealthWithNoChannelConfigured(t *testing.T) {
	e := newEnvWith(t, map[string]string{"VAPID_PRIVATE_KEY": "", "VAPID_SUBJECT": "", "HBT_ALLOW_FAKE_PUSH": "", "NTFY_URL": "",
		"NTFY_TOPIC_PREFIX": ""}, service.Options{})
	ctx := context.Background()
	due := t0
	_, kidID := e.courseDue(t, due)
	now := due.Add(constants.ReminderHealthStale + time.Second)
	if err := e.rt.Store.Materialise(ctx, now); err != nil {
		t.Fatal(err)
	}
	if n, err := e.rt.Store.OpenDue(ctx, now, store.Channels{}); err != nil || n != 0 {
		t.Fatalf("OpenDue opened %d deliveries with no channel (%v)", n, err)
	}
	if got, err := e.rt.Store.DueEntries(ctx, kidID, time.Hour, now, now.Add(time.Hour)); err != nil || len(got) == 0 || !got[0].DueAt.Equal(due) {
		t.Fatalf("due reminder = %+v, %v", got, err)
	}
	e.clock.set(now)
	if err := e.remindersHealth(); err != nil {
		t.Fatalf("err %v, want healthy", err)
	}
}

func TestRemindersHealthStoreDown(t *testing.T) {
	e := newEnv(t)
	if err := e.remindersHealth(); err != nil {
		t.Fatalf("open store: %v", err)
	}
	if err := e.db.Close(); err != nil {
		t.Fatal(err)
	}
	sameError(t, "closed store", e.remindersHealth(), unavailable())
}
