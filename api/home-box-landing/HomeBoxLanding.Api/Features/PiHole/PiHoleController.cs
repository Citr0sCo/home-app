using HomeBoxLanding.Api.Core.Polling;
using HomeBoxLanding.Api.Features.Links;
using HomeBoxLanding.Api.Features.PiHole.Types;
using HomeBoxLanding.Api.Features.WebSockets.Types;
using Microsoft.AspNetCore.Mvc;

namespace HomeBoxLanding.Api.Features.PiHole;

[ApiController]
[Route("api/[controller]")]
public class PiHoleController : ControllerBase
{
    private readonly PiHoleService _service;

    public PiHoleController()
    {
        _service = new PiHoleService(new LinksService(new LinksRepository()));
    }

    [HttpGet("activity")]
    public PiHoleActivityResponse GetActivity([FromQuery] Guid identifier)
    {
        var snapshot = _service.GetLatestActivity(identifier);
        SnapshotHeaders.Apply(Response, WebSocketKey.PiHoleActivity, snapshot.RecordedAt);
        return snapshot.Value;
    }
}