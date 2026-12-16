package kidapi

import "net/http"

func (d Deps) setOptin(w http.ResponseWriter, r *http.Request) {
	if !d.pushOn(w) {
		return
	}
	err := d.Store.SetPushOptin(r.Context(), r.PathValue("kid"), PrincipalFrom(r.Context()).ParentID, r.PathValue("device"))
	if kidWriteOK(w, err) {
		w.WriteHeader(http.StatusNoContent)
	}
}

func (d Deps) clearOptin(w http.ResponseWriter, r *http.Request) {
	err := d.Store.ClearPushOptin(r.Context(), r.PathValue("kid"), PrincipalFrom(r.Context()).ParentID, r.PathValue("device"))
	if kidWriteOK(w, err) {
		w.WriteHeader(http.StatusNoContent)
	}
}

func (d Deps) setNtfyOptin(w http.ResponseWriter, r *http.Request) {
	if !d.ntfyOn(w) {
		return
	}
	if kidWriteOK(w, d.Store.SetNtfyOptin(r.Context(), r.PathValue("kid"), PrincipalFrom(r.Context()).ParentID)) {
		w.WriteHeader(http.StatusNoContent)
	}
}

func (d Deps) clearNtfyOptin(w http.ResponseWriter, r *http.Request) {
	if kidWriteOK(w, d.Store.ClearNtfyOptin(r.Context(), r.PathValue("kid"), PrincipalFrom(r.Context()).ParentID)) {
		w.WriteHeader(http.StatusNoContent)
	}
}
