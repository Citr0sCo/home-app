using HomeBoxLanding.Api.Features.HealthCheck.Types;
using Microsoft.AspNetCore.Mvc;

namespace HomeBoxLanding.Api.Features.HealthCheck;

[ApiController]
[Route("api/[controller]")]
public class HealthCheckController : ControllerBase
{
    private readonly HealthCheckService _service;

    private readonly IHealthCheckHistoryRepository _historyRepository;

    public HealthCheckController(IHttpClientFactory httpClientFactory)
    {
        _historyRepository = new HealthCheckHistoryRepository();
        _service = new HealthCheckService(httpClientFactory, _historyRepository);
    }

    /// <summary>
    /// The latest recorded result for every link in one response, so the page
    /// does not need a request per link. Never runs a live check.
    /// </summary>
    [HttpGet("latest")]
    public async Task<LatestHealthChecksResponse> GetLatest()
    {
        var records = await _historyRepository
            .GetLatestForAllAsync(HttpContext.RequestAborted)
            .ConfigureAwait(false);

        return HealthCheckResults.ToResponse(records);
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