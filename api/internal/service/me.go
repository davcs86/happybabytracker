package service

import (
	"context"
	"errors"
	"slices"

	"connectrpc.com/connect"
	"github.com/davcs86/homelab-tenant-kit/go/principal"

	"github.com/davcs86/happybabytracker/api/internal/model"
	"github.com/davcs86/happybabytracker/api/internal/store"
	apiv1 "github.com/davcs86/happybabytracker/gen/happybabytracker/v1"
)

func profile(p model.Parent) *apiv1.Profile {
	return &apiv1.Profile{Id: p.ID, Username: p.Username, DisplayName: p.DisplayName, SsoLinked: p.SSOLinked,
		Units: &apiv1.ProfileUnits{Weight: p.Units.Weight, Length: p.Units.Length, Volume: p.Units.Volume, Temp: p.Units.Temp}}
}

// pickUnit returns the unit to store: the stored one when the patch leaves it unset, else the patch if allowed.
func pickUnit(stored string, patch *string, allowed ...string) (string, bool) {
	if patch == nil {
		return stored, true
	}
	return *patch, slices.Contains(allowed, *patch)
}

func (s *Service) GetProfile(ctx context.Context, _ *connect.Request[apiv1.GetProfileRequest]) (*connect.Response[apiv1.GetProfileResponse], error) {
	p, err := s.rt.Store.ParentByID(ctx, principal.FromContext(ctx).UserID)
	if errors.Is(err, store.ErrNotFound) {
		return nil, notFoundError()
	}
	if err != nil {
		return nil, s.internal(ctx, "get profile", err)
	}
	return connect.NewResponse(&apiv1.GetProfileResponse{Profile: profile(p)}), nil
}

// UpdateProfile checks the display name, then the units in the order weight, length, volume, temp.
func (s *Service) UpdateProfile(ctx context.Context, req *connect.Request[apiv1.UpdateProfileRequest]) (*connect.Response[apiv1.UpdateProfileResponse], error) {
	id := principal.FromContext(ctx).UserID
	p, err := s.rt.Store.ParentByID(ctx, id)
	if errors.Is(err, store.ErrNotFound) {
		return nil, notFoundError()
	}
	if err != nil {
		return nil, s.internal(ctx, "update profile", err)
	}
	if req.Msg.DisplayName != nil {
		var ok bool
		if p.DisplayName, ok = cleanDisplayName(req.Msg.GetDisplayName()); !ok {
			return nil, refuseInvalid("display_name")
		}
	}
	if u := req.Msg.GetUnits(); u != nil {
		for _, c := range []struct {
			field   string
			stored  *string
			patch   *string
			allowed []string
		}{
			{"units.weight", &p.Units.Weight, u.Weight, []string{"kg", "lb"}},
			{"units.length", &p.Units.Length, u.Length, []string{"cm", "in"}},
			{"units.volume", &p.Units.Volume, u.Volume, []string{"ml", "floz"}},
			{"units.temp", &p.Units.Temp, u.Temp, []string{"c", "f"}},
		} {
			v, ok := pickUnit(*c.stored, c.patch, c.allowed...)
			if !ok {
				return nil, refuseInvalid(c.field)
			}
			*c.stored = v
		}
	}
	if err := s.rt.Store.UpdateParentProfile(ctx, id, p.DisplayName, p.Units, s.rt.Now()); err != nil {
		return nil, s.internal(ctx, "update profile", err)
	}
	return connect.NewResponse(&apiv1.UpdateProfileResponse{Profile: profile(p)}), nil
}
