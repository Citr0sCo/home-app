using System.Net.Http.Headers;
using System.Text;
using HomeBoxLanding.Api.Core.Polling;
using HomeBoxLanding.Api.Features.Links;
using HomeBoxLanding.Api.Features.NzbGet.Types;
using HomeBoxLanding.Api.Features.Settings;
using HomeBoxLanding.Api.Features.WebSockets.Types;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace HomeBoxLanding.Api.Features.NzbGet;

public class NzbGetService : DemandAwarePoller
{
    private readonly LinksService _linksService;

    public NzbGetService(LinksService linksService, IPollingDemand? demand = null) : base(demand)
    {
        _linksService = linksService;
    }

    public NzbGetStatsResponse GetStats(Guid identifier)
    {
        var stats = new NzbGetStatsResponse { Identifier = identifier };
        var link = _linksService.GetAllLinks().Links.FirstOrDefault(x => x.Identifier == identifier);

        if (link?.Host == null || link.Port <= 0)
            return stats;

        var scheme = link.IsSecure ? "https" : "http";
        var baseUrl = $"{scheme}://{link.Host}:{link.Port}";
        var username = SettingsService.ResolveValue("ASPNETCORE_NZBGET_USERNAME");
        var password = SettingsService.ResolveValue("ASPNETCORE_NZBGET_PASSWORD");

        using var httpClient = new HttpClient { Timeout = TimeSpan.FromSeconds(20) };

        if (CallRpc(httpClient, baseUrl, "status", Array.Empty<object>(), username, password) == null)
            return stats;

        var groups = CallRpc(httpClient, baseUrl, "listgroups", new object[] { 0 }, username, password) as JArray;
        var volumes = CallRpc(httpClient, baseUrl, "servervolumes", Array.Empty<object>(), username, password) as JArray;
        var history = CallRpc(httpClient, baseUrl, "history", new object[] { false }, username, password) as JArray;

        stats.ActiveCount = CountActiveGroups(groups);
        stats.JobsLast30Days = CountJobsLast30Days(history, DateTime.UtcNow);
        stats.DownloadedLast30Days = GetDownloadedLast30Days(volumes);

        return stats;
    }

    public static int CountActiveGroups(JArray? groups)
    {
        if (groups == null)
            return 0;

        return groups.OfType<JObject>().Count(group =>
            (group["ActiveDownloads"]?.Value<int>() ?? 0) > 0 ||
            string.Equals(group["Status"]?.Value<string>(), "DOWNLOADING", StringComparison.OrdinalIgnoreCase));
    }

    public static int CountJobsLast30Days(JArray? history, DateTime now)
    {
        if (history == null)
            return 0;

        var cutoff = new DateTimeOffset(now.ToUniversalTime()).AddDays(-30).ToUnixTimeSeconds();

        return history.OfType<JObject>().Count(item =>
            string.Equals(item["Kind"]?.Value<string>(), "NZB", StringComparison.OrdinalIgnoreCase) &&
            (item["HistoryTime"]?.Value<long>() ?? 0) >= cutoff);
    }

    public static long GetDownloadedLast30Days(JArray? volumes)
    {
        if (volumes == null)
            return 0;

        var total = volumes.OfType<JObject>().FirstOrDefault(volume => volume["ServerID"]?.Value<int>() == 0)
            ?? volumes.OfType<JObject>().FirstOrDefault();

        if (total?["BytesPerDays"] is not JArray days || days.Count == 0)
            return 0;

        var daySlot = total["DaySlot"]?.Value<int>() ?? days.Count - 1;
        var end = Math.Min(daySlot, days.Count - 1);
        var start = Math.Max(0, end - 29);

        long downloaded = 0;

        for (var i = start; i <= end; i++)
        {
            if (days[i] is JObject day)
                downloaded += Read64Bit(day, "SizeLo", "SizeHi");
        }

        return downloaded;
    }

    protected override string PollerName => "NZBGet";

    public static string SnapshotKey(Guid identifier) => $"{WebSocketKey.NzbGetStats}:{identifier}";

    public Snapshot<NzbGetStatsResponse> GetLatestStats(Guid identifier)
    {
        Demand.RecordRequest();
        return SnapshotStore.Shared.GetOrFetch(SnapshotKey(identifier), () => GetStats(identifier));
    }

    protected override void Poll()
    {
        var nzbGetLinks = new LinksService(new LinksRepository())
            .GetAllLinks().Links
            .Where(x => x.Name?.Contains("NZBGET", StringComparison.OrdinalIgnoreCase) == true && x.Identifier.HasValue);

        var stats = nzbGetLinks
            .Select(x => GetStats(x.Identifier!.Value))
            .ToList();

        var recordedAt = DateTime.UtcNow;

        foreach (var value in stats.Where(x => x.Identifier.HasValue))
            SnapshotStore.Shared.Set(SnapshotKey(value.Identifier!.Value), value, recordedAt);

        WebSockets.WebSocketManager.Instance().SendToAllClients(WebSocketKey.NzbGetStats, new
        {
            Response = new
            {
                Data = new
                {
                    Activities = stats.Select(x => new
                    {
                        Identifier = x.Identifier,
                        ActiveCount = x.ActiveCount,
                        JobsLast30Days = x.JobsLast30Days,
                        DownloadedLast30Days = x.DownloadedLast30Days
                    }).ToList()
                }
            }
        }, recordedAt);
    }

    private static JToken? CallRpc(HttpClient httpClient, string baseUrl, string method, object[] parameters, string? username, string? password)
    {
        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, $"{baseUrl}/jsonrpc");

            if (!string.IsNullOrWhiteSpace(username) || !string.IsNullOrWhiteSpace(password))
            {
                var credentials = Convert.ToBase64String(Encoding.UTF8.GetBytes($"{username ?? string.Empty}:{password ?? string.Empty}"));
                request.Headers.Authorization = new AuthenticationHeaderValue("Basic", credentials);
            }

            var payload = JsonConvert.SerializeObject(new { method, @params = parameters });
            request.Content = new StringContent(payload, Encoding.UTF8, "application/json");

            using var result = httpClient.SendAsync(request).Result;

            if (!result.IsSuccessStatusCode)
                return null;

            var body = result.Content.ReadAsStringAsync().Result;
            return JObject.Parse(body)["result"];
        }
        catch (Exception)
        {
            return null;
        }
    }

    private static long Read64Bit(JObject item, string lowKey, string highKey)
    {
        var low = (ulong)(item[lowKey]?.Value<long>() ?? 0);
        var high = (ulong)(item[highKey]?.Value<long>() ?? 0);
        return (long)((high << 32) | low);
    }
}
