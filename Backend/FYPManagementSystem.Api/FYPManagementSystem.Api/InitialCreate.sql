CREATE TABLE IF NOT EXISTS "__EFMigrationsHistory" (
    "MigrationId" character varying(150) NOT NULL,
    "ProductVersion" character varying(32) NOT NULL,
    CONSTRAINT "PK___EFMigrationsHistory" PRIMARY KEY ("MigrationId")
);

START TRANSACTION;
CREATE TABLE "AcademicSessions" (
    "Id" uuid NOT NULL,
    "Name" character varying(100) NOT NULL,
    "StartDate" date NOT NULL,
    "EndDate" date NOT NULL,
    "Status" character varying(20) NOT NULL,
    "CreatedAt" timestamp with time zone NOT NULL,
    CONSTRAINT "PK_AcademicSessions" PRIMARY KEY ("Id"),
    CONSTRAINT "CK_AcademicSessions_ValidDates" CHECK ("EndDate" >= "StartDate")
);

CREATE TABLE "Users" (
    "Id" uuid NOT NULL,
    "FullName" character varying(150) NOT NULL,
    "Email" character varying(255) NOT NULL,
    "Role" character varying(20) NOT NULL,
    "IsActive" boolean NOT NULL,
    "CreatedAt" timestamp with time zone NOT NULL,
    "UpdatedAt" timestamp with time zone,
    CONSTRAINT "PK_Users" PRIMARY KEY ("Id")
);

ALTER TABLE public."Users" ADD CONSTRAINT "FK_Users_auth_users_Id" FOREIGN KEY ("Id") REFERENCES auth.users (id) ON DELETE RESTRICT;

CREATE TABLE "RubricCriteria" (
    "Id" uuid NOT NULL,
    "Name" character varying(150) NOT NULL,
    "Description" character varying(1000),
    "MaximumMarks" numeric(10,2) NOT NULL,
    "Weight" numeric(10,2) NOT NULL,
    "AcademicSessionId" uuid,
    "IsActive" boolean NOT NULL,
    CONSTRAINT "PK_RubricCriteria" PRIMARY KEY ("Id"),
    CONSTRAINT "CK_RubricCriteria_MaximumMarks" CHECK ("MaximumMarks" > 0),
    CONSTRAINT "CK_RubricCriteria_Weight" CHECK ("Weight" >= 0),
    CONSTRAINT "FK_RubricCriteria_AcademicSessions_AcademicSessionId" FOREIGN KEY ("AcademicSessionId") REFERENCES "AcademicSessions" ("Id") ON DELETE RESTRICT
);

CREATE TABLE "Advisors" (
    "Id" uuid NOT NULL,
    "UserId" uuid NOT NULL,
    "Department" character varying(150) NOT NULL,
    "Designation" character varying(100) NOT NULL,
    CONSTRAINT "PK_Advisors" PRIMARY KEY ("Id"),
    CONSTRAINT "FK_Advisors_Users_UserId" FOREIGN KEY ("UserId") REFERENCES "Users" ("Id") ON DELETE RESTRICT
);

CREATE TABLE "AuditLogs" (
    "Id" uuid NOT NULL,
    "ActorUserId" uuid,
    "Action" character varying(100) NOT NULL,
    "EntityType" character varying(100) NOT NULL,
    "EntityId" uuid,
    "Details" text,
    "CreatedAt" timestamp with time zone NOT NULL,
    CONSTRAINT "PK_AuditLogs" PRIMARY KEY ("Id"),
    CONSTRAINT "FK_AuditLogs_Users_ActorUserId" FOREIGN KEY ("ActorUserId") REFERENCES "Users" ("Id") ON DELETE RESTRICT
);

CREATE TABLE fyp_groups (
    "Id" uuid NOT NULL,
    "AcademicSessionId" uuid NOT NULL,
    "FormationMethod" character varying(50) NOT NULL,
    "Status" character varying(30) NOT NULL,
    "CreatedByUserId" uuid NOT NULL,
    "CreatedAt" timestamp with time zone NOT NULL,
    "ApprovedAt" timestamp with time zone,
    "ApprovedByUserId" uuid,
    CONSTRAINT "PK_fyp_groups" PRIMARY KEY ("Id"),
    CONSTRAINT "AK_fyp_groups_Id_AcademicSessionId" UNIQUE ("Id", "AcademicSessionId"),
    CONSTRAINT "FK_fyp_groups_AcademicSessions_AcademicSessionId" FOREIGN KEY ("AcademicSessionId") REFERENCES "AcademicSessions" ("Id") ON DELETE RESTRICT,
    CONSTRAINT "FK_fyp_groups_Users_ApprovedByUserId" FOREIGN KEY ("ApprovedByUserId") REFERENCES "Users" ("Id") ON DELETE RESTRICT,
    CONSTRAINT "FK_fyp_groups_Users_CreatedByUserId" FOREIGN KEY ("CreatedByUserId") REFERENCES "Users" ("Id") ON DELETE RESTRICT
);

CREATE TABLE "GuidelineDocuments" (
    "Id" uuid NOT NULL,
    "Title" character varying(200) NOT NULL,
    "StorageKey" character varying(500) NOT NULL,
    "Version" integer NOT NULL,
    "UploadedByUserId" uuid NOT NULL,
    "IsActive" boolean NOT NULL,
    "UploadedAt" timestamp with time zone NOT NULL,
    CONSTRAINT "PK_GuidelineDocuments" PRIMARY KEY ("Id"),
    CONSTRAINT "FK_GuidelineDocuments_Users_UploadedByUserId" FOREIGN KEY ("UploadedByUserId") REFERENCES "Users" ("Id") ON DELETE RESTRICT
);

CREATE TABLE "Notifications" (
    "Id" uuid NOT NULL,
    "UserId" uuid NOT NULL,
    "Title" character varying(200) NOT NULL,
    "Message" character varying(2000) NOT NULL,
    "Type" character varying(50) NOT NULL,
    "IsRead" boolean NOT NULL,
    "CreatedAt" timestamp with time zone NOT NULL,
    "ReadAt" timestamp with time zone,
    CONSTRAINT "PK_Notifications" PRIMARY KEY ("Id"),
    CONSTRAINT "FK_Notifications_Users_UserId" FOREIGN KEY ("UserId") REFERENCES "Users" ("Id") ON DELETE RESTRICT
);

CREATE TABLE "Students" (
    "Id" uuid NOT NULL,
    "UserId" uuid NOT NULL,
    "RegistrationNumber" character varying(50) NOT NULL,
    "Department" character varying(150) NOT NULL,
    CONSTRAINT "PK_Students" PRIMARY KEY ("Id"),
    CONSTRAINT "FK_Students_Users_UserId" FOREIGN KEY ("UserId") REFERENCES "Users" ("Id") ON DELETE RESTRICT
);

CREATE TABLE "AdvisorAssignments" (
    "Id" uuid NOT NULL,
    "GroupId" uuid NOT NULL,
    "AdvisorId" uuid NOT NULL,
    "AssignedByUserId" uuid NOT NULL,
    "AssignedAt" timestamp with time zone NOT NULL,
    "EndedAt" timestamp with time zone,
    CONSTRAINT "PK_AdvisorAssignments" PRIMARY KEY ("Id"),
    CONSTRAINT "FK_AdvisorAssignments_Advisors_AdvisorId" FOREIGN KEY ("AdvisorId") REFERENCES "Advisors" ("Id") ON DELETE RESTRICT,
    CONSTRAINT "FK_AdvisorAssignments_Users_AssignedByUserId" FOREIGN KEY ("AssignedByUserId") REFERENCES "Users" ("Id") ON DELETE RESTRICT,
    CONSTRAINT "FK_AdvisorAssignments_fyp_groups_GroupId" FOREIGN KEY ("GroupId") REFERENCES fyp_groups ("Id") ON DELETE RESTRICT
);

CREATE TABLE "Projects" (
    "Id" uuid NOT NULL,
    "GroupId" uuid NOT NULL,
    "Title" character varying(200) NOT NULL,
    "Description" character varying(2000),
    "Objectives" character varying(2000),
    "Methodology" character varying(2000),
    "Status" character varying(30) NOT NULL,
    "CreatedAt" timestamp with time zone NOT NULL,
    "UpdatedAt" timestamp with time zone,
    CONSTRAINT "PK_Projects" PRIMARY KEY ("Id"),
    CONSTRAINT "FK_Projects_fyp_groups_GroupId" FOREIGN KEY ("GroupId") REFERENCES fyp_groups ("Id") ON DELETE RESTRICT
);

CREATE TABLE "GroupMembers" (
    "Id" uuid NOT NULL,
    "GroupId" uuid NOT NULL,
    "StudentId" uuid NOT NULL,
    "AcademicSessionId" uuid NOT NULL,
    "Status" character varying(20) NOT NULL,
    "JoinedAt" timestamp with time zone NOT NULL,
    "RemovedAt" timestamp with time zone,
    CONSTRAINT "PK_GroupMembers" PRIMARY KEY ("Id"),
    CONSTRAINT "FK_GroupMembers_AcademicSessions_AcademicSessionId" FOREIGN KEY ("AcademicSessionId") REFERENCES "AcademicSessions" ("Id") ON DELETE RESTRICT,
    CONSTRAINT "FK_GroupMembers_Students_StudentId" FOREIGN KEY ("StudentId") REFERENCES "Students" ("Id") ON DELETE RESTRICT,
    CONSTRAINT "FK_GroupMembers_fyp_groups_GroupId_AcademicSessionId" FOREIGN KEY ("GroupId", "AcademicSessionId") REFERENCES fyp_groups ("Id", "AcademicSessionId") ON DELETE RESTRICT
);

CREATE TABLE "Milestones" (
    "Id" uuid NOT NULL,
    "ProjectId" uuid NOT NULL,
    "Title" character varying(150) NOT NULL,
    "Description" character varying(1000),
    "DueDate" date NOT NULL,
    "Status" character varying(30) NOT NULL,
    "CompletedAt" timestamp with time zone,
    CONSTRAINT "PK_Milestones" PRIMARY KEY ("Id"),
    CONSTRAINT "FK_Milestones_Projects_ProjectId" FOREIGN KEY ("ProjectId") REFERENCES "Projects" ("Id") ON DELETE RESTRICT
);

CREATE TABLE "Submissions" (
    "Id" uuid NOT NULL,
    "ProjectId" uuid NOT NULL,
    "MilestoneId" uuid,
    "SubmittedByUserId" uuid NOT NULL,
    "Type" character varying(50) NOT NULL,
    "Version" integer NOT NULL,
    "StorageKey" character varying(500) NOT NULL,
    "FileName" character varying(100),
    "ContentType" character varying(100),
    "FileSizeBytes" bigint,
    "Status" character varying(30) NOT NULL,
    "SubmittedAt" timestamp with time zone NOT NULL,
    CONSTRAINT "PK_Submissions" PRIMARY KEY ("Id"),
    CONSTRAINT "FK_Submissions_Milestones_MilestoneId" FOREIGN KEY ("MilestoneId") REFERENCES "Milestones" ("Id") ON DELETE RESTRICT,
    CONSTRAINT "FK_Submissions_Projects_ProjectId" FOREIGN KEY ("ProjectId") REFERENCES "Projects" ("Id") ON DELETE RESTRICT,
    CONSTRAINT "FK_Submissions_Users_SubmittedByUserId" FOREIGN KEY ("SubmittedByUserId") REFERENCES "Users" ("Id") ON DELETE RESTRICT
);

CREATE TABLE "Evaluations" (
    "Id" uuid NOT NULL,
    "ProjectId" uuid NOT NULL,
    "SubmissionId" uuid NOT NULL,
    "AdvisorId" uuid NOT NULL,
    "Status" character varying(30) NOT NULL,
    "Feedback" character varying(3000),
    "SubmittedAt" timestamp with time zone,
    "PublishedAt" timestamp with time zone,
    CONSTRAINT "PK_Evaluations" PRIMARY KEY ("Id"),
    CONSTRAINT "FK_Evaluations_Advisors_AdvisorId" FOREIGN KEY ("AdvisorId") REFERENCES "Advisors" ("Id") ON DELETE RESTRICT,
    CONSTRAINT "FK_Evaluations_Projects_ProjectId" FOREIGN KEY ("ProjectId") REFERENCES "Projects" ("Id") ON DELETE RESTRICT,
    CONSTRAINT "FK_Evaluations_Submissions_SubmissionId" FOREIGN KEY ("SubmissionId") REFERENCES "Submissions" ("Id") ON DELETE RESTRICT
);

CREATE TABLE "Reviews" (
    "Id" uuid NOT NULL,
    "SubmissionId" uuid NOT NULL,
    "AdvisorId" uuid NOT NULL,
    "Decision" character varying(30) NOT NULL,
    "Comments" character varying(3000),
    "ReviewedAt" timestamp with time zone NOT NULL,
    CONSTRAINT "PK_Reviews" PRIMARY KEY ("Id"),
    CONSTRAINT "FK_Reviews_Advisors_AdvisorId" FOREIGN KEY ("AdvisorId") REFERENCES "Advisors" ("Id") ON DELETE RESTRICT,
    CONSTRAINT "FK_Reviews_Submissions_SubmissionId" FOREIGN KEY ("SubmissionId") REFERENCES "Submissions" ("Id") ON DELETE RESTRICT
);

