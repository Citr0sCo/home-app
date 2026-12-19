namespace HomeBoxLanding.Api.Features.Soulseek.Types;

public class SoulseekStatsResponse
{
    public Guid? Identifier { get; set; }
    public long DownloadedBytes { get; set; }
    public long UploadedBytes { get; set; }
    public double? Ratio { get; set; }
}
