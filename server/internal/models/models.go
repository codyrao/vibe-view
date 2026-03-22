package models

import (
	"encoding/json"
	"time"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

type UserRole string
type Language string
type Theme string

const (
	RoleAdmin  UserRole = "admin"
	RoleMember UserRole = "member"

	LanguageZhCN Language = "zh-CN"
	LanguageEnUS Language = "en-US"

	ThemeLight  Theme = "light"
	ThemeDark   Theme = "dark"
	ThemeSystem Theme = "system"
)

type User struct {
	ID             uint           `gorm:"primarykey" json:"id"`
	CreatedAt      time.Time      `json:"created_at"`
	UpdatedAt      time.Time      `json:"updated_at"`
	DeletedAt      gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`
	Username       string         `gorm:"uniqueIndex;size:50;not null" json:"username"`
	Email          string         `gorm:"uniqueIndex;size:100;not null" json:"email"`
	Password       string         `gorm:"size:255;not null" json:"-"`
	Nickname       string         `gorm:"size:100" json:"nickname"`
	Avatar         string         `gorm:"size:255" json:"avatar"`
	Role           UserRole       `gorm:"size:20;default:'member'" json:"role"`
	DingtalkID     string         `gorm:"size:100" json:"dingtalk_id"`
	DingtalkNickname string       `gorm:"size:100" json:"dingtalk_nickname"`
	Language       Language       `gorm:"size:10;default:'zh-CN'" json:"language"`
	Theme          Theme          `gorm:"size:10;default:'system'" json:"theme"`
	LastLoginAt    *time.Time     `json:"last_login_at"`
	Status         string         `gorm:"size:20;default:'active'" json:"status"`

	// Relations
	OwnedGroups     []Group        `gorm:"foreignKey:OwnerID" json:"owned_groups,omitempty"`
	GroupMemberships []GroupMember `gorm:"foreignKey:UserID" json:"group_memberships,omitempty"`
	CreatedTasks    []Task         `gorm:"foreignKey:CreatorID" json:"created_tasks,omitempty"`
	AssignedTasks   []Task         `gorm:"foreignKey:AssigneeID" json:"assigned_tasks,omitempty"`
	DailyStats      []DailyStat    `gorm:"foreignKey:UserID" json:"daily_stats,omitempty"`
}

func (u *User) TableName() string {
	return "users"
}

func (u *User) BeforeCreate(tx *gorm.DB) error {
	if u.Nickname == "" {
		u.Nickname = u.Username
	}
	return nil
}

func (u *User) SetPassword(password string) error {
	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return err
	}
	u.Password = string(hashedPassword)
	return nil
}

func (u *User) CheckPassword(password string) bool {
	err := bcrypt.CompareHashAndPassword([]byte(u.Password), []byte(password))
	return err == nil
}

type Room struct {
	ID          uint           `gorm:"primarykey" json:"id"`
	CreatedAt   time.Time      `json:"created_at"`
	UpdatedAt   time.Time      `json:"updated_at"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`
	Name        string         `gorm:"size:100;not null" json:"name"`
	Description string         `gorm:"size:500" json:"description"`
	OwnerID     uint           `gorm:"not null" json:"owner_id"`
	Owner       *User          `gorm:"foreignKey:OwnerID" json:"owner,omitempty"`
	IsPrivate   bool           `gorm:"default:false" json:"is_private"`
	MaxUsers    int            `gorm:"default:100" json:"max_users"`
	Status      string         `gorm:"size:20;default:'active'" json:"status"`
}

func (r *Room) TableName() string {
	return "rooms"
}

type Message struct {
	ID        uint           `gorm:"primarykey" json:"id"`
	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`
	RoomID    uint           `gorm:"index;not null" json:"room_id"`
	Room      *Room          `gorm:"foreignKey:RoomID" json:"room,omitempty"`
	UserID    uint           `gorm:"index;not null" json:"user_id"`
	User      *User          `gorm:"foreignKey:UserID" json:"user,omitempty"`
	Content   string         `gorm:"type:text;not null" json:"content"`
	Type      string         `gorm:"size:20;default:'text'" json:"type"`
	Status    string         `gorm:"size:20;default:'sent'" json:"status"`
}

func (m *Message) TableName() string {
	return "messages"
}

type UserRoom struct {
	ID        uint           `gorm:"primarykey" json:"id"`
	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`
	UserID    uint           `gorm:"index;not null" json:"user_id"`
	User      *User          `gorm:"foreignKey:UserID" json:"user,omitempty"`
	RoomID    uint           `gorm:"index;not null" json:"room_id"`
	Room      *Room          `gorm:"foreignKey:RoomID" json:"room,omitempty"`
	Role      string         `gorm:"size:20;default:'member'" json:"role"`
	JoinedAt  time.Time      `json:"joined_at"`
}

func (ur *UserRoom) TableName() string {
	return "user_rooms"
}

func (ur *UserRoom) BeforeCreate(tx *gorm.DB) error {
	ur.JoinedAt = time.Now()
	return nil
}

// Group represents a group entity
type Group struct {
	ID          uint           `gorm:"primarykey" json:"id"`
	CreatedAt   time.Time      `json:"created_at"`
	UpdatedAt   time.Time      `json:"updated_at"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`
	Name        string         `gorm:"size:100;not null" json:"name"`
	Description string         `gorm:"size:500" json:"description"`
	OwnerID     uint           `gorm:"not null" json:"owner_id"`
	Owner       *User          `gorm:"foreignKey:OwnerID" json:"owner,omitempty"`

	// Relations
	Members    []GroupMember `gorm:"foreignKey:GroupID" json:"members,omitempty"`
	Namespaces []Namespace   `gorm:"foreignKey:GroupID" json:"namespaces,omitempty"`
	Agents     []Agent       `gorm:"foreignKey:GroupID" json:"agents,omitempty"`
}

func (g *Group) TableName() string {
	return "groups"
}

// GroupMember represents the many-to-many relationship between users and groups
type GroupMemberRole string

const (
	GroupRoleOwner  GroupMemberRole = "owner"
	GroupRoleAdmin  GroupMemberRole = "admin"
	GroupRoleMember GroupMemberRole = "member"
)

type GroupMember struct {
	ID        uint           `gorm:"primarykey" json:"id"`
	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`
	GroupID   uint           `gorm:"index;not null" json:"group_id"`
	Group     *Group         `gorm:"foreignKey:GroupID" json:"group,omitempty"`
	UserID    uint           `gorm:"index;not null" json:"user_id"`
	User      *User          `gorm:"foreignKey:UserID" json:"user,omitempty"`
	Role      GroupMemberRole `gorm:"size:20;default:'member'" json:"role"`
}

func (gm *GroupMember) TableName() string {
	return "group_members"
}

// Namespace represents a namespace entity
type Namespace struct {
	ID          uint           `gorm:"primarykey" json:"id"`
	CreatedAt   time.Time      `json:"created_at"`
	UpdatedAt   time.Time      `json:"updated_at"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`
	Name        string         `gorm:"size:100;not null" json:"name"`
	Description string         `gorm:"size:500" json:"description"`
	GroupID     uint           `gorm:"index;not null" json:"group_id"`
	Group       *Group         `gorm:"foreignKey:GroupID" json:"group,omitempty"`

	// Relations
	Agents []Agent `gorm:"foreignKey:NamespaceID" json:"agents,omitempty"`
}

func (n *Namespace) TableName() string {
	return "namespaces"
}

// AgentType represents the type of agent
type AgentType string

const (
	AgentTypeClaudeCode AgentType = "claude_code"
	AgentTypeCodex      AgentType = "codex"
	AgentTypeWebsocket AgentType = "websocket"
)

// AgentStatus represents the status of an agent
type AgentStatus string

const (
	AgentStatusActive   AgentStatus = "active"
	AgentStatusInactive AgentStatus = "inactive"
	AgentStatusError    AgentStatus = "error"
)

// Agent represents an agent entity
type Agent struct {
	ID            uint           `gorm:"primarykey" json:"id"`
	CreatedAt     time.Time      `json:"created_at"`
	UpdatedAt     time.Time      `json:"updated_at"`
	DeletedAt     gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`
	Name          string         `gorm:"size:100;not null" json:"name"`
	Type          AgentType      `gorm:"size:20;not null" json:"type"`
	Config        string         `gorm:"type:text" json:"config"`
	NamespaceID   *uint          `gorm:"index" json:"namespace_id"`
	Namespace     *Namespace     `gorm:"foreignKey:NamespaceID" json:"namespace,omitempty"`
	GroupID       uint           `gorm:"index;not null" json:"group_id"`
	Group         *Group         `gorm:"foreignKey:GroupID" json:"group,omitempty"`
	CreatorID     *uint          `gorm:"index" json:"creator_id"`
	Creator       *User          `gorm:"foreignKey:CreatorID" json:"creator,omitempty"`
	Status        AgentStatus   `gorm:"size:20;default:'inactive'" json:"status"`
	Workspace     string         `gorm:"size:500" json:"workspace"`
	LastHeartbeat *time.Time     `json:"last_heartbeat"`
	IsDefault     bool           `gorm:"default:false" json:"is_default"`
	ExecutionMode string         `gorm:"size:50" json:"execution_mode"`

	// Relations
	Tasks    []Task         `gorm:"foreignKey:AgentID" json:"tasks,omitempty"`
	Sessions []AgentSession `gorm:"foreignKey:AgentID" json:"sessions,omitempty"`
}

func (a *Agent) TableName() string {
	return "agents"
}

// GetConfig parses the Config JSON field
func (a *Agent) GetConfig() (map[string]interface{}, error) {
	if a.Config == "" {
		return nil, nil
	}
	var config map[string]interface{}
	err := json.Unmarshal([]byte(a.Config), &config)
	return config, err
}

// SetConfig sets the Config field from a map
func (a *Agent) SetConfig(config map[string]interface{}) error {
	data, err := json.Marshal(config)
	if err != nil {
		return err
	}
	a.Config = string(data)
	return nil
}

// TaskStatus represents the status of a task
type TaskStatus string

const (
	TaskStatusTodo       TaskStatus = "todo"
	TaskStatusInProgress TaskStatus = "in_progress"
	TaskStatusBlocked    TaskStatus = "blocked"
	TaskStatusCompleted  TaskStatus = "completed"
)

// TaskPriority represents the priority of a task
type TaskPriority string

const (
	TaskPriorityLow    TaskPriority = "low"
	TaskPriorityMedium TaskPriority = "medium"
	TaskPriorityHigh   TaskPriority = "high"
)

// Task represents a task entity
type Task struct {
	ID             uint           `gorm:"primarykey" json:"id"`
	CreatedAt      time.Time      `json:"created_at"`
	UpdatedAt      time.Time      `json:"updated_at"`
	DeletedAt      gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`
	Title          string         `gorm:"size:200;not null" json:"title"`
	Description    string         `gorm:"type:text" json:"description"`
	AgentID        *uint          `gorm:"index" json:"agent_id"`
	Agent          *Agent         `gorm:"foreignKey:AgentID" json:"agent,omitempty"`
	CreatorID      uint           `gorm:"index;not null" json:"creator_id"`
	Creator        *User          `gorm:"foreignKey:CreatorID" json:"creator,omitempty"`
	AssigneeID     *uint          `gorm:"index" json:"assignee_id"`
	Assignee       *User          `gorm:"foreignKey:AssigneeID" json:"assignee,omitempty"`
	Status         TaskStatus     `gorm:"size:20;default:'todo'" json:"status"`
	Priority       TaskPriority   `gorm:"size:20;default:'medium'" json:"priority"`
	Input          string         `gorm:"type:text" json:"input"`
	Output         string         `gorm:"type:text" json:"output"`
	StartedAt      *time.Time     `json:"started_at"`
	CompletedAt    *time.Time     `json:"completed_at"`
	ExecutionMode  string         `gorm:"size:50" json:"execution_mode"`

	// Relations
	Logs []TaskLog `gorm:"foreignKey:TaskID" json:"logs,omitempty"`
}

func (t *Task) TableName() string {
	return "tasks"
}

// TaskLogType represents the type of task log
type TaskLogType string

const (
	TaskLogTypeInput  TaskLogType = "input"
	TaskLogTypeOutput TaskLogType = "output"
	TaskLogTypeError  TaskLogType = "error"
)

// TaskLog represents a task log entity
type TaskLog struct {
	ID        uint           `gorm:"primarykey" json:"id"`
	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`
	TaskID    uint           `gorm:"index;not null" json:"task_id"`
	Task      *Task          `gorm:"foreignKey:TaskID" json:"task,omitempty"`
	Type      TaskLogType    `gorm:"size:20;not null" json:"type"`
	Content   string         `gorm:"type:text" json:"content"`
	Timestamp time.Time      `json:"timestamp"`
}

func (tl *TaskLog) TableName() string {
	return "task_logs"
}

func (tl *TaskLog) BeforeCreate(tx *gorm.DB) error {
	if tl.Timestamp.IsZero() {
		tl.Timestamp = time.Now()
	}
	return nil
}

// SessionStatus represents the status of an agent session
type SessionStatus string

const (
	SessionStatusActive   SessionStatus = "active"
	SessionStatusInactive SessionStatus = "inactive"
	SessionStatusEnded    SessionStatus = "ended"
)

// AgentSession represents an agent session entity
type AgentSession struct {
	ID        uint            `gorm:"primarykey" json:"id"`
	CreatedAt time.Time       `json:"created_at"`
	UpdatedAt time.Time       `json:"updated_at"`
	DeletedAt gorm.DeletedAt  `gorm:"index" json:"deleted_at,omitempty"`
	AgentID   uint            `gorm:"index;not null" json:"agent_id"`
	Agent     *Agent           `gorm:"foreignKey:AgentID" json:"agent,omitempty"`
	TaskID    *uint            `gorm:"index" json:"task_id"`
	Task      *Task            `gorm:"foreignKey:TaskID" json:"task,omitempty"`
	UserID    uint             `gorm:"index;not null" json:"user_id"`
	User      *User            `gorm:"foreignKey:UserID" json:"user,omitempty"`
	Status    SessionStatus    `gorm:"size:20;default:'active'" json:"status"`
	StartedAt time.Time       `json:"started_at"`
	EndedAt   *time.Time       `json:"ended_at"`
}

func (as *AgentSession) TableName() string {
	return "agent_sessions"
}

// DailyStat represents daily statistics for a user
type DailyStat struct {
	ID              uint           `gorm:"primarykey" json:"id"`
	CreatedAt       time.Time      `json:"created_at"`
	UpdatedAt       time.Time      `json:"updated_at"`
	DeletedAt       gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`
	UserID          uint           `gorm:"uniqueIndex:idx_user_date;not null" json:"user_id"`
	User            *User          `gorm:"foreignKey:UserID" json:"user,omitempty"`
	Date            time.Time      `gorm:"uniqueIndex:idx_user_date;not null" json:"date"`
	CompletedCount  int            `gorm:"default:0" json:"completed_count"`
}

func (ds *DailyStat) TableName() string {
	return "daily_stats"
}
