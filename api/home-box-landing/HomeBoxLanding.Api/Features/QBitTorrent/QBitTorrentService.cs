using HomeBoxLanding.Api.Core.Polling;
using HomeBoxLanding.Api.Features.Links;
using HomeBoxLanding.Api.Features.QBitTorrent.Types;
using HomeBoxLanding.Api.Features.WebSockets.Types;
using Newtonsoft.Json.Linq;

namespace HomeBoxLanding.Api.Features.QBitTorrent;

public class QBitTorrentService : DemandAwarePoller
{
    private readonly LinksService _linksService;

    public QBitTorrentService(LinksService linksService, IPollingDemand? demand = null) : base(demand)
    {
        _linksService = linksService;
    }

    public QBitTorrentStatsResponse GetStats(Guid identifier)
    {
        var stats = new QBitTorrentStatsResponse { Identifier = identifier };
        var link = _linksService.GetAllLinks().Links.FirstOrDefault(x => x.Identifier == identifier);

        if (link?.Host == null || link.Port <= 0)
            return stats;

        var scheme = link.IsSecure ? "https" : "http";
        var baseUrl = $"{scheme}://{link.Host}:{link.Port}";
        var torrents = GetTorrents(baseUrl);

        if (torrents == null)
            return stats;

        stats.TotalTorrents = torrents.Count;
        stats.UploadRate = torrents.Sum(torrent => torrent["upspeed"]?.Value<long>() ?? 0);
        stats.DownloadRate = torrents.Sum(torrent => torrent["dlspeed"]?.Value<long>() ?? 0);
        stats.TotalLeeches = torrents.Sum(torrent => torrent["num_leechs"]?.Value<int>() ?? 0);

        var last30Days = GetLast30DaysTotals(torrents, DateTime.UtcNow);
        stats.DownloadedLast30Days = last30Days.Downloaded;
        stats.UploadedLast30Days = last30Days.Uploaded;

        return stats;
    }

    public static (long Downloaded, long Uploaded) GetLast30DaysTotals(JArray torrents, DateTime now)
    {
        var cutoff = new DateTimeOffset(now.ToUniversalTime()).AddDays(-30).ToUnixTimeSeconds();
        long downloaded = 0;
        long uploaded = 0;

        foreach (var torrent in torrents.OfType<JObject>())
        {
            var addedOn = torrent["added_on"]?.Value<long?>() ?? 0;

            if (addedOn <= 0 || addedOn < cutoff)
                continue;

            downloaded += torrent["downloaded"]?.Value<long>() ?? 0;
            uploaded += torrent["uploaded"]?.Value<long>() ?? 0;
        }

        return (downloaded, uploaded);
    }

    protected override string PollerName => "qBittorrent";

    public static string SnapshotKey(Guid identifier) => $"{WebSocketKey.QBitTorrentStats}:{identifier}";

    public Snapshot<QBitTorrentStatsResponse> GetLatestStats(Guid identifier)
    {
        Demand.RecordRequest();
        return SnapshotStore.Shared.GetOrFetch(SnapshotKey(identifier), () => GetStats(identifier));
    }

    protected override void Poll()
    {
        var qBitTorrentLinks = new LinksService(new LinksRepository())
            .GetAllLinks().Links
            .Where(x => x.Name?.Contains("QBITTORRENT", StringComparison.OrdinalIgnoreCase) == true && x.Identifier.HasValue);

        var stats = qBitTorrentLinks
            .Select(x => GetStats(x.Identifier!.Value))
            .ToList();

        var recordedAt = DateTime.UtcNow;

        foreach (var value in stats.Where(x => x.Identifier.HasValue))
            SnapshotStore.Shared.Set(SnapshotKey(value.Identifier!.Value), value, recordedAt);

        WebSockets.WebSocketManager.Instance().SendToAllClients(WebSocketKey.QBitTorrentStats, new
        {
            Response = new
            {
                Data = new
                {
                    Activities = stats.Select(x => new
                    {
                        Identifier = x.Identifier,
                        TotalTorrents = x.TotalTorrents,
                        UploadRate = x.UploadRate,
                        DownloadRate = x.DownloadRate,
                        TotalLeeches = x.TotalLeeches,
                        DownloadedLast30Days = x.DownloadedLast30Days,
                        UploadedLast30Days = x.UploadedLast30Days
                    }).ToList()
                }
            }
        }, recordedAt);
    }

    private static JArray? GetTorrents(string baseUrl)
    {
        try
        {
            using var httpClient = new HttpClient { Timeout = TimeSpan.FromSeconds(20) };
            using var result = httpClient.GetAsync($"{baseUrl}/api/v2/torrents/info").Result;

            if (!result.IsSuccessStatusCode)
                return null;

            return JArray.Parse(result.Content.ReadAsStringAsync().Result);
        }
        catch (Exception)
        {
            return null;
        }
    }
}
