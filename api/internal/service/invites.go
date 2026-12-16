package service

import (
	"context"
	"database/sql"
	"errors"
	"net"
	"net/url"
	"regexp"
	"slices"
	"time"

	"connectrpc.com/connect"
	"github.com/davcs86/homelab-tenant-kit/go/acl"
	"github.com/davcs86/homelab-tenant-kit/go/identity"
	"github.com/davcs86/homelab-tenant-kit/go/identity/local"
	"github.com/davcs86/homelab-tenant-kit/go/rpc"
	"github.com/davcs86/homelab-tenant-kit/go/session"
	"github.com/davcs86/homelab-tenant-kit/go/useradmin"
	"google.golang.org/protobuf/types/known/timestamppb"

	"github.com/davcs86/happybabytracker/api/internal/auth"
	"github.com/davcs86/happybabytracker/api/internal/config"
	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/model"
	"github.com/davcs86/happybabytracker/api/internal/store"
	apiv1 "github.com/davcs86/happybabytracker/gen/happybabytracker/v1"
)

var deviceLabelRE = regexp.MustCompile(constants.DeviceLabelPattern)

// errNoParent refuses an admission whose roles do not hold parent, such as the admin group's.
var errNoParent = errors.New("service: the admitted roles do not hold parent")

// allowMode is mode_refused unless AUTH_MODE is one of allowed; it runs before any lookup, hash or limiter count.
func (s *Service) allowMode(allowed ...config.AuthMode) error {
	if slices.Contains(allowed, s.rt.Config.AuthMode) {
		return nil
	}
	return rpc.Refuse(connect.CodePermissionDenied, "mode_refused")
}

// inTx runs change in one write transaction: any error rolls back every write, the token's spend included.
func (s *Service) inTx(ctx context.Context, change func(tx *sql.Tx) error) (err error) {
	tx, err := s.db.Writer().BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() {
		if err != nil {
			_ = tx.Rollback()
		}
	}()
	if err = change(tx); err != nil {
		return err
	}
	return tx.Commit()
}

func (s *Service) PeekLink(ctx context.Context, req *connect.Request[apiv1.PeekLinkRequest]) (*connect.Response[apiv1.PeekLinkResponse], error) {
	kind, username, err := s.rt.Store.PeekToken(ctx, auth.HashToken(req.Msg.GetToken()), s.rt.Now())
	if errors.Is(err, store.ErrNotFound) {
		return nil, notFoundError()
	}
	if err != nil {
		return nil, s.internal(ctx, "peek link", err)
	}
	return connect.NewResponse(&apiv1.PeekLinkResponse{Kind: kind, Username: username}), nil
}

// RedeemLink refuses an unusable token before it hashes anything, so a bad link costs no KDF run. The spend, the
// password (local.SetPasswordTx, which ends the parent's other sessions) and the session commit together.
func (s *Service) RedeemLink(ctx context.Context, req *connect.Request[apiv1.RedeemLinkRequest]) (*connect.Response[apiv1.RedeemLinkResponse], error) {
	if err := s.allowMode(config.AuthLocal, config.AuthBoth); err != nil {
		return nil, err
	}
	if l := req.Msg.GetDeviceLabel(); l != "" && !deviceLabelRE.MatchString(l) {
		return nil, refuseInvalid("device_label")
	}
	if !s.rt.LinkLimiter.Allow("addr:" + req.Msg.GetClientAddress()) {
		return nil, rpc.Refuse(connect.CodeResourceExhausted, "rate_limited", rpc.WithRetryAfter(constants.LimiterWindow))
	}
	hash, now := auth.HashToken(req.Msg.GetToken()), s.rt.Now()
	if _, _, err := s.rt.Store.PeekToken(ctx, hash, now); errors.Is(err, store.ErrNotFound) {
		return nil, notFoundError()
	} else if err != nil {
		return nil, s.internal(ctx, "redeem link", err)
	}
	var token string
	var expires time.Time
	err := s.inTx(ctx, func(tx *sql.Tx) error {
		parentID, err := store.SpendTokenTx(ctx, tx, hash, "", now)
		if err != nil {
			return err
		}
		if err := store.AddLocalIdentityTx(ctx, tx, parentID); err != nil {
			return err
		}
		if err := local.SetPasswordTx(ctx, tx, parentID, req.Msg.GetPassword(), ""); err != nil {
			return err
		}
		token, expires, err = s.rt.Sessions.CreateTx(ctx, tx, parentID, identity.LocalIssuer, session.Meta{DeviceLabel: req.Msg.GetDeviceLabel()})
		return err
	})
	switch {
	case errors.Is(err, store.ErrNotFound):
		return nil, notFoundError()
	case errors.Is(err, local.ErrPasswordLength):
		return nil, refuseInvalid("password")
	case err != nil:
		return nil, s.internal(ctx, "redeem link", err)
	}
	return connect.NewResponse(&apiv1.RedeemLinkResponse{SessionToken: token, ExpiresAt: timestamppb.New(expires)}), nil
}

