using HomeBoxLanding.Api.Core.Polling;
using HomeBoxLanding.Api.Core.Shell;
using HomeBoxLanding.Api.Core.Types;
using HomeBoxLanding.Api.Features.ContainerUsage;
using HomeBoxLanding.Api.Features.Stats.Types;
using HomeBoxLanding.Api.Features.WebSockets.Types;
using Newtonsoft.Json;
using WebSocketManager = HomeBoxLanding.Api.Features.WebSockets.WebSocketManager;

namespace HomeBoxLanding.Api.Features.Stats;

public class StatsService : DemandAwarePoller
{
    private readonly IStatsServiceCache _cacheService;
    private readonly IShellService _shellService;
    private readonly int _cpuCount;
    private readonly Func<string?> _hostsSetting;

    public StatsService(
        IShellService shellService,
        IStatsServiceCache cacheService,
        int? cpuCount = null,
        IPollingDemand? demand = null,
        Func<string?>? hostsSetting = null) : base(demand)
    {
        _hostsSetting = hostsSetting ?? DockerHosts.ReadSetting;
        _shellService = shellService;
        _cacheService = cacheService;
        _cpuCount = cpuCount ?? Math.Max(Environment.ProcessorCount, 1);
    }

    protected override string PollerName => "Server stats";

    protected override void Poll()
    {
        // Once docker hosts are set up, the proxy on home-app's own host feeds
        // the top bar and the flaky host pipe is not used.
        if (ContainerUsageService.SuppliesServerStats(_hostsSetting()))
            return;

        var stats = GetServerStats(true);
        WebSocketManager.Instance().SendToAllClients(WebSocketKey.ServerStats, stats);
    }

    public StatsResponse GetServerStats(bool forceCheck = false)
    {
        if (_cacheService.GetStats() != null && !forceCheck)
            return _cacheService.GetStats() ?? new StatsResponse();

        if (!forceCheck && ContainerUsageService.SuppliesServerStats(_hostsSetting()))
            return new StatsResponse();

        var response = new StatsResponse();

        var output = string.Empty;

        try
        {
            output = _shellService.RunOnHost("docker stats --no-stream");
        }
        catch (Exception)
        {
            return new StatsResponse
            {
                HasError = true,
                Error = new Error
                {
                    Code = ErrorCode.FailedToGetStats,
                    UserMessage = "Failed to run shell command.",
                    TechnicalMessage = $"Received the following: {output}"
                }
            };
        }

        var lines = output.Split("\n");

        if (lines.Length < 2)
            return new StatsResponse
            {
                HasError = true,
                Error = new Error
                {
                    Code = ErrorCode.FailedToGetStats,
                    UserMessage = "Incorrect number of lines received from shell",
                    TechnicalMessage = $"Received the following: {JsonConvert.SerializeObject(lines)}"
                }
            };

        foreach (var line in lines)
        {
            var stats = line.Split(" ", StringSplitOptions.RemoveEmptyEntries);

            if (stats.Length == 0)
                continue;
            
            if(stats[0] == "CONTAINER")
                continue;
            
            if(stats.Any((x) => x == "Executing command"))
                continue;
            
            var driveInfo = new DriveInfo(AppContext.BaseDirectory);
            double totalDriveSize = driveInfo.TotalSize;
            double usedDriveSize = driveInfo.TotalSize - driveInfo.AvailableFreeSpace;
            
            response.Stats.Add(new StatModel
            {
                Name = stats[1],
                CpuUsage = new Stat
                {
                    Percentage = Math.Clamp(ParseSize(stats[2]) / _cpuCount, 0, 100)
                },
                MemoryUsage = new Stat
                {
                    Total = ParseSize(stats[5]),
                    Used = ParseSize(stats[3]),
                    Percentage = ParseSize(stats[6])
                },
                DiskUsage = new Stat
                {
                    Percentage = Math.Round(usedDriveSize / totalDriveSize, 2) * 100,
                    Total = driveInfo.TotalSize,
                    Used = driveInfo.TotalSize - driveInfo.AvailableFreeSpace
                }
            });
        }
            
        _cacheService.SetStats(response);

        return response;
    }

    private static double ParseSize(string toRemove)
    {
        if (toRemove.Contains("%"))
            return Math.Round(double.Parse(toRemove.Replace("%", "")), 2, MidpointRounding.ToZero);

        if (toRemove.Contains("GiB"))
            return Math.Round(double.Parse(toRemove.Replace("GiB", "")) * 1024 * 1048576d, 2,
                MidpointRounding.ToZero);

        if (toRemove.Contains("MiB"))
            return Math.Round(double.Parse(toRemove.Replace("MiB", "")) * 1048576d, 2, MidpointRounding.ToZero);

        return double.Parse(toRemove);
    }
}