using HomeBoxLanding.Api.Core.Polling;
using HomeBoxLanding.Api.Features.Links;
using HomeBoxLanding.Api.Features.Tautulli.Types;
using HomeBoxLanding.Api.Features.WebSockets.Types;
using Microsoft.AspNetCore.Mvc;

namespace HomeBoxLanding.Api.Features.Tautulli;

[ApiController]
[Route("api/[controller]")]
public class TautulliController : ControllerBase
{
    private readonly TautulliService _service;

    public TautulliController()
    {
        _service = new TautulliService(new LinksService(new LinksRepository()));
    }

    [HttpGet("stats")]
    public TautulliStatsResponse GetStats([FromQuery] Guid identifier)
    {
        var snapshot = _service.GetLatestStats(identifier);
        SnapshotHeaders.Apply(Response, WebSocketKey.TautulliStats, snapshot.RecordedAt);
        return snapshot.Value;
    }
}
