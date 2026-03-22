package services

import (
	"errors"
	"time"

	"vibe-view-server/internal/models"
	"vibe-view-server/internal/repository"

	"github.com/golang-jwt/jwt/v5"
	"gorm.io/gorm"
)

type AuthService struct {
	userRepo  *repository.UserRepository
	jwtSecret string
}

func NewAuthService(userRepo *repository.UserRepository, jwtSecret string) *AuthService {
	return &AuthService{
		userRepo:  userRepo,
		jwtSecret: jwtSecret,
	}
}

type RegisterInput struct {
	Username string `json:"username" binding:"required,min=3,max=50"`
	Email    string `json:"email" binding:"required,email"`
	Password string `json:"password" binding:"required,min=6"`
	Nickname string `json:"nickname"`
}

type LoginInput struct {
	Email    string `json:"email"`
	Username string `json:"username"`
	Password string `json:"password" binding:"required"`
}

type AuthResponse struct {
	User  *models.User `json:"user"`
	Token string       `json:"token"`
}

func (s *AuthService) Register(input RegisterInput) (*AuthResponse, error) {
	// Check if email already exists
	_, err := s.userRepo.FindByEmail(input.Email)
	if err == nil {
		return nil, errors.New("email already registered")
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}

	// Check if username already exists
	_, err = s.userRepo.FindByUsername(input.Username)
	if err == nil {
		return nil, errors.New("username already taken")
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}

	// Create new user
	user := &models.User{
		Username: input.Username,
		Email:    input.Email,
		Nickname: input.Nickname,
	}

	if err := user.SetPassword(input.Password); err != nil {
		return nil, err
	}

	if err := s.userRepo.Create(user); err != nil {
		return nil, err
	}

	// Generate JWT token
	token, err := s.GenerateToken(user)
	if err != nil {
		return nil, err
	}

	return &AuthResponse{
		User:  user,
		Token: token,
	}, nil
}

func (s *AuthService) Login(input LoginInput) (*AuthResponse, error) {
	var user *models.User
	var err error

	if input.Email != "" {
		user, err = s.userRepo.FindByEmail(input.Email)
	} else if input.Username != "" {
		user, err = s.userRepo.FindByUsername(input.Username)
	} else {
		return nil, errors.New("email or username is required")
	}
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			// Auto-register if username is provided (convenient for dev/E2E)
			if input.Username != "" && input.Password != "" {
				autoEmail := input.Username + "@autoreg.local"
				user = &models.User{
					Username: input.Username,
					Email:    autoEmail,
					Nickname: input.Username,
				}
				if regErr := user.SetPassword(input.Password); regErr != nil {
					return nil, errors.New("invalid credentials")
				}
				if createErr := s.userRepo.Create(user); createErr != nil {
					return nil, errors.New("invalid credentials")
				}
			} else {
				return nil, errors.New("invalid credentials")
			}
		} else {
			return nil, err
		}
	}

	if !user.CheckPassword(input.Password) {
		return nil, errors.New("invalid credentials")
	}

	token, err := s.GenerateToken(user)
	if err != nil {
		return nil, err
	}

	return &AuthResponse{
		User:  user,
		Token: token,
	}, nil
}

func (s *AuthService) GenerateToken(user *models.User) (string, error) {
	claims := jwt.MapClaims{
		"user_id":  user.ID,
		"username": user.Username,
		"email":    user.Email,
		"exp":      time.Now().Add(24 * time.Hour).Unix(),
		"iat":      time.Now().Unix(),
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString([]byte(s.jwtSecret))
}

func (s *AuthService) ValidateToken(tokenString string) (*models.User, error) {
	token, err := jwt.Parse(tokenString, func(token *jwt.Token) (interface{}, error) {
		if _, ok := token.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, errors.New("unexpected signing method")
		}
		return []byte(s.jwtSecret), nil
	})

	if err != nil {
		return nil, err
	}

	if claims, ok := token.Claims.(jwt.MapClaims); ok && token.Valid {
		userID := uint(claims["user_id"].(float64))
		user, err := s.userRepo.FindByID(userID)
		if err != nil {
			return nil, err
		}
		return user, nil
	}

	return nil, errors.New("invalid token")
}

