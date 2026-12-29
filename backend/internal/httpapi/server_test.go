package httpapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"example.com/shared/backend/internal/config"
	"github.com/go-chi/chi/v5"
)

func TestRouterPathsAndAccess(t *testing.T) {
	const origin = "https://example.com"
	router := NewRouter(nil, nil, nil, config.Config{PublicOrigin: origin})
	tests := []struct {
		method string
		path   string
		origin string
		status int
	}{
		{http.MethodGet, "/api/health", "", http.StatusOK},
		{http.MethodPost, "/api/auth/register", origin, http.StatusBadRequest},
		{http.MethodPost, "/api/auth/login", origin, http.StatusBadRequest},
		{http.MethodGet, "/api/auth/me", "", http.StatusUnauthorized},
		{http.MethodPost, "/api/auth/logout", origin, http.StatusUnauthorized},
		{http.MethodGet, "/api/ws", "", http.StatusUnauthorized},
		{http.MethodGet, "/api/items", "", http.StatusUnauthorized},
		{http.MethodGet, "/api/items/stats", "", http.StatusUnauthorized},
		{http.MethodPost, "/api/items/text", origin, http.StatusUnauthorized},
		{http.MethodPost, "/api/items/file", origin, http.StatusUnauthorized},
		{http.MethodPost, "/api/items/batch-delete", origin, http.StatusUnauthorized},
		{http.MethodGet, "/api/items/item-id", "", http.StatusUnauthorized},
		{http.MethodPatch, "/api/items/item-id", origin, http.StatusUnauthorized},
		{http.MethodDelete, "/api/items/item-id", origin, http.StatusUnauthorized},
		{http.MethodGet, "/api/items/item-id/download", "", http.StatusUnauthorized},
		{http.MethodGet, "/api/items/item-id/content", "", http.StatusUnauthorized},
		{http.MethodGet, "/api/items/item-id/text-preview", "", http.StatusUnauthorized},
		{http.MethodPost, "/api/items/text", "https://other.example.com", http.StatusForbidden},
		{http.MethodGet, "/api/items/", "", http.StatusNotFound},
		{http.MethodGet, "/api/items/item-id/", "", http.StatusNotFound},
		{http.MethodGet, "/api/items/item-id/unknown", "", http.StatusNotFound},
		{http.MethodPost, "/api/items", "", http.StatusMethodNotAllowed},
	}
	for _, tt := range tests {
		t.Run(tt.method+" "+tt.path, func(t *testing.T) {
			req := httptest.NewRequest(tt.method, tt.path, nil)
			if tt.origin != "" {
				req.Header.Set("Origin", tt.origin)
			}
			resp := httptest.NewRecorder()
			router.ServeHTTP(resp, req)
			if resp.Code != tt.status {
				t.Fatalf("status = %d, want %d", resp.Code, tt.status)
			}
		})
	}
}

func TestItemSubrouteKeepsID(t *testing.T) {
	router := NewRouter(nil, nil, nil, config.Config{}).(chi.Router)
	ctx := chi.NewRouteContext()
	if !router.Match(ctx, http.MethodGet, "/api/items/item-id/download") {
		t.Fatal("download route did not match")
	}
	if got := ctx.URLParam("id"); got != "item-id" {
		t.Fatalf("route id = %q, want %q", got, "item-id")
	}
}

func TestPublicConfig(t *testing.T) {
	router := NewRouter(nil, nil, nil, config.Config{MaxFileBytes: 42 * 1024 * 1024, MaxNoteChars: 123})
	w := httptest.NewRecorder()
	router.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/config", nil))
	if w.Code != http.StatusOK || w.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("status = %d, cache control = %q", w.Code, w.Header().Get("Cache-Control"))
	}
	var got map[string]int
	if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if len(got) != 2 || got["maxFileBytes"] != 42*1024*1024 || got["maxNoteChars"] != 123 {
		t.Fatalf("unexpected public config: %v", got)
	}
}
