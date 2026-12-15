package main

import (
	"fmt"
	"net/http"
	"time"

	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/model"
	"github.com/davcs86/happybabytracker/api/internal/store"
	"github.com/davcs86/happybabytracker/api/tools/record-goldens/golden"
)

// FullZone is the zone of the full fixture's kids; the .ics file names and the PDF dates are kid-local.
const fullZone = "America/Los_Angeles"

// run stops at the first error.
func run(steps ...func() error) error {
	for _, s := range steps {
		if err := s(); err != nil {
			return err
		}
	}
	return nil
}

// fillFull: every table holds a row, every tracker has each of its shapes, and the visits cover each .ics shape.
func fillFull(e *fixtureEnv) error {
	la, err := time.LoadLocation(fullZone)
	if err != nil {
		return err
	}
	var kid, kidTwo, antibiotic, reducer, sick, specialist, dental, nursing string
	kidPath := func(rest string) string { return "/v1/kids/" + kid + rest }
	post := func(user, rest string, body any) func() error {
		return func() error { _, err := e.create(user, kidPath(rest), body); return err }
	}
	call := func(user, method, rest string, body any) func() error {
		return func() error { _, err := e.api(user, method, kidPath(rest), body); return err }
	}
	return run(
		// accounts: the admin with a password and SSO; parent-one with both; parent-two local; parent-three SSO only;
		// parent-four invited, never redeemed.
		func() error { return e.admin("admin") },
		func() error { return e.link("admin", "admin") },
		func() error { return e.signIn("admin", "admin", "") },
		func() error { return e.parent("parent-one", "Fixture Parent One") },
		func() error { return e.redeemLocal("parent-one") },
		func() error { return e.signIn("parent", "parent-one", "Fixture phone") },
		func() error { return e.link("parent", "parent-one") },
		func() error { return e.parent("parent-two", "Fixture Parent Two") },
		func() error { return e.redeemLocal("parent-two") },
		func() error { return e.signIn("parent", "parent-two", "Fixture tablet") },
		func() error { return e.parent("parent-three", "Fixture Parent Three") },
		func() error { return e.redeemSSO("parent-three", "Fixture laptop") },
		func() error { return e.parent("parent-four", "Fixture Parent Four") },
		func() error {
			return e.st.IssueToken(e.ctx, model.TokenReset, e.ids["parent-two"], tokenHash(resetToken("parent-two")),
				e.now().Add(constants.ResetTTL))
		},
		func() error {
			_, err := e.api("parent-two", http.MethodPatch, "/v1/me", map[string]any{
				"units": map[string]string{"weight": "lb", "length": "in", "volume": "floz", "temp": "f"}})
			return err
		},

		// the kid, its grants and a module override
		func() error {
			kid, err = e.create("parent-one", "/v1/kids", map[string]any{"name": "Fixture Kid", "birth_date": "2026-02-10",
				"sex": "female", "time_zone": fullZone, "vaccine_schema": "us", "gestation_weeks": 38, "gestation_days": 2})
			return err
		},
		call("parent-one", http.MethodPut, "/access/parent-two", map[string]any{"role": "guardian"}),
		call("parent-one", http.MethodPut, "/access/parent-three", map[string]any{"role": "caregiver"}),
		call("parent-one", http.MethodPut, "/modules/tummy", map[string]any{"enabled": true}),

		// a second kid, of parent-two only, with a module switched off and one switched on
		func() error {
			kidTwo, err = e.create("parent-two", "/v1/kids", map[string]any{"name": "Fixture Kid Two",
				"birth_date": "2024-05-20", "sex": "male", "time_zone": "UTC"})
			return err
		},
		func() error {
			_, err := e.api("parent-two", http.MethodPut, "/v1/kids/"+kidTwo+"/modules/milestones", map[string]any{"enabled": false})
			return err
		},
		func() error {
			_, err := e.api("parent-two", http.MethodPut, "/v1/kids/"+kidTwo+"/modules/bottles", map[string]any{"enabled": true})
			return err
		},
		func() error {
			_, err := e.create("parent-two", "/v1/kids/"+kidTwo+"/diapers", map[string]any{"at": at(time.UTC, "2026-11-29 08:00"), "kind": "wet"})
			return err
		},

		// bottles: simple, advanced (one source per content), fluid ounces, other
		post("parent-one", "/bottles", map[string]any{"at": at(la, "2026-11-20 07:30"), "contents": []string{"formula"},
			"volume": amount("ml", 120), "note": "Fixture bottle note"}),
		post("parent-one", "/bottles", map[string]any{"at": at(la, "2026-11-20 11:00"), "contents": []string{"breast_milk", "formula"},
			"sources": map[string]any{"unit": "ml", "amounts": map[string]int{"breast_milk": 60, "formula": 90}}}),
		post("parent-two", "/bottles", map[string]any{"at": at(la, "2026-11-21 08:15"), "contents": []string{"cow_milk"},
			"volume": amount("floz", 400)}),
		post("parent-three", "/bottles", map[string]any{"at": at(la, "2026-11-21 15:00"), "contents": []string{"other"},
			"volume": amount("ml", 30)}),

		// nursing: finished with both sides and weights
		post("parent-one", "/nursing", map[string]any{"started_at": at(la, "2026-11-22 06:00"), "ended_at": at(la, "2026-11-22 06:20"),
			"left_seconds": 600, "right_seconds": 540, "weight_before": amount("kg", 7200), "weight_after": amount("kg", 7260),
			"note": "Fixture nursing note"}),

		// pumping: simple, advanced
		post("parent-two", "/pumping", map[string]any{"started_at": at(la, "2026-11-22 09:00"), "duration_seconds": 900,
			"volume": amount("ml", 90), "side": "both"}),
		post("parent-two", "/pumping", map[string]any{"started_at": at(la, "2026-11-23 09:00"), "duration_seconds": 600,
			"sides": map[string]any{"unit": "floz", "amounts": map[string]int{"left": 200, "right": 150}}, "note": "Fixture pumping note"}),

		// diapers: every kind
		post("parent-one", "/diapers", map[string]any{"at": at(la, "2026-11-24 07:00"), "kind": "wet"}),
		post("parent-one", "/diapers", map[string]any{"at": at(la, "2026-11-24 10:00"), "kind": "dirty", "note": "Fixture diaper note"}),
		post("parent-three", "/diapers", map[string]any{"at": at(la, "2026-11-24 13:00"), "kind": "both"}),
		post("parent-three", "/diapers", map[string]any{"at": at(la, "2026-11-24 16:00"), "kind": "dry"}),

		// sleep and tummy time, finished
		post("parent-one", "/sleep", map[string]any{"started_at": at(la, "2026-11-24 13:30"), "ended_at": at(la, "2026-11-24 15:00"), "note": "nap"}),
		post("parent-one", "/sleep", map[string]any{"started_at": at(la, "2026-11-24 19:30"), "ended_at": at(la, "2026-11-25 06:10")}),
		post("parent-two", "/tummy", map[string]any{"started_at": at(la, "2026-11-25 10:00"), "ended_at": at(la, "2026-11-25 10:15"),
			"note": "Fixture tummy note"}),

		// meals
		post("parent-one", "/meals", map[string]any{"at": at(la, "2026-11-25 12:00"), "what": "Fixture puree", "reaction": "liked it",
			"note": "Fixture meal note"}),
		post("parent-three", "/meals", map[string]any{"at": at(la, "2026-11-26 12:00"), "what": "Fixture cereal"}),

		// milestones: a catalog item and a custom one
		post("parent-one", "/milestones", map[string]any{"item": "2m-se-calms-down-when", "reached_on": "2026-04-15"}),
		post("parent-two", "/milestones", map[string]any{"text": "Fixture custom milestone", "reached_on": "2026-11-20",
			"note": "Fixture milestone note"}),

		// growth
		post("parent-one", "/growth", map[string]any{"measured_on": "2026-09-15", "weight": amount("kg", 6400),
			"length": amount("cm", 640), "head": amount("cm", 420), "note": "Fixture growth note"}),
		post("parent-two", "/growth", map[string]any{"measured_on": "2026-11-15", "weight": amount("lb", 1610)}),

		// vaccination: one antigen with a lot, a combination product, a dismissed line
		post("parent-one", "/vaccinations", map[string]any{"given_on": "2026-02-10", "antigens": []string{"hepatitis_b"},
			"lot": "FIXTURE-LOT-1", "note": "Fixture vaccination note"}),
		post("parent-one", "/vaccinations", map[string]any{"given_on": "2026-04-12", "product": "hexavalent",
			"antigens": []string{"diphtheria", "tetanus", "pertussis", "polio", "hib", "hepatitis_b"}}),
		call("parent-one", http.MethodPut, "/vaccine-dismissals/rsv-1", map[string]any{"reason": "not_needed"}),

		// symptoms: plain, fever, other
		post("parent-one", "/symptoms", map[string]any{"at": at(la, "2026-11-26 08:00"), "symptom": "cough", "severity": "mild"}),
		post("parent-two", "/symptoms", map[string]any{"at": at(la, "2026-11-26 20:00"), "symptom": "fever", "severity": "moderate",
			"temperature": amount("f", 10130), "method": "rectal", "note": "Fixture symptom note"}),
		post("parent-three", "/symptoms", map[string]any{"at": at(la, "2026-11-27 09:00"), "symptom": "other",
			"other_text": "Fixture other symptom"}),

		// medication: a times course with an end, an every-hours course later stopped, an unscheduled course; doses
		func() error {
			antibiotic, err = e.create("parent-one", kidPath("/medications"), map[string]any{"name": "Fixture antibiotic",
				"dose": "2.5 ml", "schedule": map[string]any{"kind": "times", "times": []string{"08:00", "20:00"}},
				"start_at": at(la, "2026-11-27 08:00"), "end_on": "2026-12-06", "note": "Fixture medication note"})
			return err
		},
		func() error {
			reducer, err = e.create("parent-two", kidPath("/medications"), map[string]any{"name": "Fixture fever reducer",
				"dose": "4 ml", "schedule": map[string]any{"kind": "every", "hours": 6}, "start_at": at(la, "2026-11-26 20:00")})
			return err
		},
		func() error {
			_, err := e.api("parent-two", http.MethodPatch, kidPath("/medications/"+reducer), map[string]any{"active": false})
			return err
		},
		post("parent-one", "/medications", map[string]any{"name": "Fixture vitamin", "dose": "1 drop",
			"schedule": map[string]any{"kind": "none"}, "start_at": at(la, "2026-11-01 09:00")}),
		func() error {
			_, err := e.create("parent-one", kidPath("/medication-doses"), map[string]any{"medication": antibiotic,
				"given_at": at(la, "2026-11-27 08:05"), "amount": "2.5 ml"})
			return err
		},
		func() error {
			_, err := e.create("parent-three", kidPath("/medication-doses"), map[string]any{"medication": antibiotic,
				"given_at": at(la, "2026-11-27 20:10"), "note": "Fixture dose note"})
			return err
		},
		func() error {
			_, err := e.create("parent-two", kidPath("/medication-doses"), map[string]any{"medication": reducer,
				"given_at": at(la, "2026-11-26 20:05"), "amount": "4 ml"})
			return err
		},

		// visits, one per kind: each .ics shape (testdata/goldens/ics)
		func() error {
			sick, err = e.create("parent-one", kidPath("/visits"), map[string]any{"starts_at": at(la, "2026-11-26 15:00"),
				"duration_min": 30, "kind": "sick", "provider": "Dr. Fixture", "location": "Fixture Clinic", "note": "Fever check"})
			return err
		},
		func() error {
			_, err := e.api("parent-one", http.MethodPost, kidPath("/visits/"+sick+"/outcome"), map[string]any{"revision": 0,
				"outcome_notes": "Fixture outcome notes",
				"growth":        map[string]any{"weight": amount("kg", 7250)},
				"vaccinations":  []any{map[string]any{"antigens": []string{"influenza"}, "lot": "FIXTURE-LOT-2"}},
				"medications": []any{map[string]any{"name": "Fixture outcome medication", "dose": "5 ml",
					"schedule": map[string]any{"kind": "none"}}}})
			return err
		},
		post("parent-three", "/visits", map[string]any{"starts_at": at(la, "2026-11-28 22:40"), "duration_min": 90,
			"kind": "emergency", "location": "Fixture Emergency Room"}),
		post("parent-one", "/visits", map[string]any{"starts_at": at(la, "2026-12-18 09:30"), "duration_min": 45,
			"kind": "well_child", "provider": "Dr. Fixture", "location": "Fixture Clinic, Suite 2", "note": "10-month check"}),
		post("parent-two", "/visits", map[string]any{"starts_at": at(la, "2026-12-21 19:15"), "kind": "other"}),
		func() error {
			dental, err = e.create("parent-one", kidPath("/visits"), map[string]any{"starts_at": at(la, "2026-12-28 14:00"),
				"kind": "dental", "provider": "Fixture Dental"})
			return err
		},
		func() error {
			_, err := e.api("parent-one", http.MethodPatch, kidPath("/visits/"+dental), map[string]any{"cancelled": true})
			return err
		},
		func() error {
			specialist, err = e.create("parent-one", kidPath("/visits"), map[string]any{"starts_at": at(la, "2027-01-05 10:00"),
				"kind": "specialist", "provider": `Dr. Comma, Semi; Back\slash`,
				"location": "Clínica Ficticia — Edificio Norte, Planta 3, Consultorio 12, Avenida Ejemplo 123, Ciudad Ficticia",
				"note":     "Line one\nLine two; with, punctuation"})
			return err
		},
		func() error {
			_, err := e.api("parent-one", http.MethodPatch, kidPath("/visits/"+specialist),
				map[string]any{"starts_at": at(la, "2027-01-07 11:30"), "duration_min": 60})
			return err
		},

		// Web Push and ntfy for parent-one, opted in for the kid (the edge runs neither, but the tables are carried)
		func() error {
			d, _, err := e.st.UpsertDevice(e.ctx, e.ids["parent-one"], "https://push.example.test/fixture/parent-one",
				fixtureP256DH, fixturePushAuth, "Fixture phone", e.now())
			if err != nil {
				return err
			}
			e.tick()
			return e.st.SetPushOptin(e.ctx, kid, e.ids["parent-one"], d.ID)
		},
		func() error {
			if _, _, err := e.st.SetNtfyTopic(e.ctx, e.ids["parent-one"], golden.NtfyPrefix, false, e.now()); err != nil {
				return err
			}
			e.tick()
			return e.st.SetNtfyOptin(e.ctx, kid, e.ids["parent-one"])
		},

		// running timers: a nursing session switched to the right side, then a sleep
		func() error {
			nursing, err = e.create("parent-one", kidPath("/nursing"), map[string]any{"side": "left"})
			return err
		},
		func() error {
			_, err := e.api("parent-one", http.MethodPost, kidPath("/nursing/"+nursing+"/side"), map[string]any{"side": "right"})
			return err
		},
		post("parent-two", "/sleep", map[string]any{}),

		// reminders, as the worker's tick leaves them: the antibiotic's 08:00 dose due, one send settled, one to retry
		func() error { return e.reminders(time.Date(2026, 12, 1, 8, 1, 0, 0, la)) },
	)
}

