package main

import (
	"context"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"vibe-view-server/internal/config"
	"vibe-view-server/internal/handlers"
	"vibe-view-server/internal/middleware"
	"vibe-view-server/internal/repository"
	"vibe-view-server/internal/services"
	"vibe-view-server/internal/websocket"

	"github.com/gin-gonic/gin"
	"github.com/sirupsen/logrus"
)

func main() {
	// Initialize logger
	logger := logrus.New()
	logger.SetFormatter(&logrus.JSONFormatter{
		TimestampFormat: time.RFC3339,
	})
	logger.SetOutput(os.Stdout)
	logger.SetLevel(logrus.InfoLevel)

	// Load configuration
	cfg, err := config.LoadConfig()
	if err != nil {
		logger.Fatalf("Failed to load configuration: %v", err)
	}
	logger.Info("Configuration loaded successfully")

	// Initialize database
	db, err := config.InitDB(cfg)
	if err != nil {
		logger.Fatalf("Failed to initialize database: %v", err)
	}
	logger.Info("Database connected successfully")

	// Run migrations
	if err := config.RunMigrations(db); err != nil {
		logger.Fatalf("Failed to run migrations: %v", err)
	}
	logger.Info("Database migrations completed")

	// Initialize repositories
	userRepo := repository.NewUserRepository(db)
	roomRepo := repository.NewRoomRepository(db)
	messageRepo := repository.NewMessageRepository(db)
	groupRepo := repository.NewGroupRepository(db)
	namespaceRepo := repository.NewNamespaceRepository(db)
	agentRepo := repository.NewAgentRepository(db)
	taskRepo := repository.NewTaskRepository(db)
	taskLogRepo := repository.NewTaskLogRepository(db)
	dailyStatRepo := repository.NewDailyStatRepository(db)

	// Initialize services
	authService := services.NewAuthService(userRepo, cfg.JWT.Secret)
	userService := services.NewUserService(userRepo)
	roomService := services.NewRoomService(roomRepo)
	messageService := services.NewMessageService(messageRepo)
	groupService := services.NewGroupService(groupRepo)
	namespaceService := services.NewNamespaceService(namespaceRepo)
	agentService := services.NewAgentService(agentRepo)
	taskService := services.NewTaskService(taskRepo, taskLogRepo, dailyStatRepo)
	taskLogService := services.NewTaskLogService(taskLogRepo)
	statsService := services.NewStatsService(taskRepo, userRepo, groupRepo, namespaceRepo, dailyStatRepo, agentRepo)
	wsHub := websocket.NewHub(messageService, roomService, taskService)

	// Initialize handlers
	authHandler := handlers.NewAuthHandler(authService)
	userHandler := handlers.NewUserHandler(userService)
	roomHandler := handlers.NewRoomHandler(roomService)
	messageHandler := handlers.NewMessageHandler(messageService)
	groupHandler := handlers.NewGroupHandler(groupService)
	namespaceHandler := handlers.NewNamespaceHandler(namespaceService)
	agentHandler := handlers.NewAgentHandler(agentService, taskService)
	taskHandler := handlers.NewTaskHandler(taskService)
	taskLogHandler := handlers.NewTaskLogHandler(taskLogService)
	statsHandler := handlers.NewStatsHandler(statsService, taskService, groupService, agentService)
	wsHandler := websocket.NewWSHandler(wsHub)

	// Setup router
	router := gin.Default()
	router.Use(middleware.CorsMiddleware())
	router.Use(middleware.LoggerMiddleware(logger))

	// Health check endpoint
	router.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"status":  "healthy",
			"message": "vibe-view-server is running",
			"time":    time.Now().Format(time.RFC3339),
		})
	})

	// API v1 routes
	v1 := router.Group("/api/v1")
	{
		// Auth routes (public)
		auth := v1.Group("/auth")
		{
			auth.POST("/register", authHandler.Register)
			auth.POST("/login", authHandler.Login)
			auth.POST("/dingtalk", authHandler.DingtalkLogin)
			auth.POST("/refresh", authHandler.RefreshToken)
		}

		// Protected routes
		protected := v1.Group("")
		protected.Use(middleware.AuthMiddleware(authService))
		{
			// Auth logout
			protected.POST("/auth/logout", authHandler.Logout)

			// User routes
			users := protected.Group("/users")
			{
				users.GET("/me", userHandler.GetCurrentUser)
				users.PUT("/me", userHandler.UpdateCurrentUser)
				users.GET("", userHandler.ListUsers)
			}

			// Group routes
			groups := protected.Group("/groups")
			{
				groups.GET("", groupHandler.ListGroups)
				groups.POST("", groupHandler.CreateGroup)
				groups.GET("/:id", groupHandler.GetGroup)
				groups.PUT("/:id", groupHandler.UpdateGroup)
				groups.DELETE("/:id", groupHandler.DeleteGroup)
				groups.GET("/:id/members", groupHandler.GetMembers)
				groups.POST("/:id/members", groupHandler.AddMember)
				groups.DELETE("/:id/members/:user_id", groupHandler.RemoveMember)
			}

			// Namespace routes
			namespaces := protected.Group("/namespaces")
			{
				namespaces.GET("", namespaceHandler.ListNamespaces)
				namespaces.POST("", namespaceHandler.CreateNamespace)
				namespaces.GET("/:id", namespaceHandler.GetNamespace)
				namespaces.DELETE("/:id", namespaceHandler.DeleteNamespace)
			}

			// Agent routes
			agents := protected.Group("/agents")
			{
				agents.POST("", agentHandler.RegisterAgent)
				agents.GET("", agentHandler.ListAgents)
				agents.GET("/:id", agentHandler.GetAgent)
				agents.PUT("/:id", agentHandler.UpdateAgent)
			agents.DELETE("/:id", agentHandler.DeleteAgent)
				agents.PUT("/:id/status", agentHandler.UpdateAgentStatus)
				agents.POST("/:id/heartbeat", agentHandler.Heartbeat)
				agents.POST("/:id/offline", agentHandler.Offline)
				agents.POST("/:id/start", agentHandler.StartAgent)
				agents.POST("/:id/stop", agentHandler.StopAgent)
				agents.GET("/:id/logs", agentHandler.GetAgentLogs)
			}

			// Room routes
			rooms := protected.Group("/rooms")
			{
				rooms.GET("", roomHandler.ListRooms)
				rooms.POST("", roomHandler.CreateRoom)
				rooms.GET("/:id", roomHandler.GetRoom)
				rooms.PUT("/:id", roomHandler.UpdateRoom)
				rooms.DELETE("/:id", roomHandler.DeleteRoom)
				rooms.POST("/:id/join", roomHandler.JoinRoom)
				rooms.POST("/:id/leave", roomHandler.LeaveRoom)
			}

			// Message routes
			messages := protected.Group("/messages")
			{
				messages.GET("/room/:roomId", messageHandler.ListMessages)
				messages.GET("/:id", messageHandler.GetMessage)
			}

			// Task routes
			tasks := protected.Group("/tasks")
			{
				tasks.GET("", taskHandler.ListTasks)
				tasks.POST("", taskHandler.CreateTask)
				tasks.GET("/:id", taskHandler.GetTask)
				tasks.PUT("/:id", taskHandler.UpdateTask)
				tasks.DELETE("/:id", taskHandler.DeleteTask)
				tasks.PUT("/:id/status", taskHandler.UpdateTaskStatus)
				tasks.GET("/:id/logs", taskLogHandler.ListTaskLogs)
				tasks.POST("/:id/logs", taskLogHandler.CreateTaskLog)
				tasks.POST("/:id/execute", taskHandler.ExecuteTask)
				tasks.POST("/:id/cancel", taskHandler.CancelTask)
				tasks.GET("/:id/result", taskHandler.GetTaskResult)
			}

			// Stats routes
			stats := protected.Group("/stats")
			{
				stats.GET("/overview", statsHandler.GetStatsOverview)
				stats.GET("/user/:userId", statsHandler.GetUserStats)
				stats.GET("/namespace/:namespaceId", statsHandler.GetNamespaceStats)
				stats.GET("/group/:groupId", statsHandler.GetGroupStats)
				stats.GET("/calendar/:userId", statsHandler.GetCalendarStats)
			}

			// WebSocket endpoints (protected — auth via ?token= query param)
			protected.GET("/ws/task/:taskId", wsHandler.HandleTaskWebSocket)
			protected.GET("/ws/agent/:agentId", wsHandler.HandleAgentWebSocket)
		}
	}

	// Create server
	srv := &http.Server{
		Addr:           fmt.Sprintf(":%d", cfg.Server.Port),
		Handler:        router,
		ReadTimeout:    15 * time.Second,
		WriteTimeout:   15 * time.Second,
		MaxHeaderBytes: 1 << 20,
	}

	// Start WebSocket hub
	go wsHub.Run()

	// Start server in goroutine
	go func() {
		logger.Infof("Server starting on port %d", cfg.Server.Port)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			logger.Fatalf("Failed to start server: %v", err)
		}
	}()

	// Wait for interrupt signal
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit
	logger.Info("Shutting down server...")

	// Graceful shutdown
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	if err := srv.Shutdown(ctx); err != nil {
		logger.Fatalf("Server forced to shutdown: %v", err)
	}

	// Close WebSocket hub
	wsHub.Shutdown()

	logger.Info("Server exited properly")
}
