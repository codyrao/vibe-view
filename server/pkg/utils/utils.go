package utils

import (
	"crypto/rand"
	"encoding/hex"
	"time"
)

func GenerateToken(length int) (string, error) {
	bytes := make([]byte, length)
	if _, err := rand.Read(bytes); err != nil {
		return "", err
	}
	return hex.EncodeToString(bytes), nil
}

func GetCurrentTimestamp() time.Time {
	return time.Now()
}

func FormatTimestamp(t time.Time) string {
	return t.Format(time.RFC3339)
}
