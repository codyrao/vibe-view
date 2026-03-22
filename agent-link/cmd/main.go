// agent-link connects to the vibe-view backend as an MCP client of Claude Code.
//
// Architecture:
//   backend (WebSocket) → agent-link (MCP client) → claude-code-mcp (npx subprocess)
//
// Usage (option 1 — auto-login with credentials):
//   agent-link --server http://localhost:8080 --agent-id 1 --username admin --password admin123
//
// Usage (option 2 — pre-obtained JWT token):
//   agent-link --server http://localhost:8080 --agent-id 1 --token <jwt>
//
// Prerequisites:
//   npm install -g @leo000001/claude-code-mcp
//   (or ensure npx can fetch it; also set ANTHROPIC_API_KEY in environment)
//
// Environment variables:
//   ANTHROPIC_API_KEY   Required for Claude Code to call Anthropic API
//   APP_VERBOSE         Enable debug logging
package main

import (
	"bytes"
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/gorilla/websocket"

	"github.com/mark3labs/mcp-go/client"
	"github.com/mark3labs/mcp-go/mcp"
	"github.com/mark3labs/mcp-go/transport"
)

var (
	serverURL = flag.String("server", "http://localhost:8080", "vibe-view backend server URL")
	agentID   = flag.Uint("agent-id", 0, "Agent ID registered in vibe-view database")
	token     = flag.String("token", "", "JWT auth token (from login API)")
	username  = flag.String("username", "", "Username for auto-login (alternative to --token)")
	password  = flag.String("password", "", "Password for auto-login (alternative to --token)")
	workspace = flag.String("workspace", "", "Working directory for Claude Code (default: current dir)")
	verbose   = flag.Bool("verbose", false, "Enable verbose output")
	mcpCmd   = flag.String("mcp-cmd", "npx", "Command to run claude-code-mcp (default: npx)")
)

const (
	writeWait       = 10 * time.Second
	pongWait        = 60 * time.Second
	pingPeriod      = (pongWait * 9) / 10
	defaultPollInterval = 2000 // ms
)

func main() {
	// Override with environment variables (APP_* prefix)
	setEnv := func(key string, target *string) {
		if v := os.Getenv(key); v != "" {
			*target = v
		}
	}
	setEnv("APP_SERVER", serverURL)
	setEnv("APP_TOKEN", token)
	setEnv("APP_USERNAME", username)
	setEnv("APP_PASSWORD", password)
	setEnv("APP_WORKSPACE", workspace)
	setEnv("APP_MCP_CMD", mcpCmd)

	if v := os.Getenv("APP_AGENT_ID"); v != "" {
		if id, err := strconv.ParseUint(v, 10, 64); err == nil {
			*agentID = uint(id)
		}
	}
	if v := os.Getenv("APP_VERBOSE"); v != "" {
		*verbose = v == "true" || v == "1" || v == "yes"
	}

	flag.Parse()

	if *agentID == 0 {
		log.Fatal("--agent-id is required (or set APP_AGENT_ID)")
	}

	// Resolve token
	authToken := *token
	if authToken == "" {
		if *username != "" && *password != "" {
			log.Printf("No --token, attempting auto-login as %s ...", *username)
			var err error
			authToken, err = acquireToken(*serverURL, *username, *password)
			if err != nil {
				log.Fatalf("Auto-login failed: %v", err)
			}
			log.Println("Auto-login OK")
		} else {
			log.Fatal("either --token (APP_TOKEN) or --username+--password (APP_USERNAME+APP_PASSWORD) required")
		}
	}
	token = &authToken

	// Resolve workspace
	wd := *workspace
	if wd == "" {
		var err error
		wd, err = os.Getwd()
		if err != nil {
			log.Fatal("cannot determine working directory:", err)
		}
	}
	if !filepath.IsAbs(wd) {
		abs, err := filepath.Abs(wd)
		if err != nil {
			log.Fatal("cannot resolve workspace path:", err)
		}
		wd = abs
	}

	// Verify API key
	if os.Getenv("ANTHROPIC_API_KEY") == "" {
		log.Println("WARNING: ANTHROPIC_API_KEY not set in environment")
	}

	log.Printf("agent-link: agentID=%d workspace=%s server=%s mcpCmd=%s",
		*agentID, wd, *serverURL, *mcpCmd)

	// Connect to backend WebSocket
	wsURL := buildWSURL()
	log.Printf("Connecting to backend: %s ...", wsURL)

	dialer := websocket.Dialer{Subprotocols: []string{"vibe-view-agent"}}
	conn, _, err := dialer.Dial(wsURL, http.Header{"Origin": []string{*serverURL}})
	if err != nil {
		log.Fatal("WebSocket dial failed:", err)
	}
	defer conn.Close()
	log.Printf("Connected as agent %d", *agentID)

	// Start MCP client
	mcpClient, err := startMCPClient(wd, mcpCmd)
	if err != nil {
		log.Fatalf("MCP client failed: %v", err)
	}
	defer mcpClient.Close()
	log.Printf("MCP client ready")

	// Ping goroutine
	go pingLoop(conn)

	// Message loop
	for {
		_, raw, err := conn.ReadMessage()
		if err != nil {
			if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseAbnormalClosure) {
				log.Printf("WS read error: %v", err)
			} else {
				log.Printf("WS closed: %v", err)
			}
			break
		}
		handleMessage(conn, raw, mcpClient, wd)
	}

	log.Println("agent-link exiting")
}