CREATE TABLE "EvaluationScores" (
    "Id" uuid NOT NULL,
    "EvaluationId" uuid NOT NULL,
    "RubricCriterionId" uuid NOT NULL,
    "AwardedMarks" numeric(10,2) NOT NULL,
    "Comments" character varying(1000),
    CONSTRAINT "PK_EvaluationScores" PRIMARY KEY ("Id"),
    CONSTRAINT "CK_EvaluationScores_AwardedMarks" CHECK ("AwardedMarks" >= 0),
    CONSTRAINT "FK_EvaluationScores_Evaluations_EvaluationId" FOREIGN KEY ("EvaluationId") REFERENCES "Evaluations" ("Id") ON DELETE RESTRICT,
    CONSTRAINT "FK_EvaluationScores_RubricCriteria_RubricCriterionId" FOREIGN KEY ("RubricCriterionId") REFERENCES "RubricCriteria" ("Id") ON DELETE RESTRICT
);

CREATE UNIQUE INDEX "IX_AcademicSessions_Name" ON "AcademicSessions" ("Name");

CREATE INDEX "IX_AdvisorAssignments_AdvisorId" ON "AdvisorAssignments" ("AdvisorId");

CREATE INDEX "IX_AdvisorAssignments_AssignedByUserId" ON "AdvisorAssignments" ("AssignedByUserId");

CREATE UNIQUE INDEX "IX_AdvisorAssignments_GroupId" ON "AdvisorAssignments" ("GroupId") WHERE "EndedAt" IS NULL;

CREATE UNIQUE INDEX "IX_Advisors_UserId" ON "Advisors" ("UserId");

CREATE INDEX "IX_AuditLogs_ActorUserId" ON "AuditLogs" ("ActorUserId");

CREATE INDEX "IX_AuditLogs_CreatedAt" ON "AuditLogs" ("CreatedAt");

CREATE INDEX "IX_Evaluations_AdvisorId" ON "Evaluations" ("AdvisorId");

CREATE INDEX "IX_Evaluations_ProjectId" ON "Evaluations" ("ProjectId");

CREATE INDEX "IX_Evaluations_SubmissionId" ON "Evaluations" ("SubmissionId");

CREATE UNIQUE INDEX "IX_EvaluationScores_EvaluationId_RubricCriterionId" ON "EvaluationScores" ("EvaluationId", "RubricCriterionId");

CREATE INDEX "IX_EvaluationScores_RubricCriterionId" ON "EvaluationScores" ("RubricCriterionId");

CREATE INDEX "IX_fyp_groups_AcademicSessionId" ON fyp_groups ("AcademicSessionId");

CREATE INDEX "IX_fyp_groups_ApprovedByUserId" ON fyp_groups ("ApprovedByUserId");

CREATE INDEX "IX_fyp_groups_CreatedByUserId" ON fyp_groups ("CreatedByUserId");

CREATE INDEX "IX_GroupMembers_AcademicSessionId" ON "GroupMembers" ("AcademicSessionId");

CREATE INDEX "IX_GroupMembers_GroupId_AcademicSessionId" ON "GroupMembers" ("GroupId", "AcademicSessionId");

CREATE UNIQUE INDEX "IX_GroupMembers_StudentId_AcademicSessionId" ON "GroupMembers" ("StudentId", "AcademicSessionId") WHERE "Status" = 'Active';

CREATE INDEX "IX_GuidelineDocuments_UploadedByUserId" ON "GuidelineDocuments" ("UploadedByUserId");

CREATE INDEX "IX_Milestones_ProjectId" ON "Milestones" ("ProjectId");

CREATE INDEX "IX_Notifications_UserId_IsRead" ON "Notifications" ("UserId", "IsRead");

CREATE UNIQUE INDEX "IX_Projects_GroupId" ON "Projects" ("GroupId");

CREATE INDEX "IX_Reviews_AdvisorId" ON "Reviews" ("AdvisorId");

CREATE INDEX "IX_Reviews_SubmissionId" ON "Reviews" ("SubmissionId");

CREATE INDEX "IX_RubricCriteria_AcademicSessionId" ON "RubricCriteria" ("AcademicSessionId");

CREATE UNIQUE INDEX "IX_Students_RegistrationNumber" ON "Students" ("RegistrationNumber");

CREATE UNIQUE INDEX "IX_Students_UserId" ON "Students" ("UserId");

CREATE INDEX "IX_Submissions_MilestoneId" ON "Submissions" ("MilestoneId");

CREATE UNIQUE INDEX "IX_Submissions_ProjectId_Type_Version" ON "Submissions" ("ProjectId", "Type", "Version");

CREATE INDEX "IX_Submissions_SubmittedByUserId" ON "Submissions" ("SubmittedByUserId");

CREATE UNIQUE INDEX "IX_Users_Email" ON "Users" ("Email");

INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
VALUES ('20261101043423_InitialCreate', '10.0.4');

COMMIT;

