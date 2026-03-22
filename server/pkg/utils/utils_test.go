package utils

import (
	"testing"
	"time"
)

func TestGenerateToken(t *testing.T) {
	tests := []struct {
		name   string
		length int
	}{
		{"length 16", 16},
		{"length 32", 32},
		{"length 64", 64},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			token, err := GenerateToken(tt.length)
			if err != nil {
				t.Fatalf("GenerateToken() error = %v", err)
			}
			if len(token) != tt.length*2 {
				t.Errorf("GenerateToken() token length = %d, want %d", len(token), tt.length*2)
			}
		})
	}
}

func TestGetCurrentTimestamp(t *testing.T) {
	before := time.Now()
	ts := GetCurrentTimestamp()
	after := time.Now()

	if ts.Before(before) || ts.After(after) {
		t.Errorf("GetCurrentTimestamp() = %v, want time between %v and %v", ts, before, after)
	}
}

func TestFormatTimestamp(t *testing.T) {
	testTime := time.Date(2024, 1, 15, 10, 30, 0, 0, time.UTC)
	expected := "2024-01-15T10:30:00Z"

	result := FormatTimestamp(testTime)

	if result != expected {
		t.Errorf("FormatTimestamp() = %v, want %v", result, expected)
	}
}