// ── MCP client setup ──────────────────────────────────────────────────────────

func startMCPClient(workspace, mcpCmd string) (*clientStdioClient, error) {
	// Build npx command arguments
	var args []string
	switch mcpCmd {
	case "npx":
		args = []string{"-y", "@leo000001/claude-code-mcp"}
	case "node":
		// If user provides path to the JS file
		args = []string{"/path/to/claude-code-mcp/dist/index.js"}
	default:
		args = []string{"-y", "@leo000001/claude-code-mcp"}
	}

	trans := transport.NewStdio(mcpCmd, nil, args...)
	mcpClient := client.NewClient(trans)

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	// Start transport (spawns subprocess)
	if err := mcpClient.Start(ctx); err != nil {
		return nil, fmt.Errorf("MCP start: %w", err)
	}

	// Protocol handshake
	initReq := mcp.InitializeRequest{
		Params: mcp.InitializeParams{
			ProtocolVersion: mcp.LATEST_PROTOCOL_VERSION,
			ClientInfo: mcp.Implementation{
				Name:    "vibe-view-agent-link",
				Version: "1.0.0",
			},
		},
	}
	initResp, err := mcpClient.Initialize(ctx, initReq)
	if err != nil {
		mcpClient.Close()
		return nil, fmt.Errorf("MCP initialize: %w", err)
	}
	if *verbose {
		log.Printf("MCP server: %s %s", initResp.ServerInfo.Name, initResp.ServerInfo.Version)
	}

	return &clientStdioClient{Client: mcpClient}, nil
}

type clientStdioClient struct {
	*client.Client
}

func (m *clientStdioClient) Close() {
	m.Client.Close()
}

// ── WebSocket message handling ─────────────────────────────────────────────────

type wsMessage struct {
	Type    string          `json:"type"`
	Payload json.RawMessage `json:"payload"`
}

type taskExecutePayload struct {
	TaskID        uint   `json:"task_id"`
	ExecutionMode string `json:"execution_mode"`
	Content       string `json:"content"`
}

func handleMessage(conn *websocket.Conn, raw []byte, mcpClient *clientStdioClient, wd string) {
	var msg wsMessage
	if err := json.Unmarshal(raw, &msg); err != nil {
		log.Printf("unmarshal error: %v", err)
		return
	}

	if *verbose {
		log.Printf(">>> WS type=%s", msg.Type)
	}

	if msg.Type != "task_execute" {
		return
	}

	var p taskExecutePayload
	if err := json.Unmarshal(msg.Payload, &p); err != nil {
		sendError(conn, "invalid task_execute payload")
		return
	}

	log.Printf("task_execute: taskID=%d mode=%s content_len=%d",
		p.TaskID, p.ExecutionMode, len(p.Content))

	if p.Content == "" {
		sendError(conn, "content is empty")
		return
	}

	// Run Claude Code via MCP
	result, err := runClaudeCode(mcpClient, p.Content, p.ExecutionMode, wd)
	if err != nil {
		log.Printf("Claude Code error: %v", err)
		sendError(conn, fmt.Sprintf("Claude Code error: %v", err))
		return
	}

	log.Printf("Claude Code done: %d bytes", len(result))
	sendAgentResponse(conn, p.TaskID, result)
}