// RedeemInviteSSO spends, links, admits (parent required), ends other sessions and starts one in one transaction, so a
// refusal leaves the invite usable; a lost race to a first use is retried once, in a new transaction.
func (s *Service) RedeemInviteSSO(ctx context.Context, req *connect.Request[apiv1.RedeemInviteSSORequest]) (*connect.Response[apiv1.RedeemInviteSSOResponse], error) {
	m, c := req.Msg, req.Msg.GetClaims()
	if err := s.allowMode(config.AuthOIDC, config.AuthBoth); err != nil {
		return nil, err
	}
	switch {
	case m.GetDeviceLabel() != "" && !deviceLabelRE.MatchString(m.GetDeviceLabel()):
		return nil, refuseInvalid("device_label")
	case !validIssuer(c.GetIss()) || c.GetIss() != s.rt.OIDCIssuer:
		return nil, refuseInvalid("iss")
	case c.GetSub() == "" || len(c.GetSub()) > constants.OIDCSubjectMaxLen:
		return nil, refuseInvalid("sub")
	}
	res := identity.Result{Issuer: c.GetIss(), Subject: c.GetSub(), Username: c.GetPreferredUsername(), Groups: c.GetGroups()}
	hash := auth.HashToken(m.GetToken())
	var parentID, token string
	var expires time.Time
	redeem := func(tx *sql.Tx) error {
		var err error
		if parentID, err = store.SpendTokenTx(ctx, tx, hash, model.TokenInvite, s.rt.Now()); err != nil {
			return err
		}
		if err := identity.Link(ctx, tx, parentID, res.Issuer, res.Subject); err != nil {
			return err
		}
		if _, err := s.rt.Admin.AdmitTx(ctx, tx, res, groupPrefix); err != nil {
			return err
		}
		roles, err := acl.UserRolesTx(ctx, tx, parentID)
		if err != nil {
			return err
		}
		if !slices.Contains(roles, store.RoleParent) {
			return errNoParent
		}
		if err := identity.RevokeAll(ctx, tx, parentID); err != nil {
			return err
		}
		token, expires, err = s.rt.Sessions.CreateTx(ctx, tx, parentID, res.Issuer, session.Meta{DeviceLabel: m.GetDeviceLabel()})
		return err
	}
	err := s.inTx(ctx, redeem)
	if errors.Is(err, identity.ErrIdentityTaken) || errors.Is(err, identity.ErrLinkRequired) {
		err = s.inTx(ctx, redeem)
	}
	if parentID != "" {
		s.rt.Admin.Audit(ctx, useradmin.UserActor(parentID), "RedeemInviteSSO", parentID, err)
	}
	switch {
	case errors.Is(err, store.ErrNotFound):
		return nil, notFoundError()
	case errors.Is(err, identity.ErrIdentityTaken), errors.Is(err, identity.ErrAlreadyLinked):
		return nil, rpc.Refuse(connect.CodeAlreadyExists, "already_linked")
	case errors.Is(err, identity.ErrNoRole), errors.Is(err, acl.ErrRoleConflict), errors.Is(err, errNoParent),
		errors.Is(err, identity.ErrDisabled), errors.Is(err, identity.ErrNotLinked), errors.Is(err, identity.ErrUsernameFormat):
		return nil, rpc.Refuse(connect.CodePermissionDenied, "no_access")
	case err != nil:
		return nil, s.internal(ctx, "redeem invite", err)
	}
	return connect.NewResponse(&apiv1.RedeemInviteSSOResponse{SessionToken: token, ExpiresAt: timestamppb.New(expires)}), nil
}

// validIssuer is an https URL with a host, at most OIDCIssuerMaxLen bytes; plain http only to a loopback host, the
// kit's rule for the stub provider its end-to-end harness runs.
func validIssuer(iss string) bool {
	if len(iss) > constants.OIDCIssuerMaxLen {
		return false
	}
	u, err := url.Parse(iss)
	if err != nil || u.Host == "" {
		return false
	}
	return u.Scheme == "https" || (u.Scheme == "http" && loopbackHost(u.Hostname()))
}

func loopbackHost(host string) bool {
	if host == "localhost" {
		return true
	}
	ip := net.ParseIP(host)
	return ip != nil && ip.IsLoopback()
}
