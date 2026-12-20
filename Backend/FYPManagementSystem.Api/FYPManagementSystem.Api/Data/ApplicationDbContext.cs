using Microsoft.EntityFrameworkCore;

using FYPManagementSystem.Api.Models.Identity;
using FYPManagementSystem.Api.Models.Academic;
using FYPManagementSystem.Api.Models.Groups;
using FYPManagementSystem.Api.Models.Projects;
using FYPManagementSystem.Api.Models.Submissions;
using FYPManagementSystem.Api.Models.Evaluations;
using FYPManagementSystem.Api.Models.Notifications;
using FYPManagementSystem.Api.Models.Guidelines;
using FYPManagementSystem.Api.Models.Audit;

namespace FYPManagementSystem.Api.Data;

public class ApplicationDbContext : DbContext
{
    public ApplicationDbContext(DbContextOptions<ApplicationDbContext> options)
        : base(options)
    {
    }

    // Identity
    public DbSet<User> Users => Set<User>();
    public DbSet<Student> Students => Set<Student>();
    public DbSet<Advisor> Advisors => Set<Advisor>();

    // Academic
    public DbSet<AcademicSession> AcademicSessions => Set<AcademicSession>();

    // Groups
    public DbSet<FypGroup> FypGroups => Set<FypGroup>();
    public DbSet<GroupMember> GroupMembers => Set<GroupMember>();
    public DbSet<AdvisorAssignment> AdvisorAssignments => Set<AdvisorAssignment>();
    public DbSet<GroupInvitation> GroupInvitations => Set<GroupInvitation>();

    // Projects
    public DbSet<Project> Projects => Set<Project>();
    public DbSet<Milestone> Milestones => Set<Milestone>();
    public DbSet<DeadlineChangeRequest> DeadlineChangeRequests => Set<DeadlineChangeRequest>();

    // Submissions
    public DbSet<Submission> Submissions => Set<Submission>();
    public DbSet<Review> Reviews => Set<Review>();

    // Evaluations
    public DbSet<RubricCriterion> RubricCriteria => Set<RubricCriterion>();
    public DbSet<Evaluation> Evaluations => Set<Evaluation>();
    public DbSet<EvaluationScore> EvaluationScores => Set<EvaluationScore>();
    public DbSet<EvaluationCorrection> EvaluationCorrections => Set<EvaluationCorrection>();

    // Notifications
    public DbSet<Notification> Notifications => Set<Notification>();

    // Guidelines
    public DbSet<GuidelineDocument> GuidelineDocuments => Set<GuidelineDocument>();

    // Audit
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // =====================================
        // 1. USER
        // =====================================
        modelBuilder.Entity<User>(entity =>
        {
            // The ID comes from Supabase Auth.
            entity.Property(u => u.Id)
                .ValueGeneratedNever();

            entity.HasIndex(u => u.Email)
                .IsUnique();
        });

        // =====================================
        // 2. STUDENT
        // =====================================

