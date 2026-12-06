namespace HomeBoxLanding.Api.Features.HealthCheck.Types;

public class LatestHealthChecksResponse
{
    public List<LatestHealthCheck> Results { get; set; } = new();
}

public class LatestHealthCheck
{
    public Guid LinkIdentifier { get; set; }
    public int StatusCode { get; set; }
    public string? StatusDescription { get; set; }
    public long DurationInMilliseconds { get; set; }
    public DateTime RecordedAt { get; set; }
}
