package websocket

import (
	"encoding/json"
	"fmt"
	"net/http"
	"sync"
	"time"

	"vibe-view-server/internal/services"

	"github.com/gin-gonic/gin"
	"github.com/gorilla/websocket"
	"github.com/sirupsen/logrus"
)

var upgrader = websocket.Upgrader{
	ReadBufferSize:  1024,
	WriteBufferSize: 1024,
	CheckOrigin: func(r *http.Request) bool {
		return true
	},
}

type ClientType string

const (
	ClientTypeUser  ClientType = "user"
	ClientTypeAgent ClientType = "agent"
)

type Client struct {
	ID       uint
	Type     ClientType
	AgentID  uint
	TaskID   uint
	RoomID   uint
	Conn     *websocket.Conn
	Send     chan []byte
	Hub      *Hub
}

type Hub struct {
	// Registered clients
	clients map[uint]map[*Client]bool

	// Agent clients by agent ID
	agentClients map[uint]*Client

	// Task clients by task ID
	taskClients map[uint]map[*Client]bool

	// Room to clients mapping
	rooms map[uint]map[*Client]bool

	// Register requests from clients
	register chan *Client

	// Unregister requests from clients
	unregister chan *Client

	// Broadcast messages to rooms
	broadcast chan *BroadcastMessage

	// Direct message to agent
	agentMessage chan *AgentMessage

	// Direct message to task
	taskMessage chan *TaskMessage

	// Task execute: sends a message from task to its assigned agent
	taskExecute chan *TaskExecuteMessage

	// Services
	messageService *services.MessageService
	roomService    *services.RoomService
	taskService    *services.TaskService

	// Logger
	logger *logrus.Logger

	// Mutex
	sync.RWMutex
}

type BroadcastMessage struct {
	RoomID  uint
	Message []byte
	Exclude *Client
}

type AgentMessage struct {
	AgentID  uint
	Message  []byte
	Exclude  *Client
	Response chan []byte
}

type TaskMessage struct {
	TaskID  uint
	Message []byte
	Exclude *Client
}

type TaskExecuteMessage struct {
	TaskID        uint
	AgentID       uint
	ExecutionMode string
	Message       []byte
	Exclude       *Client
}

type WSMessage struct {
	Type    string          `json:"type"`
	Payload json.RawMessage `json:"payload"`
}

type JoinRoomPayload struct {
	RoomID uint `json:"room_id"`
}

type ChatMessagePayload struct {
	RoomID  uint   `json:"room_id"`
	Content string `json:"content"`
	Type    string `json:"type"`
}

type JoinTaskPayload struct {
	TaskID uint `json:"task_id"`
}

type AgentMessagePayload struct {
	AgentID uint   `json:"agent_id"`
	Content string `json:"content"`
}

type TaskMessagePayload struct {
	TaskID  uint   `json:"task_id"`
	Content string `json:"content"`
}

type TaskExecutePayload struct {
	TaskID        uint   `json:"task_id"`
	AgentID       uint   `json:"agent_id"`
	Content       string `json:"content"`
	ExecutionMode string `json:"execution_mode"`
}

func NewHub(messageService *services.MessageService, roomService *services.RoomService, taskService *services.TaskService) *Hub {
	return &Hub{
		clients:        make(map[uint]map[*Client]bool),
		agentClients:   make(map[uint]*Client),
		taskClients:    make(map[uint]map[*Client]bool),
		rooms:          make(map[uint]map[*Client]bool),
		register:       make(chan *Client),
		unregister:     make(chan *Client),
		broadcast:      make(chan *BroadcastMessage, 256),
		agentMessage:   make(chan *AgentMessage, 256),
		taskMessage:    make(chan *TaskMessage, 256),
		taskExecute:    make(chan *TaskExecuteMessage, 256),
		messageService: messageService,
		roomService:    roomService,
		taskService:    taskService,
		logger:         logrus.New(),
	}
}