func runClaudeCode(mcpClient *clientStdioClient, prompt, mode, workspace string) (string, error) {
	ctx := context.Background()

	// Build allowed tools based on mode
	allowedTools := buildAllowedTools(mode)

	startResp, err := mcpClient.CallTool(ctx, mcp.CallToolRequest{
		Params: mcp.CallToolParams{
			Name: "claude_code",
			Arguments: map[string]interface{}{
				"prompt": prompt,
				"cwd":    workspace,
				"allowedTools": allowedTools,
			},
		},
	})
	if err != nil {
		return "", fmt.Errorf("claude_code start failed: %w", err)
	}

	sessionID, pollInterval, err := parseStartResponse(startResp)
	if err != nil {
		// If error response, return it directly
		if content := extractTextContent(startResp.Content); content != "" {
			return content, nil
		}
		return "", err
	}

	if *verbose {
		log.Printf("Session started: %s pollInterval=%dms", sessionID, pollInterval)
	}

	// Poll until done
	pollMs := pollInterval
	if pollMs <= 0 {
		pollMs = defaultPollInterval
	}

	ticker := time.NewTicker(time.Duration(pollMs) * time.Millisecond)
	defer ticker.Stop()
	maxPolls := 900 // ~30 min max
	polls := 0

	for {
		select {
		case <-ctx.Done():
			return "", ctx.Err()
		case <-ticker.C:
		}

		polls++
		if polls > maxPolls {
			return "", fmt.Errorf("max polls (%d) exceeded", maxPolls)
		}

		checkResp, err := mcpClient.CallTool(ctx, mcp.CallToolRequest{
			Params: mcp.CallToolParams{
				Name: "claude_code_check",
				Arguments: map[string]interface{}{
					"action":     "poll",
					"sessionId":  sessionID,
					"responseMode": "full",
				},
			},
		})
		if err != nil {
			return "", fmt.Errorf("claude_code_check poll failed: %w", err)
		}

		done, result := parseCheckResponse(checkResp)
		if *verbose {
			log.Printf("Poll %d: done=%v result_len=%d", polls, done, len(result))
		}

		if done {
			return result, nil
		}
	}
}

// buildAllowedTools returns the list of auto-approved tools based on execution mode.
func buildAllowedTools(mode string) []string {
	switch mode {
	case "read":
		return []string{"Read", "Glob", "Grep", "WebFetch"}
	case "write":
		return []string{"Read", "Write", "Edit", "Glob", "Grep"}
	case "edit", "execute", "full-access":
		return []string{"Read", "Write", "Edit", "Bash", "Glob", "Grep", "WebFetch", "NotebookEdit", "MultiEdit"}
	case "mcp":
		return []string{"Read", "Write", "Edit", "Bash", "Glob", "Grep"}
	default:
		return []string{"Read", "Glob", "Grep"}
	}
}

// parseStartResponse extracts sessionId and pollInterval from claude_code tool response.
func parseStartResponse(resp *mcp.CallToolResult) (sessionID string, pollInterval int, err error) {
	if len(resp.Content) == 0 {
		return "", 0, fmt.Errorf("empty response from claude_code")
	}

	text := extractTextContent(resp.Content)
	if text == "" {
		return "", 0, fmt.Errorf("no text content in claude_code response")
	}

	// Response is JSON: {"sessionId":"...","status":"running","pollInterval":2000,...}
	var data struct {
		SessionID    string `json:"sessionId"`
		Status       string `json:"status"`
		PollInterval int    `json:"pollInterval"`
		Error        string `json:"error"`
	}
	if err := json.Unmarshal([]byte(text), &data); err != nil {
		// Not JSON — treat as plain result
		return "", 0, fmt.Errorf("non-JSON response (session parse failed): %s", text[:min(200, len(text))])
	}

	if data.Error != "" {
		return "", 0, fmt.Errorf("claude_code error: %s", data.Error)
	}

	if data.SessionID == "" {
		return "", 0, fmt.Errorf("no sessionId in response: %s", text[:min(200, len(text))])
	}

	return data.SessionID, data.PollInterval, nil
}

