package service

import (
	"context"

	"connectrpc.com/connect"
	"github.com/davcs86/homelab-tenant-kit/go/rpc"

	apiv1 "github.com/davcs86/happybabytracker/gen/happybabytracker/v1"
)

// GetRemindersHealth is Open value 30: unavailable while a delivery is stuck or one failed lately, or the store does not
// answer; the answer names nothing.
func (s *Service) GetRemindersHealth(ctx context.Context, _ *connect.Request[apiv1.GetRemindersHealthRequest]) (*connect.Response[apiv1.GetRemindersHealthResponse], error) {
	ok, err := s.rt.Store.RemindersHealthy(ctx, s.rt.Now())
	if err != nil || !ok {
		return nil, rpc.Refuse(connect.CodeUnavailable, "unavailable")
	}
	return connect.NewResponse(&apiv1.GetRemindersHealthResponse{}), nil
}