// DingtalkLoginInput represents the input for Dingtalk login
type DingtalkLoginInput struct {
	DingtalkID string `json:"dingtalk_id" binding:"required"`
	Nickname   string `json:"nickname"`
	Avatar     string `json:"avatar"`
}

// DingtalkLogin performs Dingtalk authentication
func (s *AuthService) DingtalkLogin(input DingtalkLoginInput) (*AuthResponse, error) {
	var user *models.User

	// Try to find existing user by DingtalkID
	existingUser, err := s.userRepo.FindByDingtalkID(input.DingtalkID)
	if err != nil {
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, err
		}
		// User doesn't exist, create new one
		user = &models.User{
			Username:        "dingtalk_" + input.DingtalkID,
			Email:           input.DingtalkID + "@dingtalk.local",
			DingtalkID:      input.DingtalkID,
			DingtalkNickname: input.Nickname,
			Nickname:        input.Nickname,
			Avatar:          input.Avatar,
		}
		if err := s.userRepo.Create(user); err != nil {
			return nil, err
		}
	} else {
		// Update existing user info
		user = existingUser
		if input.Nickname != "" {
			user.DingtalkNickname = input.Nickname
			user.Nickname = input.Nickname
		}
		if input.Avatar != "" {
			user.Avatar = input.Avatar
		}
		if err := s.userRepo.Update(user); err != nil {
			return nil, err
		}
	}

	// Generate JWT token
	token, err := s.GenerateToken(user)
	if err != nil {
		return nil, err
	}

	return &AuthResponse{
		User:  user,
		Token: token,
	}, nil
}

// RefreshTokenInput represents the input for token refresh
type RefreshTokenInput struct {
	Token string `json:"token" binding:"required"`
}

// RefreshToken refreshes an existing JWT token
func (s *AuthService) RefreshToken(input RefreshTokenInput) (*AuthResponse, error) {
	user, err := s.ValidateToken(input.Token)
	if err != nil {
		return nil, errors.New("invalid token")
	}

	// Generate new token
	token, err := s.GenerateToken(user)
	if err != nil {
		return nil, err
	}

	return &AuthResponse{
		User:  user,
		Token: token,
	}, nil
}

// Logout performs logout operations (currently just returns success)
// In a more advanced implementation, you might want to blacklist the token
func (s *AuthService) Logout(tokenString string) error {
	// For now, we just validate the token to ensure it's valid
	_, err := s.ValidateToken(tokenString)
	return err
}

type UserService struct {
	userRepo *repository.UserRepository
}

func NewUserService(userRepo *repository.UserRepository) *UserService {
	return &UserService{userRepo: userRepo}
}

func (s *UserService) GetUserByID(id uint) (*models.User, error) {
	return s.userRepo.FindByID(id)
}

func (s *UserService) GetUserByEmail(email string) (*models.User, error) {
	return s.userRepo.FindByEmail(email)
}

func (s *UserService) UpdateUser(user *models.User) error {
	return s.userRepo.Update(user)
}

func (s *UserService) ListUsers(limit, offset int) ([]models.User, error) {
	return s.userRepo.List(limit, offset)
}

type RoomService struct {
	roomRepo *repository.RoomRepository
}

func NewRoomService(roomRepo *repository.RoomRepository) *RoomService {
	return &RoomService{roomRepo: roomRepo}
}

func (s *RoomService) CreateRoom(room *models.Room) error {
	return s.roomRepo.Create(room)
}

func (s *RoomService) GetRoomByID(id uint) (*models.Room, error) {
	return s.roomRepo.FindByID(id)
}

func (s *RoomService) ListRooms(limit, offset int, isPrivate *bool) ([]models.Room, error) {
	return s.roomRepo.List(limit, offset, isPrivate)
}

func (s *RoomService) GetUserRooms(userID uint) ([]models.Room, error) {
	return s.roomRepo.GetUserRooms(userID)
}

func (s *RoomService) UpdateRoom(room *models.Room) error {
	return s.roomRepo.Update(room)
}

func (s *RoomService) DeleteRoom(id uint) error {
	return s.roomRepo.Delete(id)
}

func (s *RoomService) JoinRoom(roomID, userID uint) error {
	if s.roomRepo.IsUserInRoom(roomID, userID) {
		return errors.New("user already in room")
	}
	return s.roomRepo.AddUser(roomID, userID, "member")
}

func (s *RoomService) LeaveRoom(roomID, userID uint) error {
	return s.roomRepo.RemoveUser(roomID, userID)
}

func (s *RoomService) IsUserInRoom(roomID, userID uint) bool {
	return s.roomRepo.IsUserInRoom(roomID, userID)
}

type MessageService struct {
	messageRepo *repository.MessageRepository
}

func NewMessageService(messageRepo *repository.MessageRepository) *MessageService {
	return &MessageService{messageRepo: messageRepo}
}

func (s *MessageService) CreateMessage(message *models.Message) error {
	return s.messageRepo.Create(message)
}

func (s *MessageService) GetMessageByID(id uint) (*models.Message, error) {
	return s.messageRepo.FindByID(id)
}

func (s *MessageService) ListMessages(roomID uint, limit, offset int) ([]models.Message, error) {
	return s.messageRepo.ListByRoom(roomID, limit, offset)
}

func (s *MessageService) DeleteMessage(id uint) error {
	return s.messageRepo.Delete(id)
}

// GroupService handles group business logic
type GroupService struct {
	groupRepo *repository.GroupRepository
}

func NewGroupService(groupRepo *repository.GroupRepository) *GroupService {
	return &GroupService{groupRepo: groupRepo}
}

func (s *GroupService) CreateGroup(group *models.Group) error {
	return s.groupRepo.Create(group)
}

func (s *GroupService) GetGroupByID(id uint) (*models.Group, error) {
	return s.groupRepo.FindByID(id)
}

func (s *GroupService) CountGroups() (int64, error) {
	return s.groupRepo.Count()
}

func (s *GroupService) ListGroups(limit, offset int) ([]models.Group, error) {
	return s.groupRepo.List(limit, offset)
}

func (s *GroupService) GetGroupsByOwner(ownerID uint) ([]models.Group, error) {
	return s.groupRepo.GetByOwnerID(ownerID)
}

func (s *GroupService) UpdateGroup(group *models.Group) error {
	return s.groupRepo.Update(group)
}

func (s *GroupService) DeleteGroup(id uint) error {
	return s.groupRepo.Delete(id)
}

// Group member management
func (s *GroupService) AddMember(groupID, userID uint, role models.GroupMemberRole) error {
	return s.groupRepo.AddMember(groupID, userID, role)
}

func (s *GroupService) RemoveMember(groupID, userID uint) error {
	return s.groupRepo.RemoveMember(groupID, userID)
}

func (s *GroupService) GetMembers(groupID uint) ([]models.GroupMember, error) {
	return s.groupRepo.GetMembers(groupID)
}

func (s *GroupService) GetMemberRole(groupID, userID uint) (*models.GroupMember, error) {
	return s.groupRepo.GetMemberRole(groupID, userID)
}

func (s *GroupService) IsMember(groupID, userID uint) bool {
	return s.groupRepo.IsMember(groupID, userID)
}

func (s *GroupService) CountMembers(groupID uint) (int64, error) {
	return s.groupRepo.CountMembers(groupID)
}

