using HomeBoxLanding.Api.Core.Polling;
using HomeBoxLanding.Api.Features.Links;
using HomeBoxLanding.Api.Features.Readarr.Types;
using HomeBoxLanding.Api.Features.WebSockets.Types;
using Microsoft.AspNetCore.Mvc;

namespace HomeBoxLanding.Api.Features.Readarr;

[ApiController]
[Route("api/[controller]")]
public class ReadarrController : ControllerBase
{
    private readonly ReadarrService _service;

    public ReadarrController()
    {
        _service = new ReadarrService(new LinksService(new LinksRepository()));
    }

    [HttpGet("activity")]
    public ReadarrActivityResponse GetActivity()
    {
        var snapshot = _service.GetLatestActivity();
        SnapshotHeaders.Apply(Response, WebSocketKey.ReadarrActivity, snapshot.RecordedAt);
        return snapshot.Value;
    }
}