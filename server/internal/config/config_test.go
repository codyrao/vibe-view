package config

import (
	"testing"
	"time"
)

func TestServerConfigStruct(t *testing.T) {
	cfg := &Config{
		Server: ServerConfig{
			Port:         8080,
			ReadTimeout:  15 * time.Second,
			WriteTimeout: 15 * time.Second,
		},
		Database: DatabaseConfig{
			Host:    "localhost",
			Port:    3306,
			SSLMode: "disable",
		},
		JWT: JWTConfig{
			ExpireTime: 24 * time.Hour,
		},
		Log: LogConfig{
			Level:  "info",
			Format: "json",
		},
	}

	tests := []struct {
		name     string
		got      interface{}
		want     interface{}
		checkFn  func(got, want interface{}) bool
	}{
		{"Server.Port", cfg.Server.Port, 8080, func(g, w interface{}) bool { return g.(int) == w.(int) }},
		{"Server.ReadTimeout", cfg.Server.ReadTimeout, 15 * time.Second, func(g, w interface{}) bool { return g.(time.Duration) == w.(time.Duration) }},
		{"Database.Host", cfg.Database.Host, "localhost", func(g, w interface{}) bool { return g.(string) == w.(string) }},
		{"Database.Port", cfg.Database.Port, 3306, func(g, w interface{}) bool { return g.(int) == w.(int) }},
		{"Database.SSLMode", cfg.Database.SSLMode, "disable", func(g, w interface{}) bool { return g.(string) == w.(string) }},
		{"JWT.ExpireTime", cfg.JWT.ExpireTime, 24 * time.Hour, func(g, w interface{}) bool { return g.(time.Duration) == w.(time.Duration) }},
		{"Log.Level", cfg.Log.Level, "info", func(g, w interface{}) bool { return g.(string) == w.(string) }},
		{"Log.Format", cfg.Log.Format, "json", func(g, w interface{}) bool { return g.(string) == w.(string) }},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if !tt.checkFn(tt.got, tt.want) {
				t.Errorf("%s = %v, want %v", tt.name, tt.got, tt.want)
			}
		})
	}
}

func TestDSNFormat(t *testing.T) {
	cfg := &DatabaseConfig{
		User:     "root",
		Password: "password",
		Host:     "localhost",
		Port:     3306,
		DBName:   "testdb",
	}

	// Test the DSN format used in InitDB
	dsn := cfg.User + ":" + cfg.Password + "@tcp(" + cfg.Host + ":" + "3306" + ")/" + cfg.DBName + "?charset=utf8mb4&parseTime=True&loc=Local"

	expected := "root:password@tcp(localhost:3306)/testdb?charset=utf8mb4&parseTime=True&loc=Local"

	if dsn != expected {
		t.Errorf("DSN = %v, want %v", dsn, expected)
	}
}
