using HomeBoxLanding.Api.Core.Polling;
using HomeBoxLanding.Api.Features.Links;
using HomeBoxLanding.Api.Features.NzbGet.Types;
using HomeBoxLanding.Api.Features.WebSockets.Types;
using Microsoft.AspNetCore.Mvc;

namespace HomeBoxLanding.Api.Features.NzbGet;

[ApiController]
[Route("api/[controller]")]
public class NzbGetController : ControllerBase
{
    private readonly NzbGetService _service;

    public NzbGetController()
    {
        _service = new NzbGetService(new LinksService(new LinksRepository()));
    }

    [HttpGet("stats")]
    public NzbGetStatsResponse GetStats([FromQuery] Guid identifier)
    {
        var snapshot = _service.GetLatestStats(identifier);
        SnapshotHeaders.Apply(Response, WebSocketKey.NzbGetStats, snapshot.RecordedAt);
        return snapshot.Value;
    }
}