func (h *Hub) Run() {
	for {
		select {
		case client := <-h.register:
			h.Lock()
			if h.clients[client.ID] == nil {
				h.clients[client.ID] = make(map[*Client]bool)
			}
			h.clients[client.ID][client] = true

			// Register agent client
			if client.Type == ClientTypeAgent && client.AgentID != 0 {
				h.agentClients[client.AgentID] = client
			}

			h.Unlock()
			h.logger.Infof("Client %d registered (type: %s, agent_id: %d)", client.ID, client.Type, client.AgentID)

		case client := <-h.unregister:
			h.Lock()
			if clients, ok := h.clients[client.ID]; ok {
				if _, ok := clients[client]; ok {
					delete(clients, client)
					close(client.Send)
					if len(clients) == 0 {
						delete(h.clients, client.ID)
					}
				}
			}

			// Unregister agent client
			if client.Type == ClientTypeAgent && client.AgentID != 0 {
				delete(h.agentClients, client.AgentID)
			}

			// Leave room
			if client.RoomID != 0 {
				if roomClients, ok := h.rooms[client.RoomID]; ok {
					delete(roomClients, client)
					if len(roomClients) == 0 {
						delete(h.rooms, client.RoomID)
					}
				}
			}

			// Leave task
			if client.TaskID != 0 {
				if taskClients, ok := h.taskClients[client.TaskID]; ok {
					delete(taskClients, client)
					if len(taskClients) == 0 {
						delete(h.taskClients, client.TaskID)
					}
				}
			}
			h.Unlock()
			h.logger.Infof("Client %d unregistered", client.ID)

		case message := <-h.broadcast:
			h.RLock()
			roomClients := h.rooms[message.RoomID]
			h.RUnlock()

			for client := range roomClients {
				if message.Exclude != nil && client == message.Exclude {
					continue
				}
				select {
				case client.Send <- message.Message:
				default:
					h.Lock()
					delete(roomClients, client)
					close(client.Send)
					h.Unlock()
				}
			}

		case agentMsg := <-h.agentMessage:
			h.RLock()
			agentClient := h.agentClients[agentMsg.AgentID]
			h.RUnlock()

			if agentClient != nil {
				select {
				case agentClient.Send <- agentMsg.Message:
				default:
					h.logger.Warnf("Failed to send message to agent %d", agentMsg.AgentID)
				}
			}

			// Also broadcast to task room if task ID is set
			if agentMsg.AgentID != 0 {
				h.RLock()
				taskClients := h.taskClients[agentMsg.AgentID]
				h.RUnlock()
				for client := range taskClients {
					if agentMsg.Exclude != nil && client == agentMsg.Exclude {
						continue
					}
					select {
					case client.Send <- agentMsg.Message:
					default:
					}
				}
			}

		case taskMsg := <-h.taskMessage:
			h.RLock()
			taskClientsList := h.taskClients[taskMsg.TaskID]
			h.RUnlock()

			for client := range taskClientsList {
				if taskMsg.Exclude != nil && client == taskMsg.Exclude {
					continue
				}
				select {
				case client.Send <- taskMsg.Message:
				default:
					h.Lock()
					delete(taskClientsList, client)
					close(client.Send)
					h.Unlock()
				}
			}

		case execMsg := <-h.taskExecute:
			// Send message to the agent and broadcast response to task clients.
			// Agent expects {type, payload} format (wsclient/client.go handleMessage).
			agentMsgBytes, _ := json.Marshal(gin.H{
				"type": "task_execute",
				"payload": gin.H{
					"task_id":        execMsg.TaskID,
					"execution_mode": execMsg.ExecutionMode,
					"content":        string(execMsg.Message),
				},
			})
			h.RLock()
			agentClient := h.agentClients[execMsg.AgentID]
			h.RUnlock()

			if agentClient != nil {
				select {
				case agentClient.Send <- agentMsgBytes:
				default:
					h.logger.Warnf("Failed to send task execute to agent %d", execMsg.AgentID)
					// Notify sender that agent send queue is full
					if execMsg.Exclude != nil {
						execMsg.Exclude.Send <- []byte(`{"type":"error","payload":{"message":"Agent busy, try again later"}}`)
					}
				}
			} else {
				// Agent not connected — notify the sender directly
				if execMsg.Exclude != nil {
					execMsg.Exclude.Send <- []byte(`{"type":"agent_offline","payload":{"message":"Agent is not connected. Please ensure the agent-link service is running."}}`)
				}
				h.logger.Warnf("Agent %d is not connected, cannot execute task %d", execMsg.AgentID, execMsg.TaskID)
			}

			// Also send to task clients (e.g. the user who sent the command)
			// Re-encode to avoid sending the "task_execute" type to user (use "task_accepted" instead)
			acceptedMsg, _ := json.Marshal(gin.H{
				"type": "task_accepted",
				"payload": gin.H{
					"task_id":  execMsg.TaskID,
					"agent_id": execMsg.AgentID,
					"content":  string(execMsg.Message),
					"time":     time.Now().Format(time.RFC3339),
				},
			})
			h.RLock()
			taskClientsList := h.taskClients[execMsg.TaskID]
			h.RUnlock()
			for client := range taskClientsList {
				if execMsg.Exclude != nil && client == execMsg.Exclude {
					continue
				}
				select {
				case client.Send <- acceptedMsg:
				default:
				}
			}
		}
	}
}

