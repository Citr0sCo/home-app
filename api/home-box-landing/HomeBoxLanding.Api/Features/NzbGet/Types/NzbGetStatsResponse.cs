namespace HomeBoxLanding.Api.Features.NzbGet.Types;

public class NzbGetStatsResponse
{
    public Guid? Identifier { get; set; }
    public int ActiveCount { get; set; }
    public int JobsLast30Days { get; set; }
    public long DownloadedLast30Days { get; set; }
}
