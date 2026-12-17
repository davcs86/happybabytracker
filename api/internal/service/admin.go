package service

import (
	"context"
	"database/sql"
	"errors"
	"strings"
	"time"
	"unicode/utf8"

	"connectrpc.com/connect"
	"github.com/davcs86/homelab-tenant-kit/go/identity"
	"github.com/davcs86/homelab-tenant-kit/go/principal"
	"github.com/davcs86/homelab-tenant-kit/go/rpc"
	"github.com/davcs86/homelab-tenant-kit/go/useradmin"
	"google.golang.org/protobuf/types/known/timestamppb"

	"github.com/davcs86/happybabytracker/api/internal/auth"
	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/model"
	"github.com/davcs86/happybabytracker/api/internal/store"
	apiv1 "github.com/davcs86/happybabytracker/gen/happybabytracker/v1"
)

// notFoundError is every "no such record" answer, the same bytes whether the record is missing or someone else's.
func notFoundError() error { return connect.NewError(connect.CodeNotFound, errors.New("not found")) }

// refuseInvalid names the request field the method's own rules refuse.
func refuseInvalid(field string) error {
	return rpc.Refuse(connect.CodeInvalidArgument, "invalid", rpc.WithField(field))
}

// cleanDisplayName trims the name and counts code points, not bytes.
func cleanDisplayName(s string) (string, bool) {
	s = strings.TrimSpace(s)
	n := utf8.RuneCountInString(s)
	return s, n >= constants.DisplayNameMinLen && n <= constants.DisplayNameMaxLen
}

func adminParent(p model.Parent) *apiv1.AdminParent {
	return &apiv1.AdminParent{Id: p.ID, Username: p.Username, DisplayName: p.DisplayName, Disabled: p.Disabled,
		HasPassword: p.HasPassword, SsoLinked: p.SSOLinked, CreatedAt: timestamppb.New(p.CreatedAt)}
}

// linkTTL is the lifetime a link of that kind was issued with; the token table keeps only the expiry.
func linkTTL(kind string) time.Duration {
	if kind == model.TokenReset {
		return constants.ResetTTL
	}
	return constants.InviteTTL
}

// newLink returns a fresh one-time token, its hash, and the link the admin hands to the parent.
func (s *Service) newLink(kind string) (link string, hash []byte, err error) {
	token, hash, err := auth.NewToken()
	if err != nil {
		return "", nil, err
	}
	path := "/invite/"
	if kind == model.TokenReset {
		path = "/reset/"
	}
	return s.rt.Config.PublicOrigin + path + token, hash, nil
}

func (s *Service) ListParents(ctx context.Context, _ *connect.Request[apiv1.ListParentsRequest]) (*connect.Response[apiv1.ListParentsResponse], error) {
	st := s.rt.Store
	parents, err := st.ListParents(ctx)
	if err != nil {
		return nil, s.internal(ctx, "list parents", err)
	}
	active, err := st.ParentActivity(ctx)
	if err != nil {
		return nil, s.internal(ctx, "list parents", err)
	}
	links, err := st.PendingLinks(ctx)
	if err != nil {
		return nil, s.internal(ctx, "list parents", err)
	}
	res := &apiv1.ListParentsResponse{Parents: make([]*apiv1.AdminParent, len(parents))}
	for i, p := range parents {
		row := adminParent(p)
		if at, ok := active[p.ID]; ok {
			row.LastActiveAt = timestamppb.New(at)
		}
		if l, ok := links[p.ID]; ok {
			row.Link = &apiv1.PendingLink{Kind: l.Kind, IssuedAt: timestamppb.New(l.ExpiresAt.Add(-linkTTL(l.Kind))),
				ExpiresAt: timestamppb.New(l.ExpiresAt)}
		}
		res.Parents[i] = row
	}
	return connect.NewResponse(res), nil
}

// CreateParent creates the kit user holding parent (roles.yaml's rules applied first), the profile and the invite in
// one transaction.
func (s *Service) CreateParent(ctx context.Context, req *connect.Request[apiv1.CreateParentRequest]) (*connect.Response[apiv1.CreateParentResponse], error) {
	username, ok := auth.NormalizeUsername(req.Msg.GetUsername())
	if !ok {
		return nil, refuseInvalid("username")
	}
	name, ok := cleanDisplayName(req.Msg.GetDisplayName())
	if !ok {
		return nil, refuseInvalid("display_name")
	}
	link, hash, err := s.newLink(model.TokenInvite)
	if err != nil {
		return nil, s.internal(ctx, "create parent", err)
	}
	now := s.rt.Now()
	expires := now.Add(constants.InviteTTL)
	parent, err := s.rt.Store.CreateParentInvited(ctx, username, name, hash, expires, now)
	switch {
	case errors.Is(err, store.ErrConflict):
		return nil, rpc.Refuse(connect.CodeAlreadyExists, "username_taken")
	case errors.Is(err, identity.ErrUsernameFormat):
		return nil, refuseInvalid("username")
	case err != nil:
		return nil, s.internal(ctx, "create parent", err)
	}
	return connect.NewResponse(&apiv1.CreateParentResponse{Parent: adminParent(parent), InviteUrl: link,
		ExpiresAt: timestamppb.New(expires)}), nil
}

