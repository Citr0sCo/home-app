using HomeBoxLanding.Api.Features.HealthCheck.Types;

namespace HomeBoxLanding.Api.Features.HealthCheck;

public static class HealthCheckResults
{
    /// <summary>
    /// Keeps the most recent record for each link. Records that share a
    /// timestamp are tie-broken by identifier so the result is stable.
    /// </summary>
    public static IReadOnlyList<HealthCheckHistoryRecord> LatestPerLink(IEnumerable<HealthCheckHistoryRecord> records)
    {
        return records
            .GroupBy(record => record.LinkIdentifier)
            .Select(group => group
                .OrderByDescending(record => record.RecordedAt)
                .ThenBy(record => record.Identifier)
                .First())
            .ToList();
    }

    public static LatestHealthChecksResponse ToResponse(IEnumerable<HealthCheckHistoryRecord> records)
    {
        return new LatestHealthChecksResponse
        {
            Results = records
                .Select(record => new LatestHealthCheck
                {
                    LinkIdentifier = record.LinkIdentifier,
                    StatusCode = record.StatusCode,
                    StatusDescription = record.StatusDescription,
                    DurationInMilliseconds = record.DurationInMilliseconds,
                    RecordedAt = DateTime.SpecifyKind(record.RecordedAt, DateTimeKind.Utc)
                })
                .OrderBy(result => result.LinkIdentifier)
                .ToList()
        };
    }
}