// reminders runs the worker's store calls once at due: materialise, open, claim, then one sent and one retried.
func (e *fixtureEnv) reminders(due time.Time) error {
	if err := e.st.Materialise(e.ctx, e.now()); err != nil {
		return err
	}
	e.clk.Set(due)
	n, err := e.st.OpenDue(e.ctx, e.now(), store.Channels{Push: true, Ntfy: true})
	if err != nil {
		return err
	}
	if n != 2 {
		return fmt.Errorf("opened %d deliveries, want one per channel", n)
	}
	got, err := e.st.ClaimDeliveries(e.ctx, e.now(), 10)
	if err != nil {
		return err
	}
	if len(got) != 2 {
		return fmt.Errorf("claimed %d deliveries, want 2", len(got))
	}
	e.tick()
	if err := e.st.SettleDelivery(e.ctx, got[0].ID, store.Settle{Outcome: store.OutcomeSent}, e.now()); err != nil {
		return err
	}
	return e.st.SettleDelivery(e.ctx, got[1].ID, store.Settle{Outcome: store.OutcomeRetry}, e.now())
}

// fixtureP256DH is the P-256 generator point, uncompressed and base64url: a valid public key that is nobody's.
// fixturePushAuth is 16 zero-free bytes, base64url. Neither is a secret.
const (
	fixtureP256DH   = "BGsX0fLhLEJH-Lzm5WOkQPJ3A32BLeszoPShOUXYmMKWT-NC4v4af5uO5-tKfA-eFivOM1drMV7Oy7ZAaDe_UfU"
	fixturePushAuth = "AQIDBAUGBwgJCgsMDQ4PEA"
)

