package config

import (
	"strings"
	"testing"
)

func TestLimitsFromEnvironment(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://example")
	t.Setenv("MAX_FILE_MIB", "42")
	t.Setenv("MAX_NOTE_CHARS", "123")
	cfg, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if cfg.MaxFileBytes != 42*1024*1024 || cfg.MaxNoteChars != 123 {
		t.Fatalf("unexpected limits: %+v", cfg)
	}
}

func TestRejectInvalidNoteLimit(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://example")
	t.Setenv("MAX_FILE_MIB", "25")
	for _, value := range []string{"0", "-1", "2.5", "abc"} {
		t.Run(value, func(t *testing.T) {
			t.Setenv("MAX_NOTE_CHARS", value)
			if _, err := Load(); err == nil || !strings.Contains(err.Error(), "MAX_NOTE_CHARS") {
				t.Fatalf("Load error = %v", err)
			}
		})
	}
}

func TestNoteLimitAbovePreviousMaximum(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://example")
	t.Setenv("MAX_NOTE_CHARS", "100000")
	cfg, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if cfg.MaxNoteChars != 100000 {
		t.Fatalf("got note limit %d", cfg.MaxNoteChars)
	}
}