// IssueResetLink issues an invite instead when the parent has never set a password; the response field says which.
func (s *Service) IssueResetLink(ctx context.Context, req *connect.Request[apiv1.IssueResetLinkRequest]) (*connect.Response[apiv1.IssueResetLinkResponse], error) {
	parent, err := s.rt.Store.ParentByID(ctx, req.Msg.GetParentId())
	if errors.Is(err, store.ErrNotFound) {
		return nil, notFoundError()
	}
	if err != nil {
		return nil, s.internal(ctx, "issue reset link", err)
	}
	kind := model.TokenReset
	if !parent.HasPassword {
		kind = model.TokenInvite
	}
	link, hash, err := s.newLink(kind)
	if err != nil {
		return nil, s.internal(ctx, "issue reset link", err)
	}
	expires := s.rt.Now().Add(linkTTL(kind))
	if err := s.rt.Store.IssueToken(ctx, kind, parent.ID, hash, expires); err != nil {
		return nil, s.internal(ctx, "issue reset link", err)
	}
	res := &apiv1.IssueResetLinkResponse{ExpiresAt: timestamppb.New(expires)}
	if kind == model.TokenInvite {
		res.InviteUrl = link
	} else {
		res.ResetUrl = link
	}
	return connect.NewResponse(res), nil
}

// SetParentDisabled runs the kit's disable in Guarded, so the pre-change hook (the last-guardian rule) and the
// role-loss hook (sessions, push devices and ntfy topic) run in its transaction.
func (s *Service) SetParentDisabled(ctx context.Context, req *connect.Request[apiv1.SetParentDisabledRequest]) (*connect.Response[apiv1.SetParentDisabledResponse], error) {
	id, disabled := req.Msg.GetParentId(), req.Msg.GetDisabled()
	err := s.rt.Admin.Guarded(ctx, useradmin.UserActor(principal.FromContext(ctx).UserID), "SetParentDisabled", id,
		func(tx *sql.Tx) error {
			if err := store.IsParentTx(ctx, tx, id); err != nil {
				return err
			}
			return s.rt.Admin.SetDisabledTx(ctx, tx, id, disabled)
		})
	if err != nil {
		return nil, s.parentChangeFailed(ctx, "set parent disabled", err)
	}
	return connect.NewResponse(&apiv1.SetParentDisabledResponse{}), nil
}

// UnlinkParent runs the kit's unlink of each single sign-on identity in Guarded: the last one runs the pre-change hook
// and the role-loss hook, and clears the parent's roles. With none linked it ends the sessions, push devices and ntfy
// topic as legacy did, keeping the roles and running no hook (spec 2026-12-09 §8.3).
func (s *Service) UnlinkParent(ctx context.Context, req *connect.Request[apiv1.UnlinkParentRequest]) (*connect.Response[apiv1.UnlinkParentResponse], error) {
	id := req.Msg.GetParentId()
	err := s.rt.Admin.Guarded(ctx, useradmin.UserActor(principal.FromContext(ctx).UserID), "UnlinkParent", id,
		func(tx *sql.Tx) error {
			if err := store.IsParentTx(ctx, tx, id); err != nil {
				return err
			}
			issuers, err := store.NonLocalIssuersTx(ctx, tx, id)
			if err != nil {
				return err
			}
			if len(issuers) == 0 {
				return store.EndParentAccessTx(ctx, tx, id)
			}
			for _, iss := range issuers {
				if err := s.rt.Admin.UnlinkTx(ctx, tx, id, iss); err != nil {
					return err
				}
			}
			return nil
		})
	if err != nil {
		return nil, s.parentChangeFailed(ctx, "unlink parent", err)
	}
	return connect.NewResponse(&apiv1.UnlinkParentResponse{}), nil
}

// parentChangeFailed answers a guarded change to a parent; the admin learns nothing about which kid.
func (s *Service) parentChangeFailed(ctx context.Context, op string, err error) error {
	switch {
	case errors.Is(err, store.ErrNotFound), errors.Is(err, identity.ErrNoUser):
		return notFoundError()
	case errors.Is(err, store.ErrLastGuardian):
		return rpc.Refuse(connect.CodeFailedPrecondition, "sole_guardian")
	}
	return s.internal(ctx, op, err)
}

// CountKidsWithoutActiveGuardian counts, never names, the kids left without an active guardian (only LLDAP removal
// leaves one: spec 2026-12-09 §8.3).
func (s *Service) CountKidsWithoutActiveGuardian(ctx context.Context, _ *connect.Request[apiv1.CountKidsWithoutActiveGuardianRequest]) (*connect.Response[apiv1.CountKidsWithoutActiveGuardianResponse], error) {
	n, err := s.rt.Store.KidsWithoutActiveGuardian(ctx, s.rt.Now())
	if err != nil {
		return nil, s.internal(ctx, "count kids without an active guardian", err)
	}
	return connect.NewResponse(&apiv1.CountKidsWithoutActiveGuardianResponse{Count: uint32(n)}), nil
}
