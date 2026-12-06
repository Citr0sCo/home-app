using HomeBoxLanding.Api.Features.Settings;
using HomeBoxLanding.Api.Core.Polling;
using HomeBoxLanding.Api.Features.Links;
using HomeBoxLanding.Api.Features.Plex.Types;
using HomeBoxLanding.Api.Features.WebSockets.Types;
using Newtonsoft.Json;

namespace HomeBoxLanding.Api.Features.Plex;

public class PlexService : DemandAwarePoller
{
    private readonly LinksService _linksService;

    public PlexService(LinksService linksService, IPollingDemand? demand = null) : base(demand)
    {
        _linksService = linksService;
    }

    public PlexActivityResponse GetActivity()
    {
        var link = _linksService.GetAllLinks().Links.FirstOrDefault(x => x.Name.ToUpper().Contains("TAUTULLI"));

        if (link == null)
        {
            return new PlexActivityResponse();
        }

        var httpClient = new HttpClient();
        httpClient.Timeout = TimeSpan.FromSeconds(2);
        var result = httpClient.GetAsync($"http://{link.Host}:{link.Port}/api/v2?apikey={SettingsService.ResolveValue("ASPNETCORE_TAUTULLI_API_KEY")}&cmd=get_activity").Result;
        var response = result.Content.ReadAsStringAsync().Result;

        return JsonConvert.DeserializeObject<PlexActivityResponse>(response) ?? new PlexActivityResponse();
    }

    protected override string PollerName => "Plex";

    public const string SnapshotKey = nameof(WebSocketKey.PlexActivity);

    public Snapshot<PlexActivityResponse> GetLatestActivity()
    {
        Demand.RecordRequest();
        return SnapshotStore.Shared.GetOrFetch(SnapshotKey, GetActivity);
    }

    protected override void Poll()
    {
        var activity = GetActivity();

        var snapshot = SnapshotStore.Shared.Set(SnapshotKey, activity, DateTime.UtcNow);

        WebSockets.WebSocketManager.Instance().SendToAllClients(WebSocketKey.PlexActivity, new
        {
            Response = new
            {
                Data = new
                {
                    Sessions = activity.Response?.Data?.Sessions.ConvertAll(x => new
                    {
                        User = x.User,
                        FullTitle = x.FullTitle,
                        State = x.State,
                        ProgressPercentage = x.ProgressPercentage,
                        ViewOffset = x.ViewOffset,
                        Duration = x.Duration,
                        VideoDecision = x.VideoDecision
                    }).ToList()
                }
            }
        }, snapshot.RecordedAt);
    }
}
