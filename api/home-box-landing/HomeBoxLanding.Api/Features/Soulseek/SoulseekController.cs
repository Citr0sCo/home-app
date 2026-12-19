using HomeBoxLanding.Api.Features.Links;
using HomeBoxLanding.Api.Features.Soulseek.Types;
using Microsoft.AspNetCore.Mvc;

namespace HomeBoxLanding.Api.Features.Soulseek;

[ApiController]
[Route("api/[controller]")]
public class SoulseekController : ControllerBase
{
    private readonly SoulseekService _service;

    public SoulseekController()
    {
        _service = new SoulseekService(new LinksService(new LinksRepository()));
    }

    [HttpGet("stats")]
    public SoulseekStatsResponse GetStats([FromQuery] Guid identifier)
    {
        return _service.GetStats(identifier);
    }
}
