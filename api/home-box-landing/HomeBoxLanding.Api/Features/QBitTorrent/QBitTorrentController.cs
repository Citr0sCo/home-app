using HomeBoxLanding.Api.Core.Polling;
using HomeBoxLanding.Api.Features.Links;
using HomeBoxLanding.Api.Features.QBitTorrent.Types;
using HomeBoxLanding.Api.Features.WebSockets.Types;
using Microsoft.AspNetCore.Mvc;

namespace HomeBoxLanding.Api.Features.QBitTorrent;

[ApiController]
[Route("api/[controller]")]
public class QBitTorrentController : ControllerBase
{
    private readonly QBitTorrentService _service;

    public QBitTorrentController()
    {
        _service = new QBitTorrentService(new LinksService(new LinksRepository()));
    }

    [HttpGet("stats")]
    public QBitTorrentStatsResponse GetStats([FromQuery] Guid identifier)
    {
        var snapshot = _service.GetLatestStats(identifier);
        SnapshotHeaders.Apply(Response, WebSocketKey.QBitTorrentStats, snapshot.RecordedAt);
        return snapshot.Value;
    }
}
