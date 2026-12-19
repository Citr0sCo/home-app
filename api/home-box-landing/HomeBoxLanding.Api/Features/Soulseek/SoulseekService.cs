using HomeBoxLanding.Api.Core.Events.Types;
using HomeBoxLanding.Api.Features.Links;
using HomeBoxLanding.Api.Features.Settings;
using HomeBoxLanding.Api.Features.Soulseek.Types;
using HomeBoxLanding.Api.Features.WebSockets.Types;
using Newtonsoft.Json.Linq;

namespace HomeBoxLanding.Api.Features.Soulseek;

public class SoulseekService : ISubscriber
{
    private readonly LinksService _linksService;
    private bool _isStarted;

    public SoulseekService(LinksService linksService)
    {
        _linksService = linksService;
    }

    public SoulseekStatsResponse GetStats(Guid identifier)
    {
        var stats = new SoulseekStatsResponse { Identifier = identifier };
        var link = _linksService.GetAllLinks().Links.FirstOrDefault(x => x.Identifier == identifier);

        if (link?.Host == null || link.Port <= 0)
            return stats;

        var scheme = link.IsSecure ? "https" : "http";
        var baseUrl = $"{scheme}://{link.Host}:{link.Port}";
        var summary = GetTransferSummary(baseUrl);

        if (summary == null)
            return stats;

        stats.DownloadedBytes = SumBytes(summary["Download"] as JObject);
        stats.UploadedBytes = SumBytes(summary["Upload"] as JObject);
        stats.Ratio = stats.DownloadedBytes > 0
            ? (double)stats.UploadedBytes / stats.DownloadedBytes
            : null;

        return stats;
    }

    public void OnStarted()
    {
        _isStarted = true;

        Task.Run(() =>
        {
            while (_isStarted)
            {
                var soulseekLinks = new LinksService(new LinksRepository())
                    .GetAllLinks().Links
                    .Where(x => (x.Name?.Contains("SOULSEEK", StringComparison.OrdinalIgnoreCase) == true ||
                        x.Name?.Contains("SLSKD", StringComparison.OrdinalIgnoreCase) == true) &&
                        x.Identifier.HasValue);

                var stats = soulseekLinks
                    .Select(x => GetStats(x.Identifier!.Value))
                    .ToList();

                WebSockets.WebSocketManager.Instance().SendToAllClients(WebSocketKey.SoulseekStats, new
                {
                    Response = new
                    {
                        Data = new
                        {
                            Activities = stats.Select(x => new
                            {
                                Identifier = x.Identifier,
                                DownloadedBytes = x.DownloadedBytes,
                                UploadedBytes = x.UploadedBytes,
                                Ratio = x.Ratio
                            }).ToList()
                        }
                    }
                });

                Thread.Sleep(TimeSpan.FromSeconds(60));
            }
        }, CancellationToken.None);
    }

    public void OnStopping()
    {
        _isStarted = false;
    }

    public void OnStopped()
    {
        // Do nothing
    }

    private static JObject? GetTransferSummary(string baseUrl)
    {
        try
        {
            var apiKey = SettingsService.ResolveValue("ASPNETCORE_SOULSEEK_API_KEY");

            if (string.IsNullOrWhiteSpace(apiKey))
                return null;

            var end = DateTime.UtcNow;
            var start = end.AddDays(-30);
            var url = $"{baseUrl}/api/v0/telemetry/reports/transfers/summary" +
                $"?start={Uri.EscapeDataString(start.ToString("yyyy-MM-ddTHH:mm:ssZ"))}" +
                $"&end={Uri.EscapeDataString(end.ToString("yyyy-MM-ddTHH:mm:ssZ"))}";

            using var httpClient = new HttpClient { Timeout = TimeSpan.FromSeconds(20) };
            using var request = new HttpRequestMessage(HttpMethod.Get, url);
            request.Headers.Add("X-API-Key", apiKey);
            using var result = httpClient.SendAsync(request).Result;

            if (!result.IsSuccessStatusCode)
                return null;

            return JObject.Parse(result.Content.ReadAsStringAsync().Result);
        }
        catch (Exception)
        {
            return null;
        }
    }

    private static long SumBytes(JObject? direction)
    {
        if (direction == null)
            return 0;

        long total = 0;

        foreach (var state in direction.Properties())
        {
            if (state.Value is not JObject summary)
                continue;

            var totalBytes = summary.Properties()
                .FirstOrDefault(property => string.Equals(property.Name, "totalBytes", StringComparison.OrdinalIgnoreCase));

            total += totalBytes?.Value.Value<long?>() ?? 0;
        }

        return total;
    }
}
