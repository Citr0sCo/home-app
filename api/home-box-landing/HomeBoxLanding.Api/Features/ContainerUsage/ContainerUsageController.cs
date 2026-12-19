using HomeBoxLanding.Api.Core.Polling;
using HomeBoxLanding.Api.Features.ContainerUsage.Types;
using HomeBoxLanding.Api.Features.WebSockets.Types;
using Microsoft.AspNetCore.Mvc;

namespace HomeBoxLanding.Api.Features.ContainerUsage;

[ApiController]
[Route("api/container-usage")]
public class ContainerUsageController : ControllerBase
{
    private readonly ContainerUsageService _service = new();

    [HttpGet]
    public ContainerUsageResponse Get()
    {
        var snapshot = _service.GetLatest();
        SnapshotHeaders.Apply(Response, WebSocketKey.ContainerUsage, snapshot.RecordedAt);
        return snapshot.Value;
    }
}