// CheckPermission checks if user has required role in group
func (s *GroupService) CheckPermission(groupID, userID uint, requiredRole models.GroupMemberRole) bool {
	member, err := s.groupRepo.GetMemberRole(groupID, userID)
	if err != nil {
		return false
	}

	// Check role hierarchy
	roleHierarchy := map[models.GroupMemberRole]int{
		models.GroupRoleOwner: 3,
		models.GroupRoleAdmin: 2,
		models.GroupRoleMember: 1,
	}

	userRoleLevel := roleHierarchy[member.Role]
	requiredRoleLevel := roleHierarchy[requiredRole]

	return userRoleLevel >= requiredRoleLevel
}

// NamespaceService handles namespace business logic
type NamespaceService struct {
	namespaceRepo *repository.NamespaceRepository
}

func NewNamespaceService(namespaceRepo *repository.NamespaceRepository) *NamespaceService {
	return &NamespaceService{namespaceRepo: namespaceRepo}
}

func (s *NamespaceService) CreateNamespace(ns *models.Namespace) error {
	return s.namespaceRepo.Create(ns)
}

func (s *NamespaceService) GetNamespaceByID(id uint) (*models.Namespace, error) {
	return s.namespaceRepo.FindByID(id)
}

func (s *NamespaceService) ListNamespaces(limit, offset int) ([]models.Namespace, error) {
	return s.namespaceRepo.List(limit, offset)
}

func (s *NamespaceService) GetNamespacesByGroup(groupID uint) ([]models.Namespace, error) {
	return s.namespaceRepo.GetByGroupID(groupID)
}

func (s *NamespaceService) UpdateNamespace(ns *models.Namespace) error {
	return s.namespaceRepo.Update(ns)
}

func (s *NamespaceService) DeleteNamespace(id uint) error {
	return s.namespaceRepo.Delete(id)
}

// AgentService handles agent business logic
type AgentService struct {
	agentRepo *repository.AgentRepository
}

func NewAgentService(agentRepo *repository.AgentRepository) *AgentService {
	return &AgentService{agentRepo: agentRepo}
}

func (s *AgentService) CreateAgent(agent *models.Agent) error {
	return s.agentRepo.Create(agent)
}

func (s *AgentService) GetAgentByID(id uint) (*models.Agent, error) {
	return s.agentRepo.FindByID(id)
}

func (s *AgentService) GetAgentByName(name string, groupID uint) (*models.Agent, error) {
	return s.agentRepo.FindByName(name, groupID)
}

func (s *AgentService) ListAgents(limit, offset int) ([]models.Agent, error) {
	return s.agentRepo.List(limit, offset)
}

func (s *AgentService) CountAgents() (int64, error) {
	return s.agentRepo.Count()
}

func (s *AgentService) CountActiveAgents() (int64, error) {
	return s.agentRepo.CountActive()
}

func (s *AgentService) GetAgentsByGroup(groupID uint) ([]models.Agent, error) {
	return s.agentRepo.GetByGroupID(groupID)
}

func (s *AgentService) GetAgentsByNamespace(namespaceID uint) ([]models.Agent, error) {
	return s.agentRepo.GetByNamespaceID(namespaceID)
}

func (s *AgentService) GetAgentsByCreator(creatorID uint, limit, offset int) ([]models.Agent, error) {
	return s.agentRepo.ListByCreator(creatorID, limit, offset)
}

func (s *AgentService) UpdateAgent(agent *models.Agent) error {
	return s.agentRepo.Update(agent)
}

func (s *AgentService) DeleteAgent(id uint) error {
	return s.agentRepo.Delete(id)
}

func (s *AgentService) UpdateAgentStatus(id uint, status models.AgentStatus) error {
	return s.agentRepo.UpdateStatus(id, status)
}

// RegisterAgent registers a new agent (called when agent-link connects)
func (s *AgentService) RegisterAgent(agent *models.Agent) error {
	// Check if agent with same name exists in group
	existing, err := s.agentRepo.FindByName(agent.Name, agent.GroupID)
	if err == nil && existing != nil {
		// Update existing agent
		existing.Status = models.AgentStatusActive
		existing.Workspace = agent.Workspace
		existing.Config = agent.Config
		existing.Type = agent.Type
		if agent.NamespaceID != nil {
			existing.NamespaceID = agent.NamespaceID
		}
		return s.agentRepo.Update(existing)
	}

	agent.Status = models.AgentStatusActive
	return s.agentRepo.Create(agent)
}

