package service

import (
	"context"
	"encoding/base64"
	"errors"
	"net/url"
	"strings"
	"unicode/utf8"

	"connectrpc.com/connect"
	"github.com/davcs86/homelab-tenant-kit/go/principal"
	"github.com/davcs86/homelab-tenant-kit/go/rpc"
	"google.golang.org/protobuf/types/known/timestamppb"

	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/model"
	"github.com/davcs86/happybabytracker/api/internal/push"
	"github.com/davcs86/happybabytracker/api/internal/store"
	apiv1 "github.com/davcs86/happybabytracker/gen/happybabytracker/v1"
)

// pushEnabled is the one test of "Web Push is on": a sender and the public key it serves.
func (s *Service) pushEnabled() bool { return s.rt.Push != nil && s.rt.VAPIDPublicKey != "" }

func refusePushOff() error { return rpc.Refuse(connect.CodeFailedPrecondition, "push_unavailable") }

func refuseNtfyOff() error { return rpc.Refuse(connect.CodeFailedPrecondition, "ntfy_unavailable") }

func pushDevice(d model.PushDevice) *apiv1.PushDevice {
	return &apiv1.PushDevice{Id: d.ID, Label: d.Label, CreatedAt: timestamppb.New(d.CreatedAt), Kids: d.Kids}
}

func cleanLabel(s *string) (string, bool) {
	if s == nil {
		return "", false
	}
	label := strings.TrimSpace(*s)
	n := utf8.RuneCountInString(label)
	return label, n >= 1 && n <= constants.PushLabelMaxLen
}

func (s *Service) GetPushState(context.Context, *connect.Request[apiv1.GetPushStateRequest]) (*connect.Response[apiv1.GetPushStateResponse], error) {
	if !s.pushEnabled() {
		return connect.NewResponse(&apiv1.GetPushStateResponse{}), nil
	}
	return connect.NewResponse(&apiv1.GetPushStateResponse{Enabled: true, PublicKey: s.rt.VAPIDPublicKey}), nil
}

func (s *Service) ListPushDevices(ctx context.Context, _ *connect.Request[apiv1.ListPushDevicesRequest]) (*connect.Response[apiv1.ListPushDevicesResponse], error) {
	devices, err := s.rt.Store.Devices(ctx, principal.FromContext(ctx).UserID)
	if err != nil {
		return nil, s.internal(ctx, "list push devices", err)
	}
	res := &apiv1.ListPushDevicesResponse{Devices: make([]*apiv1.PushDevice, len(devices))}
	for i, d := range devices {
		res.Devices[i] = pushDevice(d)
	}
	return connect.NewResponse(res), nil
}

// UpsertPushDevice checks endpoint, keys, label in that order and stores the keys as canonical unpadded base64url.
// An unset label keeps a known device's name.
func (s *Service) UpsertPushDevice(ctx context.Context, req *connect.Request[apiv1.UpsertPushDeviceRequest]) (*connect.Response[apiv1.UpsertPushDeviceResponse], error) {
	if !s.pushEnabled() {
		return nil, refusePushOff()
	}
	endpoint := req.Msg.GetEndpoint()
	var err error
	if s.rt.Config.AllowFakePush {
		err = push.ValidateEndpointSyntax(endpoint)
	} else {
		err = push.ValidateEndpoint(ctx, s.rt.Resolver, endpoint)
	}
	if err != nil {
		return nil, refuseInvalid("endpoint")
	}
	keys := req.Msg.GetKeys()
	if keys == nil {
		return nil, refuseInvalid("keys")
	}
	p256dh, auth, err := push.ParseKeys(keys.GetP256Dh(), keys.GetAuth())
	if err != nil {
		return nil, refuseInvalid("keys")
	}
	label := ""
	if req.Msg.Label != nil {
		var ok bool
		if label, ok = cleanLabel(req.Msg.Label); !ok {
			return nil, refuseInvalid("label")
		}
	}
	enc := base64.RawURLEncoding
	dev, created, err := s.rt.Store.UpsertDevice(ctx, principal.FromContext(ctx).UserID, canonicalEndpoint(endpoint),
		enc.EncodeToString(p256dh), enc.EncodeToString(auth), label, s.rt.Now())
	switch {
	case errors.Is(err, store.ErrConflict):
		return nil, rpc.Refuse(connect.CodeResourceExhausted, "limit")
	case errors.Is(err, store.ErrNotFound):
		return nil, notFoundError()
	case err != nil:
		return nil, s.internal(ctx, "upsert push device", err)
	}
	return connect.NewResponse(&apiv1.UpsertPushDeviceResponse{Device: pushDevice(dev), Created: created}), nil
}

// canonicalEndpoint lowercases the scheme and host, drops trailing dots and an explicit :443, and keeps the rest as sent.
// The endpoint must already have passed validation, which runs on the original input.
func canonicalEndpoint(endpoint string) string {
	u, err := url.Parse(endpoint)
	if err != nil {
		return endpoint
	}
	start := strings.Index(endpoint, "://") + len("://")
	end := len(endpoint)
	if i := strings.IndexAny(endpoint[start:], "/?#"); i >= 0 {
		end = start + i
	}
	host := strings.TrimRight(strings.ToLower(u.Hostname()), ".")
	if p := u.Port(); p != "" && p != "443" {
		host += ":" + p
	}
	return "https://" + host + endpoint[end:]
}

