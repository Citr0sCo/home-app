using HomeBoxLanding.Api.Core.Polling;
using HomeBoxLanding.Api.Features.Links;
using HomeBoxLanding.Api.Features.Plex.Types;
using HomeBoxLanding.Api.Features.WebSockets.Types;
using Microsoft.AspNetCore.Mvc;

namespace HomeBoxLanding.Api.Features.Plex;

[ApiController]
[Route("api/[controller]")]
public class PlexController : ControllerBase
{
    private readonly PlexService _service;

    public PlexController()
    {
        _service = new PlexService(new LinksService(new LinksRepository()));
    }

    [HttpGet("activity")]
    public PlexActivityResponse GetActivity()
    {
        var snapshot = _service.GetLatestActivity();
        SnapshotHeaders.Apply(Response, WebSocketKey.PlexActivity, snapshot.RecordedAt);
        return snapshot.Value;
    }
}