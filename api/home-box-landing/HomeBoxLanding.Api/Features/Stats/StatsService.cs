using HomeBoxLanding.Api.Features.Stats.Types;

namespace HomeBoxLanding.Api.Features.Stats;

public class StatsService
{
    private readonly IStatsServiceCache _cacheService;

    public StatsService(IStatsServiceCache cacheService)
    {
        _cacheService = cacheService;
    }

    public StatsResponse GetServerStats()
    {
        return _cacheService.GetStats() ?? new StatsResponse();
    }
}