// fillAccounts: every account shape the import must carry or refuse to rename (testdata/legacy/README.md).
func fillAccounts(e *fixtureEnv) error {
	var kidA, kidB string
	grant := func(actor string, kid *string, user, role string) func() error {
		return func() error {
			_, err := e.api(actor, http.MethodPut, "/v1/kids/"+*kid+"/access/"+user, map[string]any{"role": role})
			return err
		}
	}
	return run(
		func() error { return e.admin("admin") },
		func() error { return e.link("admin", "admin") },
		func() error { return e.signIn("admin", "admin", "") },

		func() error { return e.parent("parent-linked", "Fixture Linked") },
		func() error { return e.redeemLocal("parent-linked") },
		func() error { return e.signIn("parent", "parent-linked", "Fixture phone") },
		func() error { return e.link("parent", "parent-linked") },

		func() error { return e.parent("parent-local", "Fixture Local") },
		func() error { return e.redeemLocal("parent-local") },
		func() error { return e.signIn("parent", "parent-local", "Fixture tablet") },

		func() error { return e.parent("parent-sso", "Fixture SSO") },
		func() error { return e.redeemSSO("parent-sso", "Fixture laptop") },

		func() error { return e.parent("parent-caregiver", "Fixture Caregiver") },
		func() error { return e.redeemLocal("parent-caregiver") },
		func() error {
			return e.st.IssueToken(e.ctx, model.TokenReset, e.ids["parent-caregiver"], tokenHash(resetToken("parent-caregiver")),
				e.now().Add(constants.ResetTTL))
		},

		func() error { return e.parent("parent-invited", "Fixture Invited") },

		func() error { return e.parent("parent-disabled-sso", "Fixture Disabled SSO") },
		func() error { return e.redeemSSO("parent-disabled-sso", "Fixture phone") },
		func() error { return e.parent("parent-disabled-local", "Fixture Disabled Local") },
		func() error { return e.redeemLocal("parent-disabled-local") },
		func() error { return e.signIn("parent", "parent-disabled-local", "") },

		// names the kit's username rule refuses (decision 21): a leading '_', '.' or '-'; two collide once stripped
		func() error { return e.parent("_parent-local", "Fixture Underscore") },
		func() error { return e.redeemLocal("_parent-local") },
		func() error { return e.parent(".dotted", "Fixture Dotted") },
		func() error { return e.redeemSSO(".dotted", "Fixture phone") },
		func() error { return e.parent("-admin", "Fixture Dash") },

		// kid A: two guardians, a caregiver-only parent and a disabled caregiver
		func() error {
			id, err := e.create("parent-linked", "/v1/kids", map[string]any{"name": "Fixture Kid A", "birth_date": "2026-01-15",
				"sex": "female", "time_zone": "UTC"})
			kidA = id
			return err
		},
		grant("parent-linked", &kidA, "parent-local", "guardian"),
		grant("parent-linked", &kidA, "parent-caregiver", "caregiver"),
		grant("parent-linked", &kidA, "parent-disabled-sso", "caregiver"),

		// kid B: the SSO-only guardian, a guardian who never redeemed an invite, and a disabled guardian
		func() error {
			id, err := e.create("parent-sso", "/v1/kids", map[string]any{"name": "Fixture Kid B", "birth_date": "2025-06-01",
				"sex": "male", "time_zone": "Europe/Madrid"})
			kidB = id
			return err
		},
		grant("parent-sso", &kidB, "parent-invited", "guardian"),
		grant("parent-sso", &kidB, "parent-disabled-local", "guardian"),
		func() error {
			_, err := e.create("parent-local", "/v1/kids/"+kidA+"/diapers", map[string]any{"at": at(time.UTC, "2026-11-30 08:00"), "kind": "wet"})
			return err
		},

		func() error { return e.disable("parent-disabled-sso") },
		func() error { return e.disable("parent-disabled-local") },
	)
}
