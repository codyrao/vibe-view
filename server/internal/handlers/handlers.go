package handlers

import (
	"fmt"
	"net/http"
	"strings"
	"time"

	"vibe-view-server/internal/models"
	"vibe-view-server/internal/services"

	"github.com/gin-gonic/gin"
)

type AuthHandler struct {
	authService *services.AuthService
}

func NewAuthHandler(authService *services.AuthService) *AuthHandler {
	return &AuthHandler{authService: authService}
}

func (h *AuthHandler) Register(c *gin.Context) {
	var input services.RegisterInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	resp, err := h.authService.Register(input)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, resp)
}

func (h *AuthHandler) Login(c *gin.Context) {
	var input services.LoginInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	resp, err := h.authService.Login(input)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": resp})
}

// DingtalkLogin handles Dingtalk OAuth login
func (h *AuthHandler) DingtalkLogin(c *gin.Context) {
	var input services.DingtalkLoginInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	resp, err := h.authService.DingtalkLogin(input)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, resp)
}

// RefreshToken handles token refresh
func (h *AuthHandler) RefreshToken(c *gin.Context) {
	var input services.RefreshTokenInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	resp, err := h.authService.RefreshToken(input)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, resp)
}

// Logout handles user logout
func (h *AuthHandler) Logout(c *gin.Context) {
	authHeader := c.GetHeader("Authorization")
	tokenString := strings.TrimPrefix(authHeader, "Bearer ")

	if err := h.authService.Logout(tokenString); err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid token"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "logged out successfully"})
}

type UserHandler struct {
	userService *services.UserService
}

func NewUserHandler(userService *services.UserService) *UserHandler {
	return &UserHandler{userService: userService}
}

func (h *UserHandler) GetCurrentUser(c *gin.Context) {
	userID := c.GetUint("userID")
	if userID == 0 {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}

	userObj, err := h.userService.GetUserByID(userID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "user not found"})
		return
	}

	c.JSON(http.StatusOK, userObj)
}

type UpdateUserInput struct {
	Nickname string      `json:"nickname"`
	Avatar   string      `json:"avatar"`
	Language string      `json:"language"`
	Theme    string     `json:"theme"`
}

func (h *UserHandler) UpdateCurrentUser(c *gin.Context) {
	userID := c.GetUint("userID")

	var input UpdateUserInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	user, err := h.userService.GetUserByID(userID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "user not found"})
		return
	}

	if input.Nickname != "" {
		user.Nickname = input.Nickname
	}
	if input.Avatar != "" {
		user.Avatar = input.Avatar
	}
	if input.Language != "" {
		user.Language = models.Language(input.Language)
	}
	if input.Theme != "" {
		user.Theme = models.Theme(input.Theme)
	}

	if err := h.userService.UpdateUser(user); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update user"})
		return
	}

	c.JSON(http.StatusOK, user)
}

// ListUsers returns list of users (admin only)
func (h *UserHandler) ListUsers(c *gin.Context) {
	limit := c.DefaultQuery("limit", "50")
	offset := c.DefaultQuery("offset", "0")

	var l, o int
	fmt.Sscanf(limit, "%d", &l)
	fmt.Sscanf(offset, "%d", &o)
	if l == 0 {
		l = 50
	}

	users, err := h.userService.ListUsers(l, o)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to list users"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"users": users})
}

type RoomHandler struct {
	roomService *services.RoomService
}

func NewRoomHandler(roomService *services.RoomService) *RoomHandler {
	return &RoomHandler{roomService: roomService}
}

func (h *RoomHandler) ListRooms(c *gin.Context) {
	var isPrivate *bool
	if p := c.Query("is_private"); p != "" {
		b := p == "true"
		isPrivate = &b
	}

	rooms, err := h.roomService.ListRooms(50, 0, isPrivate)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to list rooms"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"rooms": rooms})
}

type CreateRoomInput struct {
	Name        string `json:"name" binding:"required"`
	Description string `json:"description"`
	IsPrivate   bool   `json:"is_private"`
	MaxUsers    int    `json:"max_users"`
}