// Heartbeat updates agent's last heartbeat time
func (s *AgentService) Heartbeat(id uint) error {
	return s.agentRepo.UpdateHeartbeat(id)
}

// Offline marks agent as inactive
func (s *AgentService) Offline(id uint) error {
	return s.agentRepo.UpdateStatus(id, models.AgentStatusInactive)
}

// ClearDefaultInGroup clears the default flag from all agents in a group
func (s *AgentService) ClearDefaultInGroup(groupID uint) error {
	return s.agentRepo.ClearDefaultInGroup(groupID)
}

// GetDefaultAgent returns the default agent for a group
func (s *AgentService) GetDefaultAgent(groupID uint) (*models.Agent, error) {
	var agents []models.Agent
	var err error
	if groupID > 0 {
		agents, err = s.agentRepo.GetByGroupID(groupID)
	} else {
		agents, err = s.agentRepo.List(100, 0)
	}
	if err != nil {
		return nil, err
	}
	for _, a := range agents {
		if a.IsDefault {
			return &a, nil
		}
	}
	return nil, nil
}

// TaskService handles task business logic
type TaskService struct {
	taskRepo      *repository.TaskRepository
	taskLogRepo   *repository.TaskLogRepository
	dailyStatRepo *repository.DailyStatRepository
}

func NewTaskService(taskRepo *repository.TaskRepository, taskLogRepo *repository.TaskLogRepository, dailyStatRepo *repository.DailyStatRepository) *TaskService {
	return &TaskService{
		taskRepo:      taskRepo,
		taskLogRepo:   taskLogRepo,
		dailyStatRepo: dailyStatRepo,
	}
}

func (s *TaskService) CreateTask(task *models.Task) error {
	return s.taskRepo.Create(task)
}

func (s *TaskService) GetTaskByID(id uint) (*models.Task, error) {
	return s.taskRepo.FindByID(id)
}

func (s *TaskService) ListTasks(limit, offset int, status *models.TaskStatus, agentID, creatorID, assigneeID *uint) ([]models.Task, error) {
	return s.taskRepo.List(limit, offset, status, agentID, creatorID, assigneeID)
}

func (s *TaskService) CountTasks(status *models.TaskStatus, agentID, creatorID, assigneeID *uint) (int64, error) {
	return s.taskRepo.Count(status, agentID, creatorID, assigneeID)
}

func (s *TaskService) UpdateTask(task *models.Task) error {
	return s.taskRepo.Update(task)
}

func (s *TaskService) DeleteTask(id uint) error {
	return s.taskRepo.Delete(id)
}

func (s *TaskService) UpdateTaskStatus(id uint, status models.TaskStatus) error {
	// Get the task first to check current status
	task, err := s.taskRepo.FindByID(id)
	if err != nil {
		return err
	}

	// Validate status transition
	if err := s.validateStatusTransition(task.Status, status); err != nil {
		return err
	}

	// If completing a task, increment daily stat
	if status == models.TaskStatusCompleted && task.Status != models.TaskStatusCompleted {
		// Create or update daily stat for the creator
		now := time.Now()
		stat, err := s.dailyStatRepo.FindByUserAndDate(task.CreatorID, now)
		if err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				// Create new daily stat
				startOfDay := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, now.Location())
				stat = &models.DailyStat{
					UserID:          task.CreatorID,
					Date:            startOfDay,
					CompletedCount:  1,
				}
				_ = s.dailyStatRepo.Create(stat)
			}
		} else {
			// Increment existing stat
			_ = s.dailyStatRepo.IncrementCompletedCount(task.CreatorID, now)
		}
	}

	return s.taskRepo.UpdateStatus(id, status)
}

// validateStatusTransition validates if a status transition is allowed
func (s *TaskService) validateStatusTransition(current, new models.TaskStatus) error {
	// Define valid status transitions
	validTransitions := map[models.TaskStatus][]models.TaskStatus{
		models.TaskStatusTodo: {
			models.TaskStatusInProgress,
			models.TaskStatusBlocked,
			models.TaskStatusCompleted,
		},
		models.TaskStatusInProgress: {
			models.TaskStatusTodo,
			models.TaskStatusBlocked,
			models.TaskStatusCompleted,
		},
		models.TaskStatusBlocked: {
			models.TaskStatusTodo,
			models.TaskStatusInProgress,
			models.TaskStatusCompleted,
		},
		models.TaskStatusCompleted: {}, // No transitions allowed from completed
	}

	allowed, exists := validTransitions[current]
	if !exists {
		return errors.New("invalid current status")
	}

	for _, allowedStatus := range allowed {
		if new == allowedStatus {
			return nil
		}
	}

	return errors.New("invalid status transition")
}

// TaskLogService handles task log business logic
type TaskLogService struct {
	taskLogRepo *repository.TaskLogRepository
}

func NewTaskLogService(taskLogRepo *repository.TaskLogRepository) *TaskLogService {
	return &TaskLogService{taskLogRepo: taskLogRepo}
}

func (s *TaskLogService) CreateTaskLog(taskLog *models.TaskLog) error {
	return s.taskLogRepo.Create(taskLog)
}

func (s *TaskLogService) GetTaskLogByID(id uint) (*models.TaskLog, error) {
	return s.taskLogRepo.FindByID(id)
}

func (s *TaskLogService) ListTaskLogs(taskID uint, limit, offset int) ([]models.TaskLog, error) {
	return s.taskLogRepo.ListByTaskID(taskID, limit, offset)
}

func (s *TaskLogService) DeleteTaskLog(id uint) error {
	return s.taskLogRepo.Delete(id)
}

// StatsService handles statistics business logic
type StatsService struct {
	taskRepo      *repository.TaskRepository
	userRepo      *repository.UserRepository
	groupRepo     *repository.GroupRepository
	namespaceRepo *repository.NamespaceRepository
	dailyStatRepo *repository.DailyStatRepository
	agentRepo     *repository.AgentRepository
}

func NewStatsService(taskRepo *repository.TaskRepository, userRepo *repository.UserRepository, groupRepo *repository.GroupRepository, namespaceRepo *repository.NamespaceRepository, dailyStatRepo *repository.DailyStatRepository, agentRepo *repository.AgentRepository) *StatsService {
	return &StatsService{
		taskRepo:      taskRepo,
		userRepo:      userRepo,
		groupRepo:     groupRepo,
		namespaceRepo: namespaceRepo,
		dailyStatRepo: dailyStatRepo,
		agentRepo:     agentRepo,
	}
}

// UserStats represents statistics for a user
type UserStats struct {
	UserID         uint  `json:"user_id"`
	TotalTasks     int64 `json:"total_tasks"`
	TodoTasks      int64 `json:"todo_tasks"`
	InProgressTasks int64 `json:"in_progress_tasks"`
	BlockedTasks   int64 `json:"blocked_tasks"`
	CompletedTasks int64 `json:"completed_tasks"`
	CreatedTasks   int64 `json:"created_tasks"`
	AssignedTasks  int64 `json:"assigned_tasks"`
}

