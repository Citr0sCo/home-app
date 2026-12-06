using HomeBoxLanding.Api.Features.Settings;
using HomeBoxLanding.Api.Core.Polling;
using HomeBoxLanding.Api.Features.Lidarr.Types;
using HomeBoxLanding.Api.Features.Links;
using HomeBoxLanding.Api.Features.Links.Types;
using HomeBoxLanding.Api.Features.WebSockets.Types;
using Newtonsoft.Json;

namespace HomeBoxLanding.Api.Features.Lidarr;

public class LidarrService : DemandAwarePoller
{
    private readonly LinksService _linksService;

    public LidarrService(LinksService linksService, IPollingDemand? demand = null) : base(demand)
    {
        _linksService = linksService;
    }

    public LidarrActivityResponse GetActivity()
    {
        var link = _linksService.GetAllLinks().Links.FirstOrDefault(x => x.Name.ToUpper().Contains("LIDARR"));

        if (link == null)
        {
            return new LidarrActivityResponse();
        }

        var totalTracks = GetTotalTracks(link);

        var totalQueue = GetTotalQueue(link);

        var health = GetHealth(link);

        if (totalTracks == null)
        {
            return new LidarrActivityResponse();
        }

        return new LidarrActivityResponse
        {
            TotalNumberOfTracks = totalTracks.Sum(x => x.Statistics?.TrackFileCount ?? 0),
            TotalNumberOfQueuedTracks = totalQueue.Total,
            TotalMissingTracks = totalTracks.Sum(x => (x.Statistics?.TrackCount ?? 0) - (x.Statistics?.TrackFileCount ?? 0)),
            Health = health
        };
    }

    private List<LidarrTrack> GetTotalTracks(Link link)
    {
        var httpClient = new HttpClient();
        httpClient.Timeout = TimeSpan.FromSeconds(20);
        var result = httpClient.GetAsync($"{link.Url}api/v1/artist?apiKey={SettingsService.ResolveValue("ASPNETCORE_LIDARR_API_KEY")}").Result;
        var response = result.Content.ReadAsStringAsync().Result;

        List<LidarrTrack>? parsedResponse;

        try
        {
            parsedResponse = JsonConvert.DeserializeObject<List<LidarrTrack>>(response);
        }
        catch (Exception)
        {
            return new List<LidarrTrack>();
        }

        return parsedResponse ?? new List<LidarrTrack>();
    }

    private LidarrQueue GetTotalQueue(Link link)
    {
        var httpClient = new HttpClient();
        httpClient.Timeout = TimeSpan.FromSeconds(20);
        var result = httpClient.GetAsync($"{link.Url}api/v1/queue?apiKey={SettingsService.ResolveValue("ASPNETCORE_LIDARR_API_KEY")}").Result;
        var response = result.Content.ReadAsStringAsync().Result;

        LidarrQueue? parsedResponse;

        try
        {
            parsedResponse = JsonConvert.DeserializeObject<LidarrQueue>(response);
        }
        catch (Exception)
        {
            return new LidarrQueue();
        }

        return parsedResponse ?? new LidarrQueue();
    }

    private List<LidarrHealth> GetHealth(Link link)
    {
        var httpClient = new HttpClient();
        httpClient.Timeout = TimeSpan.FromSeconds(20);
        var result = httpClient.GetAsync($"{link.Url}api/v1/health?apiKey={SettingsService.ResolveValue("ASPNETCORE_LIDARR_API_KEY")}").Result;
        var response = result.Content.ReadAsStringAsync().Result;

        List<LidarrHealth>? parsedResponse;

        try
        {
            parsedResponse = JsonConvert.DeserializeObject<List<LidarrHealth>>(response);
        }
        catch (Exception)
        {
            return new List<LidarrHealth>();
        }

        return parsedResponse ?? new List<LidarrHealth>();
    }

    protected override string PollerName => "Lidarr";

    public const string SnapshotKey = nameof(WebSocketKey.LidarrActivity);

    public Snapshot<LidarrActivityResponse> GetLatestActivity()
    {
        Demand.RecordRequest();
        return SnapshotStore.Shared.GetOrFetch(SnapshotKey, GetActivity);
    }

    protected override void Poll()
    {
        var activity = GetActivity();

        var snapshot = SnapshotStore.Shared.Set(SnapshotKey, activity, DateTime.UtcNow);

        WebSockets.WebSocketManager.Instance().SendToAllClients(WebSocketKey.LidarrActivity, new
        {
            Response = new
            {
                Data = new
                {
                    TotalNumberOfTracks = activity.TotalNumberOfTracks,
                    TotalNumberOfQueuedTracks = activity.TotalNumberOfQueuedTracks,
                    TotalMissingTracks = activity.TotalMissingTracks,
                    Health = activity.Health.ConvertAll(x => new
                    {
                        Source = x.Source,
                        Type = x.Type,
                        Message = x.Message,
                        WikiUrl = x.WikiUrl
                    })
                }
            }
        }, snapshot.RecordedAt);
    }
}
