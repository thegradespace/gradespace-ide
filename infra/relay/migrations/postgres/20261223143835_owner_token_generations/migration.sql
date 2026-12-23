CREATE TABLE "relay_owner_token_generations" (
	"user_id" varchar(191) PRIMARY KEY,
	"generation" varchar(32) NOT NULL,
	"updated_at" varchar(64) NOT NULL
);
