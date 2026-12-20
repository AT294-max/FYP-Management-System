using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FYPManagementSystem.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddExtendedWorkflows : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Category",
                table: "GuidelineDocuments",
                type: "character varying(100)",
                maxLength: 100,
                nullable: false,
                defaultValue: "General");

            migrationBuilder.AddColumn<string>(
                name: "ContentText",
                table: "GuidelineDocuments",
                type: "character varying(50000)",
                maxLength: 50000,
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "EvaluationEndDate",
                table: "AcademicSessions",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "EvaluationStartDate",
                table: "AcademicSessions",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "MaxGroupSize",
                table: "AcademicSessions",
                type: "integer",
                nullable: false,
                defaultValue: 4);

            migrationBuilder.AddColumn<int>(
                name: "MinGroupSize",
                table: "AcademicSessions",
                type: "integer",
                nullable: false,
                defaultValue: 2);

            migrationBuilder.CreateTable(
                name: "DeadlineChangeRequests",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    MilestoneId = table.Column<Guid>(type: "uuid", nullable: false),
                    ProjectId = table.Column<Guid>(type: "uuid", nullable: false),
                    RequestedByAdvisorId = table.Column<Guid>(type: "uuid", nullable: false),
                    CurrentDueDate = table.Column<DateOnly>(type: "date", nullable: false),
                    RequestedDueDate = table.Column<DateOnly>(type: "date", nullable: false),
                    Reason = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: false),
                    Status = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    ReviewedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    ReviewNotes = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: true),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    ReviewedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DeadlineChangeRequests", x => x.Id);
                    table.ForeignKey(
                        name: "FK_DeadlineChangeRequests_Advisors_RequestedByAdvisorId",
                        column: x => x.RequestedByAdvisorId,
                        principalTable: "Advisors",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_DeadlineChangeRequests_Milestones_MilestoneId",
                        column: x => x.MilestoneId,
                        principalTable: "Milestones",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_DeadlineChangeRequests_Projects_ProjectId",
                        column: x => x.ProjectId,
                        principalTable: "Projects",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_DeadlineChangeRequests_Users_ReviewedByUserId",
                        column: x => x.ReviewedByUserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "EvaluationCorrections",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    EvaluationId = table.Column<Guid>(type: "uuid", nullable: false),
                    RequestedByUserId = table.Column<Guid>(type: "uuid", nullable: false),
                    ApprovedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    Reason = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: false),
                    Status = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    OldTotal = table.Column<decimal>(type: "numeric(10,2)", precision: 10, scale: 2, nullable: false),
                    NewTotal = table.Column<decimal>(type: "numeric(10,2)", precision: 10, scale: 2, nullable: false),
                    OldScoresJson = table.Column<string>(type: "text", nullable: false),
                    NewScoresJson = table.Column<string>(type: "text", nullable: false),
                    ReviewNotes = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: true),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    ReviewedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_EvaluationCorrections", x => x.Id);
                    table.ForeignKey(
                        name: "FK_EvaluationCorrections_Evaluations_EvaluationId",
                        column: x => x.EvaluationId,
                        principalTable: "Evaluations",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_EvaluationCorrections_Users_ApprovedByUserId",
                        column: x => x.ApprovedByUserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_EvaluationCorrections_Users_RequestedByUserId",
                        column: x => x.RequestedByUserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "GroupInvitations",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    GroupId = table.Column<Guid>(type: "uuid", nullable: false),
                    InvitedStudentId = table.Column<Guid>(type: "uuid", nullable: false),
                    InvitedByUserId = table.Column<Guid>(type: "uuid", nullable: false),
                    AcademicSessionId = table.Column<Guid>(type: "uuid", nullable: false),
                    Status = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    RespondedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_GroupInvitations", x => x.Id);
                    table.ForeignKey(
                        name: "FK_GroupInvitations_AcademicSessions_AcademicSessionId",
                        column: x => x.AcademicSessionId,
                        principalTable: "AcademicSessions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_GroupInvitations_Students_InvitedStudentId",
                        column: x => x.InvitedStudentId,
                        principalTable: "Students",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_GroupInvitations_Users_InvitedByUserId",
                        column: x => x.InvitedByUserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_GroupInvitations_fyp_groups_GroupId",
                        column: x => x.GroupId,
                        principalTable: "fyp_groups",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.AddCheckConstraint(
                name: "CK_AcademicSessions_GroupSize",
                table: "AcademicSessions",
                sql: "\"MinGroupSize\" >= 1 AND \"MaxGroupSize\" >= \"MinGroupSize\"");

            migrationBuilder.CreateIndex(
                name: "IX_DeadlineChangeRequests_MilestoneId",
                table: "DeadlineChangeRequests",
                column: "MilestoneId");

            migrationBuilder.CreateIndex(
                name: "IX_DeadlineChangeRequests_ProjectId",
                table: "DeadlineChangeRequests",
                column: "ProjectId");

            migrationBuilder.CreateIndex(
                name: "IX_DeadlineChangeRequests_RequestedByAdvisorId",
                table: "DeadlineChangeRequests",
                column: "RequestedByAdvisorId");

            migrationBuilder.CreateIndex(
                name: "IX_DeadlineChangeRequests_ReviewedByUserId",
                table: "DeadlineChangeRequests",
                column: "ReviewedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_DeadlineChangeRequests_Status_CreatedAt",
                table: "DeadlineChangeRequests",
                columns: new[] { "Status", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_EvaluationCorrections_ApprovedByUserId",
                table: "EvaluationCorrections",
                column: "ApprovedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_EvaluationCorrections_EvaluationId_Status",
                table: "EvaluationCorrections",
                columns: new[] { "EvaluationId", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_EvaluationCorrections_RequestedByUserId",
                table: "EvaluationCorrections",
                column: "RequestedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_GroupInvitations_AcademicSessionId",
                table: "GroupInvitations",
                column: "AcademicSessionId");

            migrationBuilder.CreateIndex(
                name: "IX_GroupInvitations_GroupId_InvitedStudentId",
                table: "GroupInvitations",
                columns: new[] { "GroupId", "InvitedStudentId" },
                unique: true,
                filter: "\"Status\" = 'Pending'");

            migrationBuilder.CreateIndex(
                name: "IX_GroupInvitations_InvitedByUserId",
                table: "GroupInvitations",
                column: "InvitedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_GroupInvitations_InvitedStudentId",
                table: "GroupInvitations",
                column: "InvitedStudentId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "DeadlineChangeRequests");

            migrationBuilder.DropTable(
                name: "EvaluationCorrections");

            migrationBuilder.DropTable(
                name: "GroupInvitations");

            migrationBuilder.DropCheckConstraint(
                name: "CK_AcademicSessions_GroupSize",
                table: "AcademicSessions");

            migrationBuilder.DropColumn(
                name: "Category",
                table: "GuidelineDocuments");

            migrationBuilder.DropColumn(
                name: "ContentText",
                table: "GuidelineDocuments");

            migrationBuilder.DropColumn(
                name: "EvaluationEndDate",
                table: "AcademicSessions");

            migrationBuilder.DropColumn(
                name: "EvaluationStartDate",
                table: "AcademicSessions");

            migrationBuilder.DropColumn(
                name: "MaxGroupSize",
                table: "AcademicSessions");

            migrationBuilder.DropColumn(
                name: "MinGroupSize",
                table: "AcademicSessions");
        }
    }
}
