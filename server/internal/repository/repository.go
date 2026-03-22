package repository

import (
	"time"
	"vibe-view-server/internal/models"

	"gorm.io/gorm"
)

type UserRepository struct {
	db *gorm.DB
}

func NewUserRepository(db *gorm.DB) *UserRepository {
	return &UserRepository{db: db}
}

func (r *UserRepository) Create(user *models.User) error {
	return r.db.Create(user).Error
}

func (r *UserRepository) FindByID(id uint) (*models.User, error) {
	var user models.User
	err := r.db.First(&user, id).Error
	if err != nil {
		return nil, err
	}
	return &user, nil
}

func (r *UserRepository) FindByEmail(email string) (*models.User, error) {
	var user models.User
	err := r.db.Where("email = ?", email).First(&user).Error
	if err != nil {
		return nil, err
	}
	return &user, nil
}

func (r *UserRepository) FindByUsername(username string) (*models.User, error) {
	var user models.User
	err := r.db.Where("username = ?", username).First(&user).Error
	if err != nil {
		return nil, err
	}
	return &user, nil
}

func (r *UserRepository) FindByDingtalkID(dingtalkID string) (*models.User, error) {
	var user models.User
	err := r.db.Where("dingtalk_id = ?", dingtalkID).First(&user).Error
	if err != nil {
		return nil, err
	}
	return &user, nil
}

func (r *UserRepository) Update(user *models.User) error {
	return r.db.Save(user).Error
}

func (r *UserRepository) Delete(id uint) error {
	return r.db.Delete(&models.User{}, id).Error
}

func (r *UserRepository) List(limit, offset int) ([]models.User, error) {
	var users []models.User
	err := r.db.Limit(limit).Offset(offset).Find(&users).Error
	return users, err
}

type RoomRepository struct {
	db *gorm.DB
}

func NewRoomRepository(db *gorm.DB) *RoomRepository {
	return &RoomRepository{db: db}
}

func (r *RoomRepository) Create(room *models.Room) error {
	return r.db.Create(room).Error
}

func (r *RoomRepository) FindByID(id uint) (*models.Room, error) {
	var room models.Room
	err := r.db.First(&room, id).Error
	if err != nil {
		return nil, err
	}
	return &room, nil
}

func (r *RoomRepository) FindByName(name string) (*models.Room, error) {
	var room models.Room
	err := r.db.Where("name = ?", name).First(&room).Error
	if err != nil {
		return nil, err
	}
	return &room, nil
}

func (r *RoomRepository) Update(room *models.Room) error {
	return r.db.Save(room).Error
}

func (r *RoomRepository) Delete(id uint) error {
	return r.db.Delete(&models.Room{}, id).Error
}

func (r *RoomRepository) List(limit, offset int, isPrivate *bool) ([]models.Room, error) {
	var rooms []models.Room
	query := r.db.Preload("Owner")
	if isPrivate != nil {
		query = query.Where("is_private = ?", *isPrivate)
	}
	err := query.Limit(limit).Offset(offset).Find(&rooms).Error
	return rooms, err
}

func (r *RoomRepository) GetUserRooms(userID uint) ([]models.Room, error) {
	var rooms []models.Room
	err := r.db.Joins("JOIN user_rooms ON user_rooms.room_id = rooms.id").
		Where("user_rooms.user_id = ?", userID).
		Preload("Owner").
		Find(&rooms).Error
	return rooms, err
}

func (r *RoomRepository) AddUser(roomID, userID uint, role string) error {
	userRoom := &models.UserRoom{
		UserID: userID,
		RoomID: roomID,
		Role:   role,
	}
	return r.db.Create(userRoom).Error
}

func (r *RoomRepository) RemoveUser(roomID, userID uint) error {
	return r.db.Where("room_id = ? AND user_id = ?", roomID, userID).Delete(&models.UserRoom{}).Error
}

func (r *RoomRepository) IsUserInRoom(roomID, userID uint) bool {
	var count int64
	r.db.Model(&models.UserRoom{}).Where("room_id = ? AND user_id = ?", roomID, userID).Count(&count)
	return count > 0
}

type MessageRepository struct {
	db *gorm.DB
}

func NewMessageRepository(db *gorm.DB) *MessageRepository {
	return &MessageRepository{db: db}
}

func (r *MessageRepository) Create(message *models.Message) error {
	return r.db.Create(message).Error
}

func (r *MessageRepository) FindByID(id uint) (*models.Message, error) {
	var message models.Message
	err := r.db.First(&message, id).Error
	if err != nil {
		return nil, err
	}
	return &message, nil
}

func (r *MessageRepository) ListByRoom(roomID uint, limit, offset int) ([]models.Message, error) {
	var messages []models.Message
	err := r.db.Where("room_id = ?", roomID).
		Preload("User").
		Order("created_at DESC").
		Limit(limit).
		Offset(offset).
		Find(&messages).Error
	return messages, err
}

func (r *MessageRepository) Delete(id uint) error {
	return r.db.Delete(&models.Message{}, id).Error
}

func (r *MessageRepository) DeleteByRoom(roomID uint) error {
	return r.db.Where("room_id = ?", roomID).Delete(&models.Message{}).Error
}

// GroupRepository handles database operations for groups
type GroupRepository struct {
	db *gorm.DB
}

func NewGroupRepository(db *gorm.DB) *GroupRepository {
	return &GroupRepository{db: db}
}

func (r *GroupRepository) Create(group *models.Group) error {
	return r.db.Create(group).Error
}

func (r *GroupRepository) FindByID(id uint) (*models.Group, error) {
	var group models.Group
	err := r.db.Preload("Owner").First(&group, id).Error
	if err != nil {
		return nil, err
	}
	return &group, nil
}

func (r *GroupRepository) FindByName(name string) (*models.Group, error) {
	var group models.Group
	err := r.db.Where("name = ?", name).First(&group).Error
	if err != nil {
		return nil, err
	}
	return &group, nil
}

func (r *GroupRepository) Update(group *models.Group) error {
	return r.db.Save(group).Error
}

func (r *GroupRepository) Delete(id uint) error {
	return r.db.Delete(&models.Group{}, id).Error
}

func (r *GroupRepository) Count() (int64, error) {
	var count int64
	err := r.db.Model(&models.Group{}).Count(&count).Error
	return count, err
}

func (r *GroupRepository) ListWithMembers(limit, offset int) ([]models.Group, error) {
	var groups []models.Group
	err := r.db.Preload("Owner").Preload("Members").Limit(limit).Offset(offset).Find(&groups).Error
	return groups, err
}

func (r *GroupRepository) List(limit, offset int) ([]models.Group, error) {
	var groups []models.Group
	err := r.db.Preload("Owner").Limit(limit).Offset(offset).Find(&groups).Error
	return groups, err
}

func (r *GroupRepository) GetByOwnerID(ownerID uint) ([]models.Group, error) {
	var groups []models.Group
	err := r.db.Where("owner_id = ?", ownerID).Preload("Owner").Find(&groups).Error
	return groups, err
}

func (r *GroupRepository) GetByGroupID(groupID uint) ([]models.Agent, error) {
	var agents []models.Agent
	err := r.db.Where("group_id = ?", groupID).Find(&agents).Error
	return agents, err
}

// GroupMember operations
func (r *GroupRepository) AddMember(groupID, userID uint, role models.GroupMemberRole) error {
	member := &models.GroupMember{
		GroupID: groupID,
		UserID:  userID,
		Role:    role,
	}
	return r.db.Create(member).Error
}

func (r *GroupRepository) RemoveMember(groupID, userID uint) error {
	return r.db.Where("group_id = ? AND user_id = ?", groupID, userID).Delete(&models.GroupMember{}).Error
}

func (r *GroupRepository) GetMembers(groupID uint) ([]models.GroupMember, error) {
	var members []models.GroupMember
	err := r.db.Where("group_id = ?", groupID).Preload("User").Find(&members).Error
	return members, err
}

func (r *GroupRepository) GetMemberRole(groupID, userID uint) (*models.GroupMember, error) {
	var member models.GroupMember
	err := r.db.Where("group_id = ? AND user_id = ?", groupID, userID).First(&member).Error
	if err != nil {
		return nil, err
	}
	return &member, nil
}

func (r *GroupRepository) IsMember(groupID, userID uint) bool {
	var count int64
	r.db.Model(&models.GroupMember{}).Where("group_id = ? AND user_id = ?", groupID, userID).Count(&count)
	return count > 0
}

func (r *GroupRepository) CountMembers(groupID uint) (int64, error) {
	var count int64
	err := r.db.Model(&models.GroupMember{}).Where("group_id = ?", groupID).Count(&count).Error
	return count, err
}

// NamespaceRepository handles database operations for namespaces
type NamespaceRepository struct {
	db *gorm.DB
}

func NewNamespaceRepository(db *gorm.DB) *NamespaceRepository {
	return &NamespaceRepository{db: db}
}

func (r *NamespaceRepository) Create(ns *models.Namespace) error {
	return r.db.Create(ns).Error
}

func (r *NamespaceRepository) FindByID(id uint) (*models.Namespace, error) {
	var ns models.Namespace
	err := r.db.Preload("Group").First(&ns, id).Error
	if err != nil {
		return nil, err
	}
	return &ns, nil
}

func (r *NamespaceRepository) FindByName(name string, groupID uint) (*models.Namespace, error) {
	var ns models.Namespace
	err := r.db.Where("name = ? AND group_id = ?", name, groupID).First(&ns).Error
	if err != nil {
		return nil, err
	}
	return &ns, nil
}

func (r *NamespaceRepository) Update(ns *models.Namespace) error {
	return r.db.Save(ns).Error
}

func (r *NamespaceRepository) Delete(id uint) error {
	return r.db.Delete(&models.Namespace{}, id).Error
}

func (r *NamespaceRepository) List(limit, offset int) ([]models.Namespace, error) {
	var namespaces []models.Namespace
	err := r.db.Preload("Group").Limit(limit).Offset(offset).Find(&namespaces).Error
	return namespaces, err
}

func (r *NamespaceRepository) GetByGroupID(groupID uint) ([]models.Namespace, error) {
	var namespaces []models.Namespace
	err := r.db.Where("group_id = ?", groupID).Preload("Group").Find(&namespaces).Error
	return namespaces, err
}

func (r *NamespaceRepository) GetAgentsByNamespaceID(namespaceID uint) ([]models.Agent, error) {
	var agents []models.Agent
	err := r.db.Where("namespace_id = ?", namespaceID).Find(&agents).Error
	return agents, err
}

// AgentRepository handles database operations for agents
type AgentRepository struct {
	db *gorm.DB
}

func NewAgentRepository(db *gorm.DB) *AgentRepository {
	return &AgentRepository{db: db}
}

func (r *AgentRepository) Create(agent *models.Agent) error {
	return r.db.Create(agent).Error
}

func (r *AgentRepository) FindByID(id uint) (*models.Agent, error) {
	var agent models.Agent
	err := r.db.Preload("Group").Preload("Namespace").First(&agent, id).Error
	if err != nil {
		return nil, err
	}
	return &agent, nil
}

func (r *AgentRepository) FindByName(name string, groupID uint) (*models.Agent, error) {
	var agent models.Agent
	err := r.db.Where("name = ? AND group_id = ?", name, groupID).First(&agent).Error
	if err != nil {
		return nil, err
	}
	return &agent, nil
}

func (r *AgentRepository) Update(agent *models.Agent) error {
	return r.db.Save(agent).Error
}

func (r *AgentRepository) Delete(id uint) error {
	return r.db.Delete(&models.Agent{}, id).Error
}

func (r *AgentRepository) Count() (int64, error) {
	var count int64
	err := r.db.Model(&models.Agent{}).Count(&count).Error
	return count, err
}

func (r *AgentRepository) CountActive() (int64, error) {
	var count int64
	err := r.db.Model(&models.Agent{}).Where("status = ?", models.AgentStatusActive).Count(&count).Error
	return count, err
}

func (r *AgentRepository) List(limit, offset int) ([]models.Agent, error) {
	var agents []models.Agent
	err := r.db.Preload("Group").Preload("Namespace").Limit(limit).Offset(offset).Find(&agents).Error
	return agents, err
}

func (r *AgentRepository) GetByGroupID(groupID uint) ([]models.Agent, error) {
	var agents []models.Agent
	err := r.db.Where("group_id = ?", groupID).Preload("Group").Preload("Namespace").Find(&agents).Error
	return agents, err
}

func (r *AgentRepository) GetByNamespaceID(namespaceID uint) ([]models.Agent, error) {
	var agents []models.Agent
	err := r.db.Where("namespace_id = ?", namespaceID).Preload("Group").Preload("Namespace").Find(&agents).Error
	return agents, err
}

func (r *AgentRepository) ListByCreator(creatorID uint, limit, offset int) ([]models.Agent, error) {
	var agents []models.Agent
	err := r.db.Where("creator_id = ?", creatorID).Preload("Group").Preload("Namespace").Limit(limit).Offset(offset).Find(&agents).Error
	return agents, err
}

func (r *AgentRepository) UpdateStatus(id uint, status models.AgentStatus) error {
	return r.db.Model(&models.Agent{}).Where("id = ?", id).Update("status", status).Error
}

func (r *AgentRepository) UpdateHeartbeat(id uint) error {
	return r.db.Model(&models.Agent{}).Where("id = ?", id).Update("last_heartbeat", time.Now()).Error
}

func (r *AgentRepository) ClearDefaultInGroup(groupID uint) error {
	return r.db.Model(&models.Agent{}).Where("group_id = ?", groupID).Update("is_default", false).Error
}

// TaskRepository handles database operations for tasks
type TaskRepository struct {
	db *gorm.DB
}

func NewTaskRepository(db *gorm.DB) *TaskRepository {
	return &TaskRepository{db: db}
}

func (r *TaskRepository) Create(task *models.Task) error {
	return r.db.Create(task).Error
}

func (r *TaskRepository) FindByID(id uint) (*models.Task, error) {
	var task models.Task
	err := r.db.Preload("Agent").Preload("Creator").Preload("Assignee").Preload("Logs").First(&task, id).Error
	if err != nil {
		return nil, err
	}
	return &task, nil
}

func (r *TaskRepository) Update(task *models.Task) error {
	return r.db.Save(task).Error
}

func (r *TaskRepository) Delete(id uint) error {
	return r.db.Delete(&models.Task{}, id).Error
}

func (r *TaskRepository) List(limit, offset int, status *models.TaskStatus, agentID *uint, creatorID *uint, assigneeID *uint) ([]models.Task, error) {
	var tasks []models.Task
	query := r.db.Preload("Agent").Preload("Creator").Preload("Assignee")

	if status != nil {
		query = query.Where("status = ?", *status)
	}
	if agentID != nil {
		query = query.Where("agent_id = ?", *agentID)
	}
	if creatorID != nil {
		query = query.Where("creator_id = ?", *creatorID)
	}
	if assigneeID != nil {
		query = query.Where("assignee_id = ?", *assigneeID)
	}

	err := query.Order("created_at DESC").Limit(limit).Offset(offset).Find(&tasks).Error
	return tasks, err
}

func (r *TaskRepository) Count(status *models.TaskStatus, agentID *uint, creatorID *uint, assigneeID *uint) (int64, error) {
	var count int64
	query := r.db.Model(&models.Task{})

	if status != nil {
		query = query.Where("status = ?", *status)
	}
	if agentID != nil {
		query = query.Where("agent_id = ?", *agentID)
	}
	if creatorID != nil {
		query = query.Where("creator_id = ?", *creatorID)
	}
	if assigneeID != nil {
		query = query.Where("assignee_id = ?", *assigneeID)
	}

	err := query.Count(&count).Error
	return count, err
}

func (r *TaskRepository) UpdateStatus(id uint, status models.TaskStatus) error {
	updates := map[string]interface{}{
		"status": status,
	}

	// Set started_at when moving to in_progress
	if status == models.TaskStatusInProgress {
		updates["started_at"] = time.Now()
	}
	// Set completed_at when moving to completed
	if status == models.TaskStatusCompleted {
		now := time.Now()
		updates["completed_at"] = &now
	}

	return r.db.Model(&models.Task{}).Where("id = ?", id).Updates(updates).Error
}

// TaskLogRepository handles database operations for task logs
type TaskLogRepository struct {
	db *gorm.DB
}

func NewTaskLogRepository(db *gorm.DB) *TaskLogRepository {
	return &TaskLogRepository{db: db}
}

func (r *TaskLogRepository) Create(taskLog *models.TaskLog) error {
	return r.db.Create(taskLog).Error
}

func (r *TaskLogRepository) FindByID(id uint) (*models.TaskLog, error) {
	var taskLog models.TaskLog
	err := r.db.Preload("Task").First(&taskLog, id).Error
	if err != nil {
		return nil, err
	}
	return &taskLog, nil
}

func (r *TaskLogRepository) ListByTaskID(taskID uint, limit, offset int) ([]models.TaskLog, error) {
	var taskLogs []models.TaskLog
	err := r.db.Where("task_id = ?", taskID).
		Order("timestamp DESC").
		Limit(limit).
		Offset(offset).
		Find(&taskLogs).Error
	return taskLogs, err
}

func (r *TaskLogRepository) Delete(id uint) error {
	return r.db.Delete(&models.TaskLog{}, id).Error
}

func (r *TaskLogRepository) DeleteByTaskID(taskID uint) error {
	return r.db.Where("task_id = ?", taskID).Delete(&models.TaskLog{}).Error
}

// DailyStatRepository handles database operations for daily statistics
type DailyStatRepository struct {
	db *gorm.DB
}

func NewDailyStatRepository(db *gorm.DB) *DailyStatRepository {
	return &DailyStatRepository{db: db}
}

func (r *DailyStatRepository) Create(stat *models.DailyStat) error {
	return r.db.Create(stat).Error
}

func (r *DailyStatRepository) FindByUserAndDate(userID uint, date time.Time) (*models.DailyStat, error) {
	var stat models.DailyStat
	startOfDay := time.Date(date.Year(), date.Month(), date.Day(), 0, 0, 0, 0, date.Location())
	endOfDay := startOfDay.Add(24 * time.Hour)

	err := r.db.Where("user_id = ? AND date >= ? AND date < ?", userID, startOfDay, endOfDay).First(&stat).Error
	if err != nil {
		return nil, err
	}
	return &stat, nil
}

func (r *DailyStatRepository) Update(stat *models.DailyStat) error {
	return r.db.Save(stat).Error
}

func (r *DailyStatRepository) ListByUserID(userID uint, startDate, endDate time.Time) ([]models.DailyStat, error) {
	var stats []models.DailyStat
	err := r.db.Where("user_id = ? AND date >= ? AND date <= ?", userID, startDate, endDate).
		Order("date ASC").
		Find(&stats).Error
	return stats, err
}

func (r *DailyStatRepository) IncrementCompletedCount(userID uint, date time.Time) error {
	startOfDay := time.Date(date.Year(), date.Month(), date.Day(), 0, 0, 0, 0, date.Location())

	return r.db.Model(&models.DailyStat{}).
		Where("user_id = ? AND date = ?", userID, startOfDay).
		UpdateColumn("completed_count", gorm.Expr("completed_count + ?", 1)).Error
}
