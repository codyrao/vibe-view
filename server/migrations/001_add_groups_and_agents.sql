-- +migrate Up
-- Create groups table
CREATE TABLE IF NOT EXISTS `groups` (
    `id` bigint unsigned NOT NULL AUTO_INCREMENT,
    `created_at` datetime(3) DEFAULT NULL,
    `updated_at` datetime(3) DEFAULT NULL,
    `deleted_at` datetime(3) DEFAULT NULL,
    `name` varchar(100) NOT NULL,
    `description` varchar(500) DEFAULT NULL,
    `owner_id` bigint unsigned NOT NULL,
    PRIMARY KEY (`id`),
    KEY `idx_groups_owner_id` (`owner_id`),
    KEY `idx_groups_deleted_at` (`deleted_at`),
    CONSTRAINT `fk_groups_owner` FOREIGN KEY (`owner_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Create group_members table
CREATE TABLE IF NOT EXISTS `group_members` (
    `id` bigint unsigned NOT NULL AUTO_INCREMENT,
    `created_at` datetime(3) DEFAULT NULL,
    `updated_at` datetime(3) DEFAULT NULL,
    `deleted_at` datetime(3) DEFAULT NULL,
    `group_id` bigint unsigned NOT NULL,
    `user_id` bigint unsigned NOT NULL,
    `role` varchar(20) DEFAULT 'member',
    PRIMARY KEY (`id`),
    KEY `idx_group_members_group_id` (`group_id`),
    KEY `idx_group_members_user_id` (`user_id`),
    KEY `idx_group_members_deleted_at` (`deleted_at`),
    UNIQUE KEY `uq_group_members_group_user` (`group_id`, `user_id`),
    CONSTRAINT `fk_group_members_group` FOREIGN KEY (`group_id`) REFERENCES `groups` (`id`) ON DELETE CASCADE,
    CONSTRAINT `fk_group_members_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Create namespaces table
CREATE TABLE IF NOT EXISTS `namespaces` (
    `id` bigint unsigned NOT NULL AUTO_INCREMENT,
    `created_at` datetime(3) DEFAULT NULL,
    `updated_at` datetime(3) DEFAULT NULL,
    `deleted_at` datetime(3) DEFAULT NULL,
    `name` varchar(100) NOT NULL,
    `description` varchar(500) DEFAULT NULL,
    `group_id` bigint unsigned NOT NULL,
    PRIMARY KEY (`id`),
    KEY `idx_namespaces_group_id` (`group_id`),
    KEY `idx_namespaces_deleted_at` (`deleted_at`),
    CONSTRAINT `fk_namespaces_group` FOREIGN KEY (`group_id`) REFERENCES `groups` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Create agents table
CREATE TABLE IF NOT EXISTS `agents` (
    `id` bigint unsigned NOT NULL AUTO_INCREMENT,
    `created_at` datetime(3) DEFAULT NULL,
    `updated_at` datetime(3) DEFAULT NULL,
    `deleted_at` datetime(3) DEFAULT NULL,
    `name` varchar(100) NOT NULL,
    `type` varchar(20) NOT NULL,
    `config` json DEFAULT NULL,
    `namespace_id` bigint unsigned DEFAULT NULL,
    `group_id` bigint unsigned NOT NULL,
    `status` varchar(20) DEFAULT 'inactive',
    `workspace` varchar(500) DEFAULT NULL,
    `last_heartbeat` datetime(3) DEFAULT NULL,
    PRIMARY KEY (`id`),
    KEY `idx_agents_namespace_id` (`namespace_id`),
    KEY `idx_agents_group_id` (`group_id`),
    KEY `idx_agents_status` (`status`),
    KEY `idx_agents_deleted_at` (`deleted_at`),
    CONSTRAINT `fk_agents_namespace` FOREIGN KEY (`namespace_id`) REFERENCES `namespaces` (`id`) ON DELETE SET NULL,
    CONSTRAINT `fk_agents_group` FOREIGN KEY (`group_id`) REFERENCES `groups` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Create tasks table
CREATE TABLE IF NOT EXISTS `tasks` (
    `id` bigint unsigned NOT NULL AUTO_INCREMENT,
    `created_at` datetime(3) DEFAULT NULL,
    `updated_at` datetime(3) DEFAULT NULL,
    `deleted_at` datetime(3) DEFAULT NULL,
    `title` varchar(200) NOT NULL,
    `description` text DEFAULT NULL,
    `agent_id` bigint unsigned DEFAULT NULL,
    `creator_id` bigint unsigned NOT NULL,
    `assignee_id` bigint unsigned DEFAULT NULL,
    `status` varchar(20) DEFAULT 'todo',
    `priority` varchar(20) DEFAULT 'medium',
    `input` text DEFAULT NULL,
    `output` text DEFAULT NULL,
    `started_at` datetime(3) DEFAULT NULL,
    `completed_at` datetime(3) DEFAULT NULL,
    PRIMARY KEY (`id`),
    KEY `idx_tasks_agent_id` (`agent_id`),
    KEY `idx_tasks_creator_id` (`creator_id`),
    KEY `idx_tasks_assignee_id` (`assignee_id`),
    KEY `idx_tasks_status` (`status`),
    KEY `idx_tasks_deleted_at` (`deleted_at`),
    CONSTRAINT `fk_tasks_agent` FOREIGN KEY (`agent_id`) REFERENCES `agents` (`id`) ON DELETE SET NULL,
    CONSTRAINT `fk_tasks_creator` FOREIGN KEY (`creator_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
    CONSTRAINT `fk_tasks_assignee` FOREIGN KEY (`assignee_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Create task_logs table
CREATE TABLE IF NOT EXISTS `task_logs` (
    `id` bigint unsigned NOT NULL AUTO_INCREMENT,
    `created_at` datetime(3) DEFAULT NULL,
    `updated_at` datetime(3) DEFAULT NULL,
    `deleted_at` datetime(3) DEFAULT NULL,
    `task_id` bigint unsigned NOT NULL,
    `type` varchar(20) NOT NULL,
    `content` text DEFAULT NULL,
    `timestamp` datetime(3) NOT NULL,
    PRIMARY KEY (`id`),
    KEY `idx_task_logs_task_id` (`task_id`),
    KEY `idx_task_logs_deleted_at` (`deleted_at`),
    CONSTRAINT `fk_task_logs_task` FOREIGN KEY (`task_id`) REFERENCES `tasks` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Create agent_sessions table
CREATE TABLE IF NOT EXISTS `agent_sessions` (
    `id` bigint unsigned NOT NULL AUTO_INCREMENT,
    `created_at` datetime(3) DEFAULT NULL,
    `updated_at` datetime(3) DEFAULT NULL,
    `deleted_at` datetime(3) DEFAULT NULL,
    `agent_id` bigint unsigned NOT NULL,
    `task_id` bigint unsigned DEFAULT NULL,
    `user_id` bigint unsigned NOT NULL,
    `status` varchar(20) DEFAULT 'active',
    `started_at` datetime(3) NOT NULL,
    `ended_at` datetime(3) DEFAULT NULL,
    PRIMARY KEY (`id`),
    KEY `idx_agent_sessions_agent_id` (`agent_id`),
    KEY `idx_agent_sessions_task_id` (`task_id`),
    KEY `idx_agent_sessions_user_id` (`user_id`),
    KEY `idx_agent_sessions_status` (`status`),
    KEY `idx_agent_sessions_deleted_at` (`deleted_at`),
    CONSTRAINT `fk_agent_sessions_agent` FOREIGN KEY (`agent_id`) REFERENCES `agents` (`id`) ON DELETE CASCADE,
    CONSTRAINT `fk_agent_sessions_task` FOREIGN KEY (`task_id`) REFERENCES `tasks` (`id`) ON DELETE SET NULL,
    CONSTRAINT `fk_agent_sessions_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Create daily_stats table
CREATE TABLE IF NOT EXISTS `daily_stats` (
    `id` bigint unsigned NOT NULL AUTO_INCREMENT,
    `created_at` datetime(3) DEFAULT NULL,
    `updated_at` datetime(3) DEFAULT NULL,
    `deleted_at` datetime(3) DEFAULT NULL,
    `user_id` bigint unsigned NOT NULL,
    `date` date NOT NULL,
    `completed_count` int DEFAULT '0',
    PRIMARY KEY (`id`),
    UNIQUE KEY `idx_user_date` (`user_id`, `date`),
    KEY `idx_daily_stats_deleted_at` (`deleted_at`),
    CONSTRAINT `fk_daily_stats_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Add new columns to users table
ALTER TABLE `users`
    ADD COLUMN `role` varchar(20) DEFAULT 'member' AFTER `avatar`,
    ADD COLUMN `dingtalk_id` varchar(100) DEFAULT NULL AFTER `role`,
    ADD COLUMN `dingtalk_nickname` varchar(100) DEFAULT NULL AFTER `dingtalk_id`,
    ADD COLUMN `language` varchar(10) DEFAULT 'zh-CN' AFTER `dingtalk_nickname`,
    ADD COLUMN `theme` varchar(10) DEFAULT 'system' AFTER `language`,
    ADD COLUMN `last_login_at` datetime(3) DEFAULT NULL AFTER `theme`;

-- +migrate Down
DROP TABLE IF EXISTS `daily_stats`;
DROP TABLE IF EXISTS `agent_sessions`;
DROP TABLE IF EXISTS `task_logs`;
DROP TABLE IF EXISTS `tasks`;
DROP TABLE IF EXISTS `agents`;
DROP TABLE IF EXISTS `namespaces`;
DROP TABLE IF EXISTS `group_members`;
DROP TABLE IF EXISTS `groups`;

ALTER TABLE `users`
    DROP COLUMN IF EXISTS `role`,
    DROP COLUMN IF EXISTS `dingtalk_id`,
    DROP COLUMN IF EXISTS `dingtalk_nickname`,
    DROP COLUMN IF EXISTS `language`,
    DROP COLUMN IF EXISTS `theme`,
    DROP COLUMN IF EXISTS `last_login_at`;
