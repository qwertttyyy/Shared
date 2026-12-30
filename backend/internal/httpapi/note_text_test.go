package httpapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestReadNoteTextPreservesSource(t *testing.T) {
	const text = "\r\n    def пример():\r\n\treturn '📌'  \r\n"
	body, err := json.Marshal(map[string]string{"text": text})
	if err != nil {
		t.Fatal(err)
	}
	r := httptest.NewRequest(http.MethodPost, "/api/items/text", strings.NewReader(string(body)))
	got, ok := readNoteText(httptest.NewRecorder(), r, 10000)
	if !ok || got != text {
		t.Fatalf("readNoteText = %q, %v; want original text", got, ok)
	}
}

func TestReadNoteTextRejectsInvalidSource(t *testing.T) {
	for name, text := range map[string]string{
		"blank":     " \t\r\n",
		"null byte": "before\x00after",
		"too long":  strings.Repeat(" ", 10000) + "a",
	} {
		t.Run(name, func(t *testing.T) {
			body, err := json.Marshal(map[string]string{"text": text})
			if err != nil {
				t.Fatal(err)
			}
			r := httptest.NewRequest(http.MethodPost, "/api/items/text", strings.NewReader(string(body)))
			w := httptest.NewRecorder()
			if _, ok := readNoteText(w, r, 10000); ok || w.Code != http.StatusBadRequest {
				t.Fatalf("readNoteText accepted invalid source with status %d", w.Code)
			}
		})
	}
}

func TestReadNoteTextConfiguredUnicodeLimit(t *testing.T) {
	for _, tc := range []struct {
		text string
		ok   bool
	}{
		{"a📌я", true}, {"a📌я!", false},
	} {
		body, err := json.Marshal(map[string]string{"text": tc.text})
		if err != nil {
			t.Fatal(err)
		}
		r := httptest.NewRequest(http.MethodPost, "/api/items/text", strings.NewReader(string(body)))
		w := httptest.NewRecorder()
		_, ok := readNoteText(w, r, 3)
		if ok != tc.ok {
			t.Fatalf("text %q accepted = %v, want %v", tc.text, ok, tc.ok)
		}
	}
}

func TestLargeNoteFitsJSONLimit(t *testing.T) {
	// Escaped supplementary Unicode code points take 12 bytes in JSON.
	body := `{"text":"` + strings.Repeat(`\ud83d\udccc`, 100000) + `"}`
	r := httptest.NewRequest(http.MethodPost, "/api/items/text", strings.NewReader(body))
	w := httptest.NewRecorder()
	if _, ok := readNoteText(w, r, 100000); !ok {
		t.Fatalf("large escaped note rejected: %s", w.Body.String())
	}
}

func TestNoteBodyLimitDoesNotOverflow(t *testing.T) {
	maxInt := int(^uint(0) >> 1)
	limit := noteBodyLimit(maxInt)
	if limit <= 0 {
		t.Fatalf("note body limit overflowed: %d", limit)
	}
}

func TestLargeNoteStillEnforcesConfiguredCharacters(t *testing.T) {
	body := `{"text":"` + strings.Repeat(`\ud83d\udccc`, 100001) + `"}`
	r := httptest.NewRequest(http.MethodPost, "/api/items/text", strings.NewReader(body))
	w := httptest.NewRecorder()
	if _, ok := readNoteText(w, r, 100000); ok || w.Code != http.StatusBadRequest {
		t.Fatalf("note over configured character limit was accepted: %d", w.Code)
	}
}