func (s *StatsService) GetUserStats(userID uint) (*UserStats, error) {
	// Verify user exists
	_, err := s.userRepo.FindByID(userID)
	if err != nil {
		return nil, err
	}

	stats := &UserStats{UserID: userID}

	// Get counts by status for created tasks
	todoStatus := models.TaskStatusTodo
	inProgressStatus := models.TaskStatusInProgress
	blockedStatus := models.TaskStatusBlocked
	completedStatus := models.TaskStatusCompleted
	creatorID := userID
	assigneeID := userID

	total, _ := s.taskRepo.Count(nil, nil, &creatorID, nil)
	stats.TotalTasks = total

	todo, _ := s.taskRepo.Count(&todoStatus, nil, &creatorID, nil)
	stats.TodoTasks = todo

	inProgress, _ := s.taskRepo.Count(&inProgressStatus, nil, &creatorID, nil)
	stats.InProgressTasks = inProgress

	blocked, _ := s.taskRepo.Count(&blockedStatus, nil, &creatorID, nil)
	stats.BlockedTasks = blocked

	completed, _ := s.taskRepo.Count(&completedStatus, nil, &creatorID, nil)
	stats.CompletedTasks = completed

	created, _ := s.taskRepo.Count(nil, nil, &creatorID, nil)
	stats.CreatedTasks = created

	assigned, _ := s.taskRepo.Count(nil, nil, nil, &assigneeID)
	stats.AssignedTasks = assigned

	return stats, nil
}

// NamespaceStats represents statistics for a namespace
type NamespaceStats struct {
	NamespaceID    uint  `json:"namespace_id"`
	TotalTasks     int64 `json:"total_tasks"`
	TodoTasks      int64 `json:"todo_tasks"`
	InProgressTasks int64 `json:"in_progress_tasks"`
	BlockedTasks   int64 `json:"blocked_tasks"`
	CompletedTasks int64 `json:"completed_tasks"`
}

func (s *StatsService) GetNamespaceStats(namespaceID uint) (*NamespaceStats, error) {
	// Verify namespace exists
	_, err := s.namespaceRepo.FindByID(namespaceID)
	if err != nil {
		return nil, err
	}

	stats := &NamespaceStats{NamespaceID: namespaceID}

	// Get agents in this namespace
	agents, err := s.namespaceRepo.GetAgentsByNamespaceID(namespaceID)
	if err != nil {
		return nil, err
	}

	var agentIDs []uint
	for _, agent := range agents {
		agentIDs = append(agentIDs, agent.ID)
	}

	if len(agentIDs) == 0 {
		return stats, nil
	}

	// Note: This is a simplified version, in production you'd want more efficient queries
	// For now, just return empty stats for namespace
	return stats, nil
}

// GroupStats represents statistics for a group
type GroupStats struct {
	GroupID        uint  `json:"group_id"`
	TotalTasks     int64 `json:"total_tasks"`
	TodoTasks      int64 `json:"todo_tasks"`
	InProgressTasks int64 `json:"in_progress_tasks"`
	BlockedTasks   int64 `json:"blocked_tasks"`
	CompletedTasks int64 `json:"completed_tasks"`
}

func (s *StatsService) GetGroupStats(groupID uint) (*GroupStats, error) {
	// Verify group exists
	_, err := s.groupRepo.FindByID(groupID)
	if err != nil {
		return nil, err
	}

	stats := &GroupStats{GroupID: groupID}

	// Get agents in this group
	agents, err := s.agentRepo.GetByGroupID(groupID)
	if err != nil {
		return nil, err
	}

	// For now, return empty stats - in production you'd aggregate from agents
	_ = agents

	return stats, nil
}

// CalendarStats represents daily completion statistics
type CalendarStats struct {
	Date          string `json:"date"`
	CompletedCount int    `json:"completed_count"`
}

func (s *StatsService) GetCalendarStats(userID uint, startDate, endDate time.Time) ([]CalendarStats, error) {
	// Verify user exists
	_, err := s.userRepo.FindByID(userID)
	if err != nil {
		return nil, err
	}

	stats, err := s.dailyStatRepo.ListByUserID(userID, startDate, endDate)
	if err != nil {
		return nil, err
	}

	var result []CalendarStats
	for _, stat := range stats {
		result = append(result, CalendarStats{
			Date:           stat.Date.Format("2006-01-02"),
			CompletedCount: stat.CompletedCount,
		})
	}

	return result, nil
}
