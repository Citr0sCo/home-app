using HomeBoxLanding.Api.Features.HealthCheck.Types;
using Microsoft.AspNetCore.Mvc;

namespace HomeBoxLanding.Api.Features.HealthCheck;

[ApiController]
[Route("api/[controller]")]
public class HealthCheckController : ControllerBase
{
    private readonly HealthCheckService _service;

    public HealthCheckController(IHttpClientFactory httpClientFactory)
    {
        _service = new HealthCheckService(httpClientFactory, new HealthCheckHistoryRepository());
    }

    [HttpGet]
    public async Task<HealthCheckResponse> Get(
        [FromQuery] string url,
        [FromQuery] bool isSecure,
        [FromQuery] Guid? linkReference = null)
    {
        return await _service
            .GetHealthCheckAsync(url, isSecure, linkReference, HttpContext.RequestAborted)
            .ConfigureAwait(false);
    }
}