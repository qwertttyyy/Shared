package httpapi

import (
	"strings"
	"testing"
	"unicode/utf8"
)

func TestTextPreviewChunkEnd(t *testing.T) {
	tests := []struct {
		name   string
		text   string
		prefix string
	}{
		{"nearby newline", strings.Repeat("a", textPreviewChunkBytes-8) + "\r\nmore text", strings.Repeat("a", textPreviewChunkBytes-8) + "\r\n"},
		{"split CRLF", strings.Repeat("a", textPreviewChunkBytes-1) + "\r\nnext", strings.Repeat("a", textPreviewChunkBytes-1)},
		{"split UTF-8", strings.Repeat("a", textPreviewChunkBytes-1) + "😀next", strings.Repeat("a", textPreviewChunkBytes-1)},
		{"long line", strings.Repeat("a", textPreviewChunkBytes) + "next", strings.Repeat("a", textPreviewChunkBytes)},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			data := []byte(tc.text)
			end := textPreviewChunkEnd(data, textPreviewChunkBytes)
			if string(data[:end]) != tc.prefix || !utf8.Valid(data[end:]) {
				t.Fatalf("chunk ended at %d, want %d", end, len(tc.prefix))
			}
		})
	}
}