// RenamePushDevice answers a device that is not the caller's as a missing one.
func (s *Service) RenamePushDevice(ctx context.Context, req *connect.Request[apiv1.RenamePushDeviceRequest]) (*connect.Response[apiv1.RenamePushDeviceResponse], error) {
	if !s.pushEnabled() {
		return nil, refusePushOff()
	}
	label, ok := cleanLabel(req.Msg.Label)
	if !ok {
		return nil, refuseInvalid("label")
	}
	dev, err := s.rt.Store.RenameDevice(ctx, principal.FromContext(ctx).UserID, req.Msg.GetDeviceId(), label, s.rt.Now())
	if errors.Is(err, store.ErrNotFound) {
		return nil, notFoundError()
	}
	if err != nil {
		return nil, s.internal(ctx, "rename push device", err)
	}
	return connect.NewResponse(&apiv1.RenamePushDeviceResponse{Device: pushDevice(dev)}), nil
}

// DeletePushDevice works while Web Push is off, and answers a device that is not the caller's as a missing one.
func (s *Service) DeletePushDevice(ctx context.Context, req *connect.Request[apiv1.DeletePushDeviceRequest]) (*connect.Response[apiv1.DeletePushDeviceResponse], error) {
	err := s.rt.Store.DeleteDevice(ctx, principal.FromContext(ctx).UserID, req.Msg.GetDeviceId())
	if errors.Is(err, store.ErrNotFound) {
		return nil, notFoundError()
	}
	if err != nil {
		return nil, s.internal(ctx, "delete push device", err)
	}
	return connect.NewResponse(&apiv1.DeletePushDeviceResponse{}), nil
}

// ntfyState is the parent's state while ntfy is on; t is nil without a topic.
func (s *Service) ntfyState(t *model.NtfyTopic) *apiv1.NtfyState {
	v := &apiv1.NtfyState{Enabled: true, Server: s.rt.Config.Ntfy.PublicURL, Kids: []string{}}
	if v.Server == "" {
		v.Server = s.rt.Config.Ntfy.URL
	}
	if t != nil {
		topic := t.Topic
		v.HasTopic, v.Topic, v.Kids = true, &topic, t.Kids
	}
	return v
}

// GetNtfyState while ntfy is off says only whether a topic is still stored, never the topic.
func (s *Service) GetNtfyState(ctx context.Context, _ *connect.Request[apiv1.GetNtfyStateRequest]) (*connect.Response[apiv1.GetNtfyStateResponse], error) {
	t, err := s.rt.Store.NtfyTopic(ctx, principal.FromContext(ctx).UserID)
	switch {
	case !s.rt.Config.NtfyEnabled && (err == nil || errors.Is(err, store.ErrNotFound)):
		return connect.NewResponse(&apiv1.GetNtfyStateResponse{Ntfy: &apiv1.NtfyState{HasTopic: err == nil}}), nil
	case errors.Is(err, store.ErrNotFound):
		return connect.NewResponse(&apiv1.GetNtfyStateResponse{Ntfy: s.ntfyState(nil)}), nil
	case err != nil:
		return nil, s.internal(ctx, "get ntfy state", err)
	}
	return connect.NewResponse(&apiv1.GetNtfyStateResponse{Ntfy: s.ntfyState(&t)}), nil
}

// EnableNtfy keeps an existing topic.
func (s *Service) EnableNtfy(ctx context.Context, _ *connect.Request[apiv1.EnableNtfyRequest]) (*connect.Response[apiv1.EnableNtfyResponse], error) {
	t, created, err := s.setNtfyTopic(ctx, false)
	if err != nil {
		return nil, err
	}
	return connect.NewResponse(&apiv1.EnableNtfyResponse{Ntfy: s.ntfyState(&t), Created: created}), nil
}

// RegenerateNtfyTopic answers a caller without a topic as a missing one.
func (s *Service) RegenerateNtfyTopic(ctx context.Context, _ *connect.Request[apiv1.RegenerateNtfyTopicRequest]) (*connect.Response[apiv1.RegenerateNtfyTopicResponse], error) {
	t, _, err := s.setNtfyTopic(ctx, true)
	if err != nil {
		return nil, err
	}
	return connect.NewResponse(&apiv1.RegenerateNtfyTopicResponse{Ntfy: s.ntfyState(&t)}), nil
}

func (s *Service) setNtfyTopic(ctx context.Context, regenerate bool) (model.NtfyTopic, bool, error) {
	if !s.rt.Config.NtfyEnabled {
		return model.NtfyTopic{}, false, refuseNtfyOff()
	}
	t, created, err := s.rt.Store.SetNtfyTopic(ctx, principal.FromContext(ctx).UserID, s.rt.Config.Ntfy.TopicPrefix, regenerate, s.rt.Now())
	if errors.Is(err, store.ErrNotFound) {
		return model.NtfyTopic{}, false, notFoundError()
	}
	if err != nil {
		return model.NtfyTopic{}, false, s.internal(ctx, "set ntfy topic", err)
	}
	return t, created, nil
}

// DeleteNtfyTopic works while ntfy is off.
func (s *Service) DeleteNtfyTopic(ctx context.Context, _ *connect.Request[apiv1.DeleteNtfyTopicRequest]) (*connect.Response[apiv1.DeleteNtfyTopicResponse], error) {
	err := s.rt.Store.DeleteNtfyTopic(ctx, principal.FromContext(ctx).UserID)
	if errors.Is(err, store.ErrNotFound) {
		return nil, notFoundError()
	}
	if err != nil {
		return nil, s.internal(ctx, "delete ntfy topic", err)
	}
	return connect.NewResponse(&apiv1.DeleteNtfyTopicResponse{}), nil
}