func (h *Hub) RegisterClient(client *Client) {
	h.register <- client
}

func (h *Hub) UnregisterClient(client *Client) {
	h.unregister <- client
}

func (h *Hub) JoinRoom(client *Client, roomID uint) {
	h.Lock()
	if client.RoomID != 0 {
		if roomClients, ok := h.rooms[client.RoomID]; ok {
			delete(roomClients, client)
		}
	}
	if h.rooms[roomID] == nil {
		h.rooms[roomID] = make(map[*Client]bool)
	}
	h.rooms[roomID][client] = true
	client.RoomID = roomID
	h.Unlock()
	h.logger.Infof("Client %d joined room %d", client.ID, roomID)
}

func (h *Hub) LeaveRoom(client *Client) {
	roomID := client.RoomID
	h.Lock()
	if roomClients, ok := h.rooms[roomID]; ok {
		delete(roomClients, client)
		if len(roomClients) == 0 {
			delete(h.rooms, roomID)
		}
	}
	client.RoomID = 0
	h.Unlock()
	h.logger.Infof("Client %d left room %d", client.ID, roomID)
}

func (h *Hub) Broadcast(roomID uint, message []byte, exclude *Client) {
	h.broadcast <- &BroadcastMessage{
		RoomID:  roomID,
		Message: message,
		Exclude: exclude,
	}
}

func (h *Hub) JoinTask(client *Client, taskID uint) {
	h.Lock()
	if client.TaskID != 0 {
		if taskClients, ok := h.taskClients[client.TaskID]; ok {
			delete(taskClients, client)
		}
	}
	if h.taskClients[taskID] == nil {
		h.taskClients[taskID] = make(map[*Client]bool)
	}
	h.taskClients[taskID][client] = true
	client.TaskID = taskID
	h.Unlock()
	h.logger.Infof("Client %d joined task %d", client.ID, taskID)
}

func (h *Hub) LeaveTask(client *Client) {
	taskID := client.TaskID
	h.Lock()
	if taskClients, ok := h.taskClients[taskID]; ok {
		delete(taskClients, client)
		if len(taskClients) == 0 {
			delete(h.taskClients, taskID)
		}
	}
	client.TaskID = 0
	h.Unlock()
	h.logger.Infof("Client %d left task %d", client.ID, taskID)
}

func (h *Hub) SendToAgent(agentID uint, message []byte) {
	h.agentMessage <- &AgentMessage{
		AgentID: agentID,
		Message: message,
	}
}

func (h *Hub) SendToTask(taskID uint, message []byte, exclude *Client) {
	h.taskMessage <- &TaskMessage{
		TaskID:  taskID,
		Message: message,
		Exclude: exclude,
	}
}

func (h *Hub) SendTaskExecute(taskID, agentID uint, executionMode string, message []byte, exclude *Client) {
	h.taskExecute <- &TaskExecuteMessage{
		TaskID:        taskID,
		AgentID:       agentID,
		ExecutionMode: executionMode,
		Message:       message,
		Exclude:       exclude,
	}
}

func (h *Hub) Shutdown() {
	h.Lock()
	defer h.Unlock()
	for _, clients := range h.clients {
		for client := range clients {
			close(client.Send)
		}
	}
}

func (c *Client) ReadPump() {
	defer func() {
		c.Hub.UnregisterClient(c)
		c.Conn.Close()
	}()

	c.Conn.SetReadLimit(512 * 1024)
	c.Conn.SetReadDeadline(time.Now().Add(60 * time.Second))
	c.Conn.SetPongHandler(func(string) error {
		c.Conn.SetReadDeadline(time.Now().Add(60 * time.Second))
		return nil
	})

	for {
		_, message, err := c.Conn.ReadMessage()
		if err != nil {
			if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseAbnormalClosure) {
				c.Hub.logger.Errorf("WebSocket error: %v", err)
			}
			break
		}

		var wsMsg WSMessage
		if err := json.Unmarshal(message, &wsMsg); err != nil {
			c.Hub.logger.Errorf("Failed to parse message: %v", err)
			continue
		}

		c.handleMessage(wsMsg)
	}
}

func (c *Client) WritePump() {
	ticker := time.NewTicker(30 * time.Second)
	defer func() {
		ticker.Stop()
		c.Conn.Close()
	}()

	for {
		select {
		case message, ok := <-c.Send:
			c.Conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
			if !ok {
				c.Conn.WriteMessage(websocket.CloseMessage, []byte{})
				return
			}

			w, err := c.Conn.NextWriter(websocket.TextMessage)
			if err != nil {
				return
			}
			w.Write(message)

			n := len(c.Send)
			for i := 0; i < n; i++ {
				w.Write([]byte{'\n'})
				w.Write(<-c.Send)
			}

			if err := w.Close(); err != nil {
				return
			}

		case <-ticker.C:
			c.Conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
			if err := c.Conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				return
			}
		}
	}
}

func (c *Client) handleMessage(msg WSMessage) {
	switch msg.Type {
	case "join_room":
		var payload JoinRoomPayload
		if err := json.Unmarshal(msg.Payload, &payload); err != nil {
			c.sendError("invalid payload")
			return
		}
		c.Hub.JoinRoom(c, payload.RoomID)
		c.sendMessage("room_joined", gin.H{"room_id": payload.RoomID})

	case "leave_room":
		c.Hub.LeaveRoom(c)
		c.sendMessage("room_left", gin.H{})

	case "chat_message":
		var payload ChatMessagePayload
		if err := json.Unmarshal(msg.Payload, &payload); err != nil {
			c.sendError("invalid payload")
			return
		}

		if c.RoomID == 0 {
			c.sendError("not in a room")
			return
		}

		// Save message to database
		// if c.Hub.messageService != nil {
		// 	message := &models.Message{
		// 		RoomID:  c.RoomID,
		// 		UserID:  c.ID,
		// 		Content: payload.Content,
		// 		Type:    payload.Type,
		// 	}
		// 	if err := c.Hub.messageService.CreateMessage(message); err != nil {
		// 		c.Hub.logger.Errorf("Failed to save message: %v", err)
		// 	}
		// }

		// Broadcast to room
		response := gin.H{
			"user_id": c.ID,
			"content": payload.Content,
			"type":    payload.Type,
			"time":    time.Now().Format(time.RFC3339),
		}
		msgBytes, _ := json.Marshal(response)
		c.Hub.Broadcast(c.RoomID, msgBytes, nil)

	case "join_task":
		var payload JoinTaskPayload
		if err := json.Unmarshal(msg.Payload, &payload); err != nil {
			c.sendError("invalid payload")
			return
		}
		c.Hub.JoinTask(c, payload.TaskID)
		c.sendMessage("task_joined", gin.H{"task_id": payload.TaskID})

	case "leave_task":
		c.Hub.LeaveTask(c)
		c.sendMessage("task_left", gin.H{})

	case "send_to_agent":
		var payload AgentMessagePayload
		if err := json.Unmarshal(msg.Payload, &payload); err != nil {
			c.sendError("invalid payload")
			return
		}
		msgBytes, _ := json.Marshal(gin.H{
			"from_user_id": c.ID,
			"content":      payload.Content,
			"time":         time.Now().Format(time.RFC3339),
		})
		c.Hub.SendToAgent(payload.AgentID, msgBytes)
		c.sendMessage("sent_to_agent", gin.H{"agent_id": payload.AgentID})

	case "send_to_task":
		var payload TaskMessagePayload
		if err := json.Unmarshal(msg.Payload, &payload); err != nil {
			c.sendError("invalid payload")
			return
		}
		// Forward to task clients with proper WebSocket message format
		msgBytes, _ := json.Marshal(gin.H{
			"type": "send_to_task",
			"payload": gin.H{
				"task_id": payload.TaskID,
				"content": payload.Content,
				"time":    time.Now().Format(time.RFC3339),
			},
		})
		c.Hub.SendToTask(payload.TaskID, msgBytes, c)
		c.sendMessage("sent_to_task", gin.H{"task_id": payload.TaskID})

	case "task_execute":
		var payload TaskExecutePayload
		if err := json.Unmarshal(msg.Payload, &payload); err != nil {
			c.sendError("invalid payload")
			return
		}
		if payload.AgentID == 0 || payload.TaskID == 0 {
			c.sendError("agent_id and task_id are required")
			return
		}
		c.Hub.SendTaskExecute(payload.TaskID, payload.AgentID, payload.ExecutionMode, []byte(payload.Content), c)
		c.sendMessage("task_executing", gin.H{"task_id": payload.TaskID, "agent_id": payload.AgentID})

	case "agent_status":
		// Agent status update — broadcast to all connected agents so they know each other's state.
		// Do NOT send error back; just acknowledge silently.
		// (Agents don't need to receive their own status back; handled at agent WS level.)
		// NOOP: message already logged by hub if needed.

	default:
		c.sendError("unknown message type")
	}
}

