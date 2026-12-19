namespace HomeBoxLanding.Api.Features.QBitTorrent.Types;

public class QBitTorrentStatsResponse
{
    public Guid? Identifier { get; set; }
    public int TotalTorrents { get; set; }
    public long UploadRate { get; set; }
    public long DownloadRate { get; set; }
    public int TotalLeeches { get; set; }
    public long DownloadedLast30Days { get; set; }
    public long UploadedLast30Days { get; set; }
}
