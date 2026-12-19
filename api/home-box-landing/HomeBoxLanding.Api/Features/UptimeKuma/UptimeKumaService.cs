using HomeBoxLanding.Api.Features.Settings;
using System.Net.Http.Headers;
using System.Text;
using Fennel.CSharp;
using HomeBoxLanding.Api.Core.Polling;
using HomeBoxLanding.Api.Features.Links;
using HomeBoxLanding.Api.Features.UptimeKuma.Types;
using HomeBoxLanding.Api.Features.WebSockets.Types;
using Newtonsoft.Json;

namespace HomeBoxLanding.Api.Features.UptimeKuma;

public class UptimeKumaService : DemandAwarePoller
{
    private readonly LinksService _linksService;

    public UptimeKumaService(LinksService linksService, IPollingDemand? demand = null) : base(demand)
    {
        _linksService = linksService;
    }

    public async Task<UptimeKumaActivityResponse> GetActivity(Guid identifier)
    {
        var link = _linksService.GetAllLinks().Links.FirstOrDefault(x => x.Identifier == identifier);

        if (link == null)
            return new UptimeKumaActivityResponse();

        var baseUrl = $"http://{link.Host}:{link.Port}";
        var apiKey = SettingsService.ResolveValue("ASPNETCORE_UPTIME_KUMA_API_KEY");
        var credentials = Convert.ToBase64String(Encoding.UTF8.GetBytes($":{apiKey}"));

        var httpClient = new HttpClient();
        httpClient.Timeout = TimeSpan.FromSeconds(20);
        httpClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Basic", credentials);
        var result = await httpClient.GetAsync($"{baseUrl}/metrics").ConfigureAwait(false);
        var response = await result.Content.ReadAsStringAsync().ConfigureAwait(false);

        var parsedResponse = new UptimeKumaActivityResponse();

        try
        {
            var lines = Prometheus.ParseText(response);

            foreach (var line in lines)
            {
                if (line.IsMetric)
                {
                    var metric = (Metric)line;

                    if(metric.MetricName != "monitor_status")
                        continue;

                    parsedResponse.Metrics.Add(new UptimeKumaMetric
                    {
                        Name = metric.Labels["monitor_name"],
                        IsUp = metric.MetricValue == 1,
                        IsPending = metric.MetricValue == 2
                    });
                }
            }
        }
        catch (Exception)
        {
            return new UptimeKumaActivityResponse();
        }

        parsedResponse.Metrics = parsedResponse.Metrics.OrderBy(x => x.Name).ToList();
        return parsedResponse;
    }

    private void DeleteSession(string baseUrl, string? sessionId)
    {
        if (sessionId == null)
            return;

        var httpClient = new HttpClient();
        httpClient.Timeout = TimeSpan.FromSeconds(20);
        httpClient.DefaultRequestHeaders.Add("sid", sessionId);
        var result = httpClient.DeleteAsync($"{baseUrl}/api/auth").Result;
        var response = result.Content.ReadAsStringAsync().Result;

        UptimeKumaActivityResponse? parsedResponse;

        try
        {
            parsedResponse = JsonConvert.DeserializeObject<UptimeKumaActivityResponse>(response);
        }
        catch (Exception)
        {
            return;
        }
    }

    protected override string PollerName => "Uptime Kuma";

    public static string SnapshotKey(Guid identifier) => $"{WebSocketKey.UptimeKumaActivity}:{identifier}";

    public Snapshot<UptimeKumaActivityResponse> GetLatestActivity(Guid identifier)
    {
        Demand.RecordRequest();
        return SnapshotStore.Shared.GetOrFetch(
            SnapshotKey(identifier),
            () => GetActivity(identifier).GetAwaiter().GetResult());
    }

    protected override void Poll()
    {
        var linkService = new LinksService(new LinksRepository());
        var uptimeKumaLinks = linkService.GetAllLinks().Links.Where(x => x.Name.ToUpper().Contains("UPTIME KUMA"));

        var activities = new Dictionary<Guid, UptimeKumaActivityResponse>();

        foreach (var link in uptimeKumaLinks)
        {
            activities.Add(link.Identifier!.Value, GetActivity(link.Identifier!.Value).GetAwaiter().GetResult());
        }

        var recordedAt = DateTime.UtcNow;

        foreach (var (identifier, value) in activities)
            SnapshotStore.Shared.Set(SnapshotKey(identifier), value, recordedAt);

        WebSockets.WebSocketManager.Instance().SendToAllClients(WebSocketKey.UptimeKumaActivity, new
        {
            Response = new
            {
                Data = new
                {
                    Activities = activities.Select(x => new
                    {
                        Metrics = x.Value.Metrics.Select(y => new
                        {
                            Name = y.Name,
                            IsUp = y.IsUp,
                            IsPending = y.IsPending
                        }).ToList()
                    }).ToList()
                }
            }
        }, recordedAt);
    }
}
