using HomeBoxLanding.Api.Core.Polling;
using HomeBoxLanding.Api.Features.Links;
using HomeBoxLanding.Api.Features.UptimeKuma.Types;
using HomeBoxLanding.Api.Features.WebSockets.Types;
using Microsoft.AspNetCore.Mvc;

namespace HomeBoxLanding.Api.Features.UptimeKuma;

[ApiController]
[Route("api/[controller]")]
public class UptimeKumaController : ControllerBase
{
    private readonly UptimeKumaService _service;

    public UptimeKumaController()
    {
        _service = new UptimeKumaService(new LinksService(new LinksRepository()));
    }

    [HttpGet("activity")]
    public UptimeKumaActivityResponse GetActivity([FromQuery] Guid identifier)
    {
        var snapshot = _service.GetLatestActivity(identifier);
        SnapshotHeaders.Apply(Response, WebSocketKey.UptimeKumaActivity, snapshot.RecordedAt);
        return snapshot.Value;
    }
}