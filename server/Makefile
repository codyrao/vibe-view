# Makefile for vibe-view-server

BINARY_NAME=vibe-view-server
BUILD_DIR=./bin
MAIN_DIR=./cmd/server

# Colors
GREEN=\033[0;32m
YELLOW=\033[1;33m
NC=\033[0m # No Color

.PHONY: build run migrate test clean install

# Build the project
build:
	@echo "$(GREEN)Building vibe-view-server...$(NC)"
	@mkdir -p $(BUILD_DIR)
	@cd $(MAIN_DIR) && go build -o ../$(BUILD_DIR)/$(BINARY_NAME) .
	@echo "$(GREEN)Build completed: $(BUILD_DIR)/$(BINARY_NAME)$(NC)"

# Run the server
run:
	@echo "$(GREEN)Starting vibe-view-server...$(NC)"
	@cd $(MAIN_DIR) && go run .

# Run database migrations
migrate:
	@echo "$(YELLOW)Running database migrations...$(NC)"
	@go run -tags migrate ./cmd/server

# Run tests
test:
	@echo "$(GREEN)Running tests...$(NC)"
	@go test -v ./...

# Clean build artifacts
clean:
	@echo "$(GREEN)Cleaning build artifacts...$(NC)"
	@rm -rf $(BUILD_DIR)
	@echo "$(GREEN)Clean completed$(NC)"

# Install dependencies
install:
	@echo "$(GREEN)Installing dependencies...$(NC)"
	@go mod download
	@go mod tidy

# Build for different platforms
build-all:
	@echo "$(GREEN)Building for all platforms...$(NC)"
	@mkdir -p $(BUILD_DIR)
	@GOOS=linux GOARCH=amd64 go build -o $(BUILD_DIR)/$(BINARY_NAME)-linux-amd64 $(MAIN_DIR)
	@GOOS=windows GOARCH=amd64 go build -o $(BUILD_DIR)/$(BINARY_NAME)-windows-amd64.exe $(MAIN_DIR)
	@GOOS=darwin GOARCH=amd64 go build -o $(BUILD_DIR)/$(BINARY_NAME)-darwin-amd64 $(MAIN_DIR)
	@echo "$(GREEN)Multi-platform build completed$(NC)"

# Show help
help:
	@echo "vibe-view-server Makefile"
	@echo ""
	@echo "Available targets:"
	@echo "  build       - Build the project"
	@echo "  run         - Run the server"
	@echo "  migrate     - Run database migrations"
	@echo "  test        - Run tests"
	@echo "  clean       - Clean build artifacts"
	@echo "  install     - Install dependencies"
	@echo "  build-all   - Build for all platforms"
	@echo "  help        - Show this help message"