        modelBuilder.Entity<Student>(entity =>
        {
            entity.HasIndex(s => s.UserId).IsUnique();
            entity.HasIndex(s => s.RegistrationNumber).IsUnique();

            entity.HasOne(s => s.User)
                .WithOne()
                .HasForeignKey<Student>(s => s.UserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // =====================================
        // 3. ADVISOR
        // =====================================

        modelBuilder.Entity<Advisor>(entity =>
        {
            entity.HasIndex(a => a.UserId).IsUnique();

            entity.HasOne(a => a.User)
                .WithOne()
                .HasForeignKey<Advisor>(a => a.UserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // =====================================
        // 4. ACADEMIC SESSION
        // =====================================

        modelBuilder.Entity<AcademicSession>(entity =>
        {
            // Academic session names must be unique.
            entity.HasIndex(a => a.Name).IsUnique();

            // End date cannot be earlier than start date.
            entity.ToTable(table =>
            {
                table.HasCheckConstraint(
                    "CK_AcademicSessions_ValidDates",
                    "\"EndDate\" >= \"StartDate\""
                );
                table.HasCheckConstraint(
                    "CK_AcademicSessions_GroupSize",
                    "\"MinGroupSize\" >= 1 AND \"MaxGroupSize\" >= \"MinGroupSize\""
                );
            });
        });

        // =====================================
        // 5. FYP GROUP
        // =====================================

        modelBuilder.Entity<FypGroup>(entity =>
        {
            entity.ToTable("fyp_groups");
            entity.HasAlternateKey(g => new
            {
                g.Id,
                g.AcademicSessionId
            });

            entity.HasOne(g => g.AcademicSession)
                .WithMany()
                .HasForeignKey(g => g.AcademicSessionId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(g => g.CreatedBy)
                .WithMany()
                .HasForeignKey(g => g.CreatedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(g => g.ApprovedBy)
                .WithMany()
                .HasForeignKey(g => g.ApprovedByUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // =====================================
        // 6. GROUP MEMBER
        // =====================================

        modelBuilder.Entity<GroupMember>(entity =>
        {
            // Ensure the group and academic session match.
            entity.HasOne(gm => gm.Group)
                .WithMany()
                .HasForeignKey(gm => new
                {
                    gm.GroupId,
                    gm.AcademicSessionId
                })
                .HasPrincipalKey(g => new
                {
                    g.Id,
                    g.AcademicSessionId
                })
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(gm => gm.Student)
                .WithMany()
                .HasForeignKey(gm => gm.StudentId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(gm => gm.AcademicSession)
                .WithMany()
                .HasForeignKey(gm => gm.AcademicSessionId)
                .OnDelete(DeleteBehavior.Restrict);

            // One active group per student per academic session.
            entity.HasIndex(gm => new
            {
                gm.StudentId,
                gm.AcademicSessionId
            })
            .IsUnique()
            .HasFilter("\"Status\" = 'Active'");
        });


        // =====================================
        // 7. ADVISOR ASSIGNMENT
        // =====================================

        modelBuilder.Entity<AdvisorAssignment>(entity =>
        {
            entity.HasOne(aa => aa.Group)
                .WithMany()
                .HasForeignKey(aa => aa.GroupId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(aa => aa.Advisor)
                .WithMany()
                .HasForeignKey(aa => aa.AdvisorId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(aa => aa.AssignedBy)
                .WithMany()
                .HasForeignKey(aa => aa.AssignedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(aa => aa.GroupId)
                .IsUnique()
                .HasFilter("\"EndedAt\" IS NULL");
        });

        // =====================================
        // 8. PROJECT
        // =====================================

        modelBuilder.Entity<Project>(entity =>
        {
            entity.HasIndex(p => p.GroupId).IsUnique();

            entity.HasOne(p => p.Group)
                .WithMany()
                .HasForeignKey(p => p.GroupId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // =====================================
        // 9. MILESTONE
        // =====================================

        modelBuilder.Entity<Milestone>(entity =>
        {
            entity.HasOne(m => m.Project)
                .WithMany()
                .HasForeignKey(m => m.ProjectId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // =====================================
        // 10. SUBMISSION
        // =====================================

        modelBuilder.Entity<Submission>(entity =>
        {
            entity.HasOne(s => s.Project)
                .WithMany()
                .HasForeignKey(s => s.ProjectId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(s => s.Milestone)
                .WithMany()
                .HasForeignKey(s => s.MilestoneId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(s => s.SubmittedBy)
                .WithMany()
                .HasForeignKey(s => s.SubmittedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(s => new
            {
                s.ProjectId,
                s.Type,
                s.Version
            }).IsUnique();
        });

        // =====================================
        // 11. REVIEW
        // =====================================

        modelBuilder.Entity<Review>(entity =>
        {
            entity.HasOne(r => r.Submission)
                .WithMany()
                .HasForeignKey(r => r.SubmissionId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(r => r.Advisor)
                .WithMany()
                .HasForeignKey(r => r.AdvisorId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // =====================================
        // 12. RUBRIC CRITERION
        // =====================================

        modelBuilder.Entity<RubricCriterion>(entity =>
        {
            entity.Property(r => r.MaximumMarks)
                .HasPrecision(10, 2);

            entity.Property(r => r.Weight)
                .HasPrecision(10, 2);

            entity.ToTable(table =>
            {
                table.HasCheckConstraint(
                    "CK_RubricCriteria_MaximumMarks",
                    "\"MaximumMarks\" > 0"
                );

                table.HasCheckConstraint(
                    "CK_RubricCriteria_Weight",
                    "\"Weight\" >= 0"
                );
            });

            entity.HasOne<AcademicSession>()
                .WithMany()
                .HasForeignKey(r => r.AcademicSessionId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // =====================================
        // 13. EVALUATION
        // =====================================

        modelBuilder.Entity<Evaluation>(entity =>
        {
            entity.HasOne(e => e.Project)
                .WithMany()
                .HasForeignKey(e => e.ProjectId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(e => e.Submission)
                .WithMany()
                .HasForeignKey(e => e.SubmissionId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(e => e.Advisor)
                .WithMany()
                .HasForeignKey(e => e.AdvisorId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // =====================================
        // 14. EVALUATION SCORE
        // =====================================

        modelBuilder.Entity<EvaluationScore>(entity =>
        {
            entity.Property(es => es.AwardedMarks)
                .HasPrecision(10, 2);

            // Awarded marks cannot be negative.
            entity.ToTable(table =>
                table.HasCheckConstraint(
                    "CK_EvaluationScores_AwardedMarks",
                    "\"AwardedMarks\" >= 0"
                ));

            entity.HasIndex(es => new
            {
                es.EvaluationId,
                es.RubricCriterionId
            }).IsUnique();

            entity.HasOne(es => es.Evaluation)
                .WithMany()
                .HasForeignKey(es => es.EvaluationId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(es => es.RubricCriterion)
                .WithMany()
                .HasForeignKey(es => es.RubricCriterionId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // =====================================
        // 15. NOTIFICATION
        // =====================================

        modelBuilder.Entity<Notification>(entity =>
        {
            entity.HasOne(n => n.User)
                .WithMany()
                .HasForeignKey(n => n.UserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(n => new { n.UserId, n.IsRead });
        });

        // =====================================
        // 16. GUIDELINE DOCUMENT
        // =====================================

        modelBuilder.Entity<GuidelineDocument>(entity =>
        {
            entity.HasOne(gd => gd.UploadedBy)
                .WithMany()
                .HasForeignKey(gd => gd.UploadedByUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // =====================================
        // 17. AUDIT LOG
        // =====================================

        modelBuilder.Entity<AuditLog>(entity =>
        {
            entity.HasOne(al => al.Actor)
                .WithMany()
                .HasForeignKey(al => al.ActorUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(al => al.CreatedAt);
        });

        // =====================================
        // 18. GROUP INVITATION
        // =====================================

        modelBuilder.Entity<GroupInvitation>(entity =>
        {
            entity.HasOne(gi => gi.Group)
                .WithMany()
                .HasForeignKey(gi => gi.GroupId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(gi => gi.InvitedStudent)
                .WithMany()
                .HasForeignKey(gi => gi.InvitedStudentId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(gi => gi.InvitedBy)
                .WithMany()
                .HasForeignKey(gi => gi.InvitedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(gi => gi.AcademicSession)
                .WithMany()
                .HasForeignKey(gi => gi.AcademicSessionId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(gi => new { gi.GroupId, gi.InvitedStudentId })
                .IsUnique()
                .HasFilter("\"Status\" = 'Pending'");
        });

        // =====================================
        // 19. DEADLINE CHANGE REQUEST
        // =====================================

        modelBuilder.Entity<DeadlineChangeRequest>(entity =>
        {
            entity.HasOne(d => d.Milestone)
                .WithMany()
                .HasForeignKey(d => d.MilestoneId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(d => d.Project)
                .WithMany()
                .HasForeignKey(d => d.ProjectId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(d => d.RequestedByAdvisor)
                .WithMany()
                .HasForeignKey(d => d.RequestedByAdvisorId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(d => d.ReviewedBy)
                .WithMany()
                .HasForeignKey(d => d.ReviewedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(d => new { d.Status, d.CreatedAt });
        });

        // =====================================
        // 20. EVALUATION CORRECTION
        // =====================================

        modelBuilder.Entity<EvaluationCorrection>(entity =>
        {
            entity.Property(ec => ec.OldTotal).HasPrecision(10, 2);
            entity.Property(ec => ec.NewTotal).HasPrecision(10, 2);

            entity.HasOne(ec => ec.Evaluation)
                .WithMany()
                .HasForeignKey(ec => ec.EvaluationId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(ec => ec.RequestedBy)
                .WithMany()
                .HasForeignKey(ec => ec.RequestedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(ec => ec.ApprovedBy)
                .WithMany()
                .HasForeignKey(ec => ec.ApprovedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(ec => new { ec.EvaluationId, ec.Status });
        });
    }
}