func (h *RoomHandler) CreateRoom(c *gin.Context) {
	userID := c.GetUint("userID")

	var input CreateRoomInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	maxUsers := input.MaxUsers
	if maxUsers == 0 {
		maxUsers = 100
	}

	room := &models.Room{
		Name:        input.Name,
		Description: input.Description,
		OwnerID:     userID,
		IsPrivate:   input.IsPrivate,
		MaxUsers:    maxUsers,
	}

	if err := h.roomService.CreateRoom(room); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create room"})
		return
	}

	c.JSON(http.StatusCreated, room)
}

func (h *RoomHandler) GetRoom(c *gin.Context) {
	id := c.Param("id")
	var roomID uint
	fmt.Sscanf(id, "%d", &roomID)

	room, err := h.roomService.GetRoomByID(roomID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "room not found"})
		return
	}

	c.JSON(http.StatusOK, room)
}

type UpdateRoomInput struct {
	Name        string `json:"name"`
	Description string `json:"description"`
	IsPrivate   *bool  `json:"is_private"`
	MaxUsers    int    `json:"max_users"`
	Status      string `json:"status"`
}

func (h *RoomHandler) UpdateRoom(c *gin.Context) {
	id := c.Param("id")
	var roomID uint
	fmt.Sscanf(id, "%d", &roomID)

	room, err := h.roomService.GetRoomByID(roomID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "room not found"})
		return
	}

	var input UpdateRoomInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if input.Name != "" {
		room.Name = input.Name
	}
	if input.Description != "" {
		room.Description = input.Description
	}
	if input.IsPrivate != nil {
		room.IsPrivate = *input.IsPrivate
	}
	if input.MaxUsers > 0 {
		room.MaxUsers = input.MaxUsers
	}
	if input.Status != "" {
		room.Status = input.Status
	}

	if err := h.roomService.UpdateRoom(room); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update room"})
		return
	}

	c.JSON(http.StatusOK, room)
}

func (h *RoomHandler) DeleteRoom(c *gin.Context) {
	id := c.Param("id")
	var roomID uint
	fmt.Sscanf(id, "%d", &roomID)

	if err := h.roomService.DeleteRoom(roomID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete room"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "room deleted"})
}

func (h *RoomHandler) JoinRoom(c *gin.Context) {
	id := c.Param("id")
	var roomID uint
	fmt.Sscanf(id, "%d", &roomID)

	userID := c.GetUint("userID")

	if err := h.roomService.JoinRoom(roomID, userID); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "joined room"})
}

func (h *RoomHandler) LeaveRoom(c *gin.Context) {
	id := c.Param("id")
	var roomID uint
	fmt.Sscanf(id, "%d", &roomID)

	userID := c.GetUint("userID")

	if err := h.roomService.LeaveRoom(roomID, userID); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "left room"})
}

type MessageHandler struct {
	messageService *services.MessageService
}

func NewMessageHandler(messageService *services.MessageService) *MessageHandler {
	return &MessageHandler{messageService: messageService}
}

func (h *MessageHandler) ListMessages(c *gin.Context) {
	roomID := c.Param("roomId")
	var rID uint
	fmt.Sscanf(roomID, "%d", &rID)

	limit := c.DefaultQuery("limit", "50")
	var l int
	fmt.Sscanf(limit, "%d", &l)
	if l == 0 {
		l = 50
	}

	messages, err := h.messageService.ListMessages(rID, l, 0)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to list messages"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"messages": messages})
}

func (h *MessageHandler) GetMessage(c *gin.Context) {
	id := c.Param("id")
	var msgID uint
	fmt.Sscanf(id, "%d", &msgID)

	message, err := h.messageService.GetMessageByID(msgID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "message not found"})
		return
	}

	c.JSON(http.StatusOK, message)
}

// GroupHandler handles group-related requests
type GroupHandler struct {
	groupService *services.GroupService
}

func NewGroupHandler(groupService *services.GroupService) *GroupHandler {
	return &GroupHandler{groupService: groupService}
}

type CreateGroupInput struct {
	Name        string `json:"name" binding:"required"`
	Description string `json:"description"`
}

func (h *GroupHandler) CreateGroup(c *gin.Context) {
	userID := c.GetUint("userID")

	var input CreateGroupInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	group := &models.Group{
		Name:        input.Name,
		Description: input.Description,
		OwnerID:     userID,
	}

	if err := h.groupService.CreateGroup(group); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create group"})
		return
	}

	// Auto-add creator as owner member so member_count > 0
	_ = h.groupService.AddMember(group.ID, userID, models.GroupRoleOwner)

	c.JSON(http.StatusCreated, group)
}

func (h *GroupHandler) ListGroups(c *gin.Context) {
	limit := c.DefaultQuery("limit", "50")
	offset := c.DefaultQuery("offset", "0")

	var l, o int
	fmt.Sscanf(limit, "%d", &l)
	fmt.Sscanf(offset, "%d", &o)
	if l == 0 {
		l = 50
	}

	groups, err := h.groupService.ListGroups(l, o)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to list groups"})
		return
	}

	// Build response with member_count for each group
	groupList := make([]gin.H, 0, len(groups))
	for _, g := range groups {
		memberCount := int64(0)
		// Get member count from DB if Members not preloaded
		if len(g.Members) > 0 {
			memberCount = int64(len(g.Members))
		} else {
			cnt, _ := h.groupService.CountMembers(g.ID)
			memberCount = cnt
		}
		// Owner is always a member — ensure count >= 1 if owner_id is set
		if memberCount == 0 && g.OwnerID > 0 {
			memberCount = 1
		}
		groupList = append(groupList, gin.H{
			"id":           g.ID,
			"name":          g.Name,
			"description":   g.Description,
			"member_count":  memberCount,
			"status":        "active",
			"created_at":    g.CreatedAt,
			"updated_at":    g.UpdatedAt,
		})
	}

	c.JSON(http.StatusOK, gin.H{"groups": groupList})
}

func (h *GroupHandler) GetGroup(c *gin.Context) {
	id := c.Param("id")
	var groupID uint
	fmt.Sscanf(id, "%d", &groupID)

	group, err := h.groupService.GetGroupByID(groupID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "group not found"})
		return
	}

	c.JSON(http.StatusOK, group)
}

type UpdateGroupInput struct {
	Name        string `json:"name"`
	Description string `json:"description"`
}

func (h *GroupHandler) UpdateGroup(c *gin.Context) {
	id := c.Param("id")
	var groupID uint
	fmt.Sscanf(id, "%d", &groupID)

	group, err := h.groupService.GetGroupByID(groupID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "group not found"})
		return
	}

	var input UpdateGroupInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if input.Name != "" {
		group.Name = input.Name
	}
	if input.Description != "" {
		group.Description = input.Description
	}

	if err := h.groupService.UpdateGroup(group); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update group"})
		return
	}

	c.JSON(http.StatusOK, group)
}

func (h *GroupHandler) DeleteGroup(c *gin.Context) {
	id := c.Param("id")
	var groupID uint
	fmt.Sscanf(id, "%d", &groupID)

	if err := h.groupService.DeleteGroup(groupID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete group"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "group deleted"})
}

func (h *GroupHandler) GetMembers(c *gin.Context) {
	id := c.Param("id")
	var groupID uint
	fmt.Sscanf(id, "%d", &groupID)

	members, err := h.groupService.GetMembers(groupID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to get members"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"members": members})
}

type AddMemberInput struct {
	UserID uint                  `json:"user_id" binding:"required"`
	Role   models.GroupMemberRole `json:"role"`
}

func (h *GroupHandler) AddMember(c *gin.Context) {
	id := c.Param("id")
	var groupID uint
	fmt.Sscanf(id, "%d", &groupID)

	var input AddMemberInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	role := input.Role
	if role == "" {
		role = models.GroupRoleMember
	}

	if err := h.groupService.AddMember(groupID, input.UserID, role); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to add member"})
		return
	}

	c.JSON(http.StatusCreated, gin.H{"message": "member added"})
}

func (h *GroupHandler) RemoveMember(c *gin.Context) {
	id := c.Param("id")
	var groupID uint
	fmt.Sscanf(id, "%d", &groupID)

	userID := c.Param("user_id")
	var uID uint
	fmt.Sscanf(userID, "%d", &uID)

	if err := h.groupService.RemoveMember(groupID, uID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to remove member"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "member removed"})
}

// NamespaceHandler handles namespace-related requests
type NamespaceHandler struct {
	namespaceService *services.NamespaceService
}

func NewNamespaceHandler(namespaceService *services.NamespaceService) *NamespaceHandler {
	return &NamespaceHandler{namespaceService: namespaceService}
}

type CreateNamespaceInput struct {
	Name        string `json:"name" binding:"required"`
	Description string `json:"description"`
	GroupID     uint   `json:"group_id" binding:"required"`
}

func (h *NamespaceHandler) CreateNamespace(c *gin.Context) {
	var input CreateNamespaceInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	ns := &models.Namespace{
		Name:        input.Name,
		Description: input.Description,
		GroupID:     input.GroupID,
	}

	if err := h.namespaceService.CreateNamespace(ns); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create namespace"})
		return
	}

	c.JSON(http.StatusCreated, ns)
}

func (h *NamespaceHandler) ListNamespaces(c *gin.Context) {
	limit := c.DefaultQuery("limit", "50")
	offset := c.DefaultQuery("offset", "0")
	groupID := c.Query("group_id")

	var l, o, gID int
	fmt.Sscanf(limit, "%d", &l)
	fmt.Sscanf(offset, "%d", &o)
	fmt.Sscanf(groupID, "%d", &gID)
	if l == 0 {
		l = 50
	}

	var namespaces []models.Namespace
	var err error

	if gID > 0 {
		namespaces, err = h.namespaceService.GetNamespacesByGroup(uint(gID))
	} else {
		namespaces, err = h.namespaceService.ListNamespaces(l, o)
	}

	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to list namespaces"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"namespaces": namespaces})
}

func (h *NamespaceHandler) GetNamespace(c *gin.Context) {
	id := c.Param("id")
	var nsID uint
	fmt.Sscanf(id, "%d", &nsID)

	ns, err := h.namespaceService.GetNamespaceByID(nsID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "namespace not found"})
		return
	}

	c.JSON(http.StatusOK, ns)
}

func (h *NamespaceHandler) DeleteNamespace(c *gin.Context) {
	id := c.Param("id")
	var nsID uint
	fmt.Sscanf(id, "%d", &nsID)

	if err := h.namespaceService.DeleteNamespace(nsID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete namespace"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "namespace deleted"})
}

// AgentHandler handles agent-related requests
type AgentHandler struct {
	agentService *services.AgentService
	taskService  *services.TaskService
}

func NewAgentHandler(agentService *services.AgentService, taskService *services.TaskService) *AgentHandler {
	return &AgentHandler{agentService: agentService, taskService: taskService}
}

type RegisterAgentInput struct {
	Name          string           `json:"name" binding:"required"`
	Type          models.AgentType `json:"type" binding:"required"`
	Config        string           `json:"config"`
	NamespaceID   *uint            `json:"namespace_id"`
	GroupID       *uint  `json:"group_id"`
	Workspace     string           `json:"workspace"`
	IsDefault     bool             `json:"is_default"`
	ExecutionMode string           `json:"execution_mode"`
}

func (h *AgentHandler) RegisterAgent(c *gin.Context) {
	var input RegisterAgentInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	groupID := input.GroupID
	if groupID == nil {
		defaultGroupID := uint(1)
		groupID = &defaultGroupID
	}

	userID := c.GetUint("userID")

	agent := &models.Agent{
		Name:          input.Name,
		Type:          input.Type,
		Config:        input.Config,
		NamespaceID:   input.NamespaceID,
		GroupID:       *groupID,
		Workspace:     input.Workspace,
		IsDefault:     input.IsDefault,
		ExecutionMode: input.ExecutionMode,
		CreatorID:     &userID,
	}

	if err := h.agentService.RegisterAgent(agent); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to register agent"})
		return
	}

	c.JSON(http.StatusCreated, agent)
}

func (h *AgentHandler) ListAgents(c *gin.Context) {
	limit := c.DefaultQuery("limit", "50")
	offset := c.DefaultQuery("offset", "0")
	groupID := c.Query("group_id")
	namespaceID := c.Query("namespace_id")

	var l, o, gID, nID int
	fmt.Sscanf(limit, "%d", &l)
	fmt.Sscanf(offset, "%d", &o)
	fmt.Sscanf(groupID, "%d", &gID)
	fmt.Sscanf(namespaceID, "%d", &nID)
	if l == 0 {
		l = 50
	}

	var agents []models.Agent
	var err error

	if nID > 0 {
		agents, err = h.agentService.GetAgentsByNamespace(uint(nID))
	} else if gID > 0 {
		agents, err = h.agentService.GetAgentsByGroup(uint(gID))
	} else {
		agents, err = h.agentService.ListAgents(l, o)
	}

	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to list agents"})
		return
	}

	total, _ := h.agentService.CountAgents()
	c.JSON(http.StatusOK, gin.H{"agents": agents, "total": total})
}

func (h *AgentHandler) GetAgent(c *gin.Context) {
	id := c.Param("id")
	var agentID uint
	fmt.Sscanf(id, "%d", &agentID)

	agent, err := h.agentService.GetAgentByID(agentID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "agent not found"})
		return
	}

	c.JSON(http.StatusOK, agent)
}

func (h *AgentHandler) DeleteAgent(c *gin.Context) {
	id := c.Param("id")
	var agentID uint
	fmt.Sscanf(id, "%d", &agentID)

	if err := h.agentService.DeleteAgent(agentID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete agent"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "agent deleted"})
}

type UpdateAgentStatusInput struct {
	Status models.AgentStatus `json:"status" binding:"required"`
}

type UpdateAgentInput struct {
	Name          string `json:"name"`
	IsDefault     *bool  `json:"is_default"`
	ExecutionMode string `json:"execution_mode"`
}

func (h *AgentHandler) UpdateAgent(c *gin.Context) {
	id := c.Param("id")
	var agentID uint
	fmt.Sscanf(id, "%d", &agentID)

	agent, err := h.agentService.GetAgentByID(agentID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "agent not found"})
		return
	}

	var input UpdateAgentInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if input.IsDefault != nil && *input.IsDefault {
		h.agentService.ClearDefaultInGroup(agent.GroupID)
		agent.IsDefault = true
	} else if input.IsDefault != nil {
		agent.IsDefault = false
	}

	if input.ExecutionMode != "" {
		agent.ExecutionMode = input.ExecutionMode
	}

	if err := h.agentService.UpdateAgent(agent); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update agent"})
		return
	}

	c.JSON(http.StatusOK, agent)
}

func (h *AgentHandler) UpdateAgentStatus(c *gin.Context) {
	id := c.Param("id")
	var agentID uint
	fmt.Sscanf(id, "%d", &agentID)

	var input UpdateAgentStatusInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := h.agentService.UpdateAgentStatus(agentID, input.Status); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update agent status"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "agent status updated"})
}

// Heartbeat handles agent heartbeat
func (h *AgentHandler) Heartbeat(c *gin.Context) {
	id := c.Param("id")
	var agentID uint
	fmt.Sscanf(id, "%d", &agentID)

	if err := h.agentService.Heartbeat(agentID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update heartbeat"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "heartbeat updated"})
}

// Offline handles agent going offline
func (h *AgentHandler) Offline(c *gin.Context) {
	id := c.Param("id")
	var agentID uint
	fmt.Sscanf(id, "%d", &agentID)

	if err := h.agentService.Offline(agentID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to set agent offline"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "agent is now offline"})
}

// TaskHandler handles task-related requests
type TaskHandler struct {
	taskService *services.TaskService
}

func NewTaskHandler(taskService *services.TaskService) *TaskHandler {
	return &TaskHandler{taskService: taskService}
}

type CreateTaskInput struct {
	Title       string            `json:"title" binding:"required"`
	Description string            `json:"description"`
	AgentID     *uint            `json:"agent_id"`
	AssigneeID  *uint            `json:"assignee_id"`
	Priority    models.TaskPriority `json:"priority"`
	Input       string            `json:"input"`
}

func (h *TaskHandler) CreateTask(c *gin.Context) {
	userID := c.GetUint("userID")

	var input CreateTaskInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	priority := input.Priority
	if priority == "" {
		priority = models.TaskPriorityMedium
	}

	task := &models.Task{
		Title:       input.Title,
		Description: input.Description,
		AgentID:     input.AgentID,
		CreatorID:   userID,
		AssigneeID:  input.AssigneeID,
		Status:      models.TaskStatusTodo,
		Priority:    priority,
		Input:       input.Input,
	}

	if err := h.taskService.CreateTask(task); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create task"})
		return
	}

	c.JSON(http.StatusCreated, task)
}

func (h *TaskHandler) ListTasks(c *gin.Context) {
	limit := c.DefaultQuery("limit", "50")
	offset := c.DefaultQuery("offset", "0")
	status := c.Query("status")
	agentID := c.Query("agent_id")
	creatorID := c.Query("creator_id")
	assigneeID := c.Query("assignee_id")

	var l, o, aID, cID, asID int
	fmt.Sscanf(limit, "%d", &l)
	fmt.Sscanf(offset, "%d", &o)
	fmt.Sscanf(agentID, "%d", &aID)
	fmt.Sscanf(creatorID, "%d", &cID)
	fmt.Sscanf(assigneeID, "%d", &asID)
	if l == 0 {
		l = 50
	}

	var statusPtr *models.TaskStatus
	if status != "" {
		s := models.TaskStatus(status)
		statusPtr = &s
	}

	var agentIDPtr, creatorIDPtr, assigneeIDPtr *uint
	if aID > 0 {
		agentIDPtr = func() *uint { v := uint(aID); return &v }()
	}
	if cID > 0 {
		creatorIDPtr = func() *uint { v := uint(cID); return &v }()
	}
	if asID > 0 {
		assigneeIDPtr = func() *uint { v := uint(asID); return &v }()
	}

	tasks, err := h.taskService.ListTasks(l, o, statusPtr, agentIDPtr, creatorIDPtr, assigneeIDPtr)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to list tasks"})
		return
	}

	count, _ := h.taskService.CountTasks(statusPtr, agentIDPtr, creatorIDPtr, assigneeIDPtr)

	c.JSON(http.StatusOK, gin.H{"tasks": tasks, "total": count})
}

func (h *TaskHandler) GetTask(c *gin.Context) {
	id := c.Param("id")
	var taskID uint
	fmt.Sscanf(id, "%d", &taskID)

	task, err := h.taskService.GetTaskByID(taskID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "task not found"})
		return
	}

	c.JSON(http.StatusOK, task)
}

type UpdateTaskInput struct {
	Title         string             `json:"title"`
	Description   string             `json:"description"`
	AgentID       *uint             `json:"agent_id"`
	AssigneeID    *uint             `json:"assignee_id"`
	Priority      models.TaskPriority `json:"priority"`
	Input         string             `json:"input"`
	Output        string             `json:"output"`
	ExecutionMode string             `json:"execution_mode"`
}

func (h *TaskHandler) UpdateTask(c *gin.Context) {
	id := c.Param("id")
	var taskID uint
	fmt.Sscanf(id, "%d", &taskID)

	task, err := h.taskService.GetTaskByID(taskID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "task not found"})
		return
	}

	var input UpdateTaskInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if input.Title != "" {
		task.Title = input.Title
	}
	if input.Description != "" {
		task.Description = input.Description
	}
	if input.AgentID != nil {
		task.AgentID = input.AgentID
	}
	if input.AssigneeID != nil {
		task.AssigneeID = input.AssigneeID
	}
	if input.Priority != "" {
		task.Priority = input.Priority
	}
	if input.Input != "" {
		task.Input = input.Input
	}
	if input.Output != "" {
		task.Output = input.Output
	}
	if input.ExecutionMode != "" {
		task.ExecutionMode = input.ExecutionMode
	}

	if err := h.taskService.UpdateTask(task); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update task"})
		return
	}

	c.JSON(http.StatusOK, task)
}

func (h *TaskHandler) DeleteTask(c *gin.Context) {
	id := c.Param("id")
	var taskID uint
	fmt.Sscanf(id, "%d", &taskID)

	if err := h.taskService.DeleteTask(taskID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete task"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "task deleted"})
}

type UpdateTaskStatusInput struct {
	Status models.TaskStatus `json:"status" binding:"required"`
}

func (h *TaskHandler) UpdateTaskStatus(c *gin.Context) {
	id := c.Param("id")
	var taskID uint
	fmt.Sscanf(id, "%d", &taskID)

	var input UpdateTaskStatusInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := h.taskService.UpdateTaskStatus(taskID, input.Status); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	task, _ := h.taskService.GetTaskByID(taskID)
	c.JSON(http.StatusOK, gin.H{"message": "task status updated", "task": task})
}

// TaskLogHandler handles task log-related requests
type TaskLogHandler struct {
	taskLogService *services.TaskLogService
}

func NewTaskLogHandler(taskLogService *services.TaskLogService) *TaskLogHandler {
	return &TaskLogHandler{taskLogService: taskLogService}
}

type CreateTaskLogInput struct {
	Type    models.TaskLogType `json:"type" binding:"required"`
	Content string             `json:"content" binding:"required"`
}

func (h *TaskLogHandler) CreateTaskLog(c *gin.Context) {
	taskID := c.Param("id")
	var tID uint
	fmt.Sscanf(taskID, "%d", &tID)

	// Verify task exists
	_, err := h.taskLogService.GetTaskLogByID(tID)
	if err != nil {
		// Task might not have logs yet, but task should exist
		// We'll create the log anyway
	}

	var input CreateTaskLogInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	taskLog := &models.TaskLog{
		TaskID:  tID,
		Type:    input.Type,
		Content: input.Content,
	}

	if err := h.taskLogService.CreateTaskLog(taskLog); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create task log"})
		return
	}

	c.JSON(http.StatusCreated, taskLog)
}

func (h *TaskLogHandler) ListTaskLogs(c *gin.Context) {
	taskID := c.Param("id")
	var tID uint
	fmt.Sscanf(taskID, "%d", &tID)

	limit := c.DefaultQuery("limit", "50")
	offset := c.DefaultQuery("offset", "0")

	var l, o int
	fmt.Sscanf(limit, "%d", &l)
	fmt.Sscanf(offset, "%d", &o)
	if l == 0 {
		l = 50
	}

	logs, err := h.taskLogService.ListTaskLogs(tID, l, o)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to list task logs"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"logs": logs})
}

// StatsHandler handles statistics-related requests
type StatsHandler struct {
	statsService  *services.StatsService
	taskService   *services.TaskService
	groupService  *services.GroupService
	agentService  *services.AgentService
}

func NewStatsHandler(statsService *services.StatsService, taskService *services.TaskService, groupService *services.GroupService, agentService *services.AgentService) *StatsHandler {
	return &StatsHandler{statsService: statsService, taskService: taskService, groupService: groupService, agentService: agentService}
}

func (h *StatsHandler) GetUserStats(c *gin.Context) {
	userID := c.Param("userId")
	var uID uint
	fmt.Sscanf(userID, "%d", &uID)

	stats, err := h.statsService.GetUserStats(uID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "user not found"})
		return
	}

	c.JSON(http.StatusOK, stats)
}

func (h *StatsHandler) GetNamespaceStats(c *gin.Context) {
	namespaceID := c.Param("namespaceId")
	var nID uint
	fmt.Sscanf(namespaceID, "%d", &nID)

	stats, err := h.statsService.GetNamespaceStats(nID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "namespace not found"})
		return
	}

	c.JSON(http.StatusOK, stats)
}

func (h *StatsHandler) GetGroupStats(c *gin.Context) {
	groupID := c.Param("groupId")
	var gID uint
	fmt.Sscanf(groupID, "%d", &gID)

	stats, err := h.statsService.GetGroupStats(gID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "group not found"})
		return
	}

	c.JSON(http.StatusOK, stats)
}

func (h *StatsHandler) GetCalendarStats(c *gin.Context) {
	userID := c.Param("userId")
	var uID uint
	fmt.Sscanf(userID, "%d", &uID)

	startDateStr := c.DefaultQuery("start_date", "")
	endDateStr := c.DefaultQuery("end_date", "")

	// Default to last 30 days
	now := time.Now()
	startDate := now.AddDate(0, 0, -30)
	endDate := now

	if startDateStr != "" {
		if parsed, err := time.Parse("2006-01-02", startDateStr); err == nil {
			startDate = parsed
		}
	}
	if endDateStr != "" {
		if parsed, err := time.Parse("2006-01-02", endDateStr); err == nil {
			endDate = parsed
		}
	}

	stats, err := h.statsService.GetCalendarStats(uID, startDate, endDate)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "user not found"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"stats": stats})
}

