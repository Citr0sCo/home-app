using HomeBoxLanding.Api.Data;
using HomeBoxLanding.Api.Features.HealthCheck.Types;
using Microsoft.EntityFrameworkCore;

namespace HomeBoxLanding.Api.Features.HealthCheck;

public interface IHealthCheckHistoryRepository
{
    Task SaveAsync(HealthCheckHistoryRecord record, CancellationToken cancellationToken = default);
    Task<HealthCheckHistoryRecord?> GetLatestAsync(Guid linkIdentifier, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<HealthCheckHistoryRecord>> GetLatestForAllAsync(CancellationToken cancellationToken = default);
    Task<int> DeleteOlderThanAsync(DateTime cutoff, CancellationToken cancellationToken = default);
}

public class HealthCheckHistoryRepository : IHealthCheckHistoryRepository
{
    public async Task SaveAsync(HealthCheckHistoryRecord record, CancellationToken cancellationToken = default)
    {
        await using var context = new DatabaseContext();
        context.HealthCheckHistory.Add(record);
        await context.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
    }

    public async Task<HealthCheckHistoryRecord?> GetLatestAsync(
        Guid linkIdentifier,
        CancellationToken cancellationToken = default)
    {
        await using var context = new DatabaseContext();
        return await context.HealthCheckHistory
            .AsNoTracking()
            .Where(record => record.LinkIdentifier == linkIdentifier)
            .OrderByDescending(record => record.RecordedAt)
            .FirstOrDefaultAsync(cancellationToken)
            .ConfigureAwait(false);
    }

    public async Task<IReadOnlyList<HealthCheckHistoryRecord>> GetLatestForAllAsync(
        CancellationToken cancellationToken = default)
    {
        await using var context = new DatabaseContext();

        var latestPerLink = context.HealthCheckHistory
            .GroupBy(record => record.LinkIdentifier)
            .Select(group => new
            {
                LinkIdentifier = group.Key,
                RecordedAt = group.Max(record => record.RecordedAt)
            });

        var records = await context.HealthCheckHistory
            .AsNoTracking()
            .Join(
                latestPerLink,
                record => new { record.LinkIdentifier, record.RecordedAt },
                latest => new { latest.LinkIdentifier, latest.RecordedAt },
                (record, _) => record)
            .ToListAsync(cancellationToken)
            .ConfigureAwait(false);

        return HealthCheckResults.LatestPerLink(records);
    }

    public async Task<int> DeleteOlderThanAsync(
        DateTime cutoff,
        CancellationToken cancellationToken = default)
    {
        await using var context = new DatabaseContext();
        return await context.HealthCheckHistory
            .Where(record => record.RecordedAt < cutoff)
            .ExecuteDeleteAsync(cancellationToken)
            .ConfigureAwait(false);
    }
}
