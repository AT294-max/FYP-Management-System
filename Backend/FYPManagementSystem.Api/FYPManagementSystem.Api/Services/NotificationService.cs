using FYPManagementSystem.Api.Data;
using FYPManagementSystem.Api.Models.Notifications;
using Microsoft.EntityFrameworkCore;

namespace FYPManagementSystem.Api.Services;

public sealed class NotificationService
{
    private readonly ApplicationDbContext _dbContext;

    public NotificationService(ApplicationDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    /// <summary>
    /// Stages notifications in a FIFO queue and persists unique unread notifications
    /// to PostgreSQL so duplicate alerts within a short window are avoided.
    /// </summary>
    public async Task EnqueueUniqueAsync(
        IEnumerable<Guid> recipientUserIds,
        string title,
        string message,
        string type,
        CancellationToken cancellationToken)
    {
        var distinctUsers = recipientUserIds.Distinct().ToArray();
        if (distinctUsers.Length == 0) return;

        var safeTitle = title.Length > 200 ? title[..200] : title;
        var safeMessage = message.Length > 2000 ? message[..2000] : message;
        var safeType = type.Length > 50 ? type[..50] : type;
        var dedupWindowStart = DateTimeOffset.UtcNow.AddMinutes(-5);

        var recentlyNotifiedUsers = await _dbContext.Notifications
            .AsNoTracking()
            .Where(n => distinctUsers.Contains(n.UserId) &&
                        !n.IsRead &&
                        n.Title == safeTitle &&
                        n.Message == safeMessage &&
                        n.CreatedAt >= dedupWindowStart)
            .Select(n => n.UserId)
            .ToListAsync(cancellationToken);

        var recentSet = recentlyNotifiedUsers.ToHashSet();
        var fifoQueue = new Queue<Notification>();
        var now = DateTimeOffset.UtcNow;

        foreach (var userId in distinctUsers)
        {
            if (recentSet.Contains(userId)) continue;
            fifoQueue.Enqueue(new Notification
            {
                Id = Guid.NewGuid(),
                UserId = userId,
                Title = safeTitle,
                Message = safeMessage,
                Type = safeType,
                IsRead = false,
                CreatedAt = now
            });
        }

        while (fifoQueue.Count > 0)
        {
            _dbContext.Notifications.Add(fifoQueue.Dequeue());
        }
    }
}