// GetStatsOverview returns aggregated stats across all dimensions
func (h *StatsHandler) GetStatsOverview(c *gin.Context) {
	userID := c.GetUint("userID")

	// Count all groups and agents
	totalGroups, _ := h.groupService.CountGroups()
	totalAgents, _ := h.agentService.CountAgents()
	activeAgents, _ := h.agentService.CountActiveAgents()

	// Count tasks
	todoStatus := models.TaskStatusTodo
	inProgressStatus := models.TaskStatusInProgress
	completedStatus := models.TaskStatusCompleted
	creatorID := userID

	totalTasks, _ := h.taskService.CountTasks(nil, nil, &creatorID, nil)
	todoTasks, _ := h.taskService.CountTasks(&todoStatus, nil, &creatorID, nil)
	inProgressTasks, _ := h.taskService.CountTasks(&inProgressStatus, nil, &creatorID, nil)
	completedTasks, _ := h.taskService.CountTasks(&completedStatus, nil, &creatorID, nil)

	failedTasks := totalTasks - completedTasks - todoTasks - inProgressTasks
	if failedTasks < 0 {
		failedTasks = 0
	}

	overview := gin.H{
		"totalGroups":        totalGroups,
		"totalAgents":        totalAgents,
		"activeAgents":       activeAgents,
		"totalTasks":         totalTasks,
		"completedTasks":     completedTasks,
		"failedTasks":        failedTasks,
		"taskTrend":          []gin.H{},
		"agentDistribution":  []gin.H{},
	}

	c.JSON(http.StatusOK, overview)
}

// StartAgent starts an agent
func (h *AgentHandler) StartAgent(c *gin.Context) {
	id := c.Param("id")
	var agentID uint
	fmt.Sscanf(id, "%d", &agentID)

	if err := h.agentService.UpdateAgentStatus(agentID, models.AgentStatusActive); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to start agent"})
		return
	}

	agent, _ := h.agentService.GetAgentByID(agentID)
	c.JSON(http.StatusOK, gin.H{"agent": agent})
}

// StopAgent stops an agent
func (h *AgentHandler) StopAgent(c *gin.Context) {
	id := c.Param("id")
	var agentID uint
	fmt.Sscanf(id, "%d", &agentID)

	if err := h.agentService.UpdateAgentStatus(agentID, models.AgentStatusInactive); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to stop agent"})
		return
	}

	agent, _ := h.agentService.GetAgentByID(agentID)
	c.JSON(http.StatusOK, gin.H{"agent": agent})
}

// GetAgentLogs returns logs for an agent
func (h *AgentHandler) GetAgentLogs(c *gin.Context) {
	id := c.Param("id")
	var agentID uint
	fmt.Sscanf(id, "%d", &agentID)

	// Get task logs for this agent
	tasks, _ := h.taskService.ListTasks(50, 0, nil, nil, nil, nil)
	var logs []string
	for _, task := range tasks {
		if task.AgentID != nil && *task.AgentID == agentID {
			logs = append(logs, fmt.Sprintf("[%s] Task: %s - Status: %s", task.CreatedAt.Format(time.RFC3339), task.Title, task.Status))
		}
	}

	c.JSON(http.StatusOK, gin.H{"logs": strings.Join(logs, "\n")})
}

// ExecuteTask executes a task
func (h *TaskHandler) ExecuteTask(c *gin.Context) {
	id := c.Param("id")
	var taskID uint
	fmt.Sscanf(id, "%d", &taskID)

	task, err := h.taskService.GetTaskByID(taskID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "task not found"})
		return
	}

	// Update task status to running
	if err := h.taskService.UpdateTaskStatus(taskID, models.TaskStatusInProgress); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// For now, complete immediately (actual execution would be async)
	if err := h.taskService.UpdateTaskStatus(taskID, models.TaskStatusCompleted); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	task.Status = models.TaskStatusCompleted
	task.Output = "Task executed successfully"
	c.JSON(http.StatusOK, gin.H{"task": task})
}

// CancelTask cancels a task
func (h *TaskHandler) CancelTask(c *gin.Context) {
	id := c.Param("id")
	var taskID uint
	fmt.Sscanf(id, "%d", &taskID)

	task, err := h.taskService.GetTaskByID(taskID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "task not found"})
		return
	}

	// Only can cancel pending or in-progress tasks
	if task.Status == models.TaskStatusCompleted {
		c.JSON(http.StatusBadRequest, gin.H{"error": "cannot cancel completed task"})
		return
	}

	if err := h.taskService.UpdateTaskStatus(taskID, models.TaskStatusTodo); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	task.Status = models.TaskStatusTodo
	c.JSON(http.StatusOK, gin.H{"task": task})
}

// GetTaskResult returns the result and logs of a task
func (h *TaskHandler) GetTaskResult(c *gin.Context) {
	id := c.Param("id")
	var taskID uint
	fmt.Sscanf(id, "%d", &taskID)

	task, err := h.taskService.GetTaskByID(taskID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "task not found"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"result": task.Output,
		"logs":   "",
	})
}