func (c *Client) sendMessage(msgType string, payload interface{}) {
	msg := gin.H{"type": msgType, "payload": payload}
	msgBytes, err := json.Marshal(msg)
	if err != nil {
		return
	}
	c.Send <- msgBytes
}

func (c *Client) sendError(message string) {
	c.sendMessage("error", gin.H{"message": message})
}

type WSHandler struct {
	hub    *Hub
	logger *logrus.Logger
}

func NewWSHandler(hub *Hub) *WSHandler {
	return &WSHandler{
		hub:    hub,
		logger: logrus.New(),
	}
}

func (h *WSHandler) HandleWebSocket(c *gin.Context) {
	userID := c.GetUint("userID")
	roomID := c.Query("room_id")
	if roomID == "" {
		roomID = "0"
	}
	_ = roomID

	conn, err := upgrader.Upgrade(c.Writer, c.Request, nil)
	if err != nil {
		fmt.Printf("WebSocket upgrade error: %v\n", err)
		return
	}

	var rID uint
	fmt.Sscanf(roomID, "%d", &rID)

	client := &Client{
		ID:     userID,
		Type:   ClientTypeUser,
		RoomID: rID,
		Conn:   conn,
		Send:   make(chan []byte, 256),
		Hub:    h.hub,
	}

	h.hub.RegisterClient(client)

	go client.WritePump()
	go client.ReadPump()

	// Join default room if specified
	if rID != 0 {
		h.hub.JoinRoom(client, rID)
		client.sendMessage("room_joined", gin.H{"room_id": rID})
	}
}

// HandleAgentWebSocket handles WebSocket connections from agent-link
func (h *WSHandler) HandleAgentWebSocket(c *gin.Context) {
	agentIDStr := c.Param("agentId")
	var agentID uint
	fmt.Sscanf(agentIDStr, "%d", &agentID)

	if agentID == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid agent ID"})
		return
	}

	conn, err := upgrader.Upgrade(c.Writer, c.Request, nil)
	if err != nil {
		fmt.Printf("WebSocket upgrade error: %v\n", err)
		return
	}

	client := &Client{
		ID:      agentID,
		Type:    ClientTypeAgent,
		AgentID: agentID,
		Conn:    conn,
		Send:    make(chan []byte, 256),
		Hub:     h.hub,
	}

	h.hub.RegisterClient(client)

	go client.WritePump()
	go client.ReadPump()

	h.logger.Infof("Agent %d connected via WebSocket", agentID)
}

// HandleTaskWebSocket handles WebSocket connections for task interaction
func (h *WSHandler) HandleTaskWebSocket(c *gin.Context) {
	userID := c.GetUint("userID")
	taskIDStr := c.Param("taskId")
	var taskID uint
	fmt.Sscanf(taskIDStr, "%d", &taskID)

	if taskID == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid task ID"})
		return
	}

	conn, err := upgrader.Upgrade(c.Writer, c.Request, nil)
	if err != nil {
		fmt.Printf("WebSocket upgrade error: %v\n", err)
		return
	}

	client := &Client{
		ID:     userID,
		Type:   ClientTypeUser,
		TaskID: taskID,
		Conn:   conn,
		Send:   make(chan []byte, 256),
		Hub:    h.hub,
	}

	h.hub.RegisterClient(client)

	go client.WritePump()
	go client.ReadPump()

	// Join task room
	h.hub.JoinTask(client, taskID)
	client.sendMessage("task_joined", gin.H{"task_id": taskID})
}
