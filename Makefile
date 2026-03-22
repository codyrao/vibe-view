.PHONY: run build run-server run-web run-agent up down clean

BINARY_NAME=vibe-view-server
BUILD_DIR=./server/bin

run: run-server run-web run-agent

run-server:
	@echo "Starting vibe-view-server..."
	@cd server && go run cmd/server/main.go &

run-web:
	@echo "Starting web-client..."
	@cd web-client && npm run dev &

run-agent:
	@echo "Starting agent-link..."
	@docker-compose up -d agent-link-claude

up:
	@docker-compose up -d

down:
	@docker-compose down

build:
	@echo "Building vibe-view-server..."
	@mkdir -p $(BUILD_DIR)
	@cd server && go build -o $(BUILD_DIR)/$(BINARY_NAME) ./cmd/server

clean:
	@echo "Cleaning..."
	@rm -rf $(BUILD_DIR)
	@docker-compose down -v