// parseCheckResponse extracts whether session is done and its final result.
func parseCheckResponse(resp *mcp.CallToolResult) (done bool, result string) {
	if len(resp.Content) == 0 {
		return false, ""
	}

	text := extractTextContent(resp.Content)
	if text == "" {
		return false, ""
	}

	// Try to parse as JSON
	var data struct {
		Status  string `json:"status"`  // "running", "completed", "error"
		Result  string `json:"result"`
		Error   string `json:"error"`
		Message string `json:"message"`
		Events  []struct {
			Type   string `json:"type"`
			Result string `json:"result"`
		} `json:"events"`
	}
	if err := json.Unmarshal([]byte(text), &data); err != nil {
		// Not JSON — treat entire text as result
		return true, text
	}

	if data.Status == "completed" || data.Status == "error" || data.Error != "" {
		msg := data.Result
		if msg == "" {
			msg = data.Error
		}
		if msg == "" {
			msg = data.Message
		}
		// Collect results from events
		for _, e := range data.Events {
			if e.Type == "result" || e.Type == "completed" {
				if e.Result != "" {
					msg += "\n" + e.Result
				}
			}
		}
		return true, msg
	}

	return false, ""
}

// extractTextContent pulls the text field from CallToolResult content blocks.
func extractTextContent(content []mcp.ContentBlock) string {
	for _, block := range content {
		if block.Type == "text" {
			if v, ok := block.Content.(string); ok {
				return v
			}
			// Sometimes it's a map
			if m, ok := block.Content.(map[string]interface{}); ok {
				if t, ok := m["text"].(string); ok {
					return t
				}
			}
		}
	}
	return ""
}

func min(a, b int) int {
	if a < b {
		return a
	}
	return b
}

// ── Outbound helpers ────────────────────────────────────────────────────────────

func sendAgentResponse(conn *websocket.Conn, taskID uint, content string) {
	msg := map[string]interface{}{
		"type": "task_execute",
		"payload": map[string]interface{}{
			"task_id": taskID,
			"content": content,
			"time":    time.Now().Format(time.RFC3339),
		},
	}
	data, _ := json.Marshal(msg)
	conn.SetWriteDeadline(time.Now().Add(writeWait))
	if err := conn.WriteMessage(websocket.TextMessage, data); err != nil {
		log.Printf("WS write error: %v", err)
	}
}

func sendError(conn *websocket.Conn, errMsg string) {
	msg := map[string]interface{}{
		"type": "error",
		"payload": map[string]interface{}{
			"message": errMsg,
		},
	}
	data, _ := json.Marshal(msg)
	conn.SetWriteDeadline(time.Now().Add(writeWait))
	conn.WriteMessage(websocket.TextMessage, data)
}

// ── Network helpers ────────────────────────────────────────────────────────────

func buildWSURL() string {
	scheme := "ws"
	if strings.HasPrefix(*serverURL, "https://") {
		scheme = "wss"
	}
	base := strings.TrimPrefix(*serverURL, "http://")
	base = strings.TrimPrefix(base, "https://")
	u := url.URL{
		Scheme: scheme,
		Host:   base,
		Path:   fmt.Sprintf("/api/v1/ws/agent/%d", *agentID),
	}
	q := u.Query()
	q.Set("token", *token)
	u.RawQuery = q.Encode()
	return u.String()
}

func pingLoop(conn *websocket.Conn) {
	ticker := time.NewTicker(pingPeriod)
	defer ticker.Stop()
	for range ticker.C {
		if err := conn.WriteControl(websocket.PingMessage, nil, time.Now().Add(writeWait)); err != nil {
			log.Printf("ping failed: %v", err)
			return
		}
	}
}

// ── Auth ─────────────────────────────────────────────────────────────────────

type loginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}
type loginResponse struct {
	Code int `json:"code"`
	Data *struct {
		Token string `json:"token"`
	} `json:"data"`
}

func acquireToken(server, username, password string) (string, error) {
	body, _ := json.Marshal(loginRequest{Username: username, Password: password})
	base := strings.TrimSuffix(server, "/")
	resp, err := http.Post(
		base+"/api/v1/auth/login",
		"application/json",
		bytes.NewReader(body),
	)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		b, _ := io.ReadAll(resp.Body)
		return "", fmt.Errorf("login failed %d: %s", resp.StatusCode, b)
	}
	var lr loginResponse
	if err := json.NewDecoder(resp.Body).Decode(&lr); err != nil {
		return "", fmt.Errorf("invalid login response: %w", err)
	}
	if lr.Data == nil || lr.Data.Token == "" {
		return "", fmt.Errorf("login failed: no token (code=%d)", lr.Code)
	}
	return lr.Data.Token, nil
}
