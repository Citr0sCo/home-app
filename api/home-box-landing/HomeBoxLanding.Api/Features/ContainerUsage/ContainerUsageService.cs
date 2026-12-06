using System.Collections.Concurrent;
using HomeBoxLanding.Api.Core.Polling;
using HomeBoxLanding.Api.Features.ContainerUsage.Types;
using HomeBoxLanding.Api.Features.Stats;
using HomeBoxLanding.Api.Features.Stats.Types;
using HomeBoxLanding.Api.Features.WebSockets.Types;

namespace HomeBoxLanding.Api.Features.ContainerUsage;

/// <summary>
/// Reads CPU and memory for every container on every docker host entered on
/// the settings page, through their docker socket proxies. Swarm replicas are
/// combined into one entry per service. The host home-app runs on also feeds
/// the top bar, in place of running `docker stats` through the host pipe.
/// </summary>
public class ContainerUsageService : DemandAwarePoller
{
    public const string SnapshotKey = "container-usage";

    private const int ConcurrentRequestsPerHost = 6;

    private static readonly ConcurrentDictionary<string, CpuReading> PreviousReadings = new();
    private static volatile ServerStatsSource _serverStatsSource = ServerStatsSource.Unknown;

    private readonly IDockerProxyClient _client;
    private readonly Func<string?> _hostsSetting;
    private readonly Func<IReadOnlyList<string>> _localContainerIds;

    public ContainerUsageService(
        IDockerProxyClient? client = null,
        Func<string?>? hostsSetting = null,
        Func<IReadOnlyList<string>>? localContainerIds = null,
        IPollingDemand? demand = null) : base(demand)
    {
        _client = client ?? new DockerProxyClient();
        _hostsSetting = hostsSetting ?? DockerHosts.ReadSetting;
        _localContainerIds = localContainerIds ?? (() => LocalContainer.Ids);
    }

    private enum ServerStatsSource
    {
        Unknown,
        Proxy,
        HostPipe
    }

    protected override string PollerName => "Container usage";

    /// <summary>
    /// True while the top bar is fed from the proxy on home-app's own host, or
    /// may be once the first poll has found it, so the host pipe is left alone.
    /// </summary>
    public static bool SuppliesServerStats(string? hostsSetting)
    {
        return DockerHosts.Parse(hostsSetting).Count > 0 && _serverStatsSource != ServerStatsSource.HostPipe;
    }

    public Snapshot<ContainerUsageResponse> GetLatest()
    {
        Demand.RecordRequest();

        var hosts = DockerHosts.Parse(_hostsSetting());

        // After the hosts are changed on the settings page, read them straight
        // away instead of showing the old list until the next poll.
        if (SnapshotStore.Shared.TryGet<ContainerUsageResponse>(SnapshotKey, out var snapshot) &&
            snapshot.Value.Hosts.Select(host => host.Address).SequenceEqual(hosts))
            return snapshot;

        return Store(Collect(hosts));
    }

    public CollectedUsage Collect(IReadOnlyList<string> hosts)
    {
        if (hosts.Count == 0)
            return new CollectedUsage(new ContainerUsageResponse { IsConfigured = false }, null);

        var results = Task.WhenAll(hosts.Select(ReadHost)).GetAwaiter().GetResult();
        var seen = results.SelectMany(result => result.Containers).Select(reading => reading.Container.Id).ToHashSet();
        foreach (var id in PreviousReadings.Keys.Where(id => !seen.Contains(id)))
            PreviousReadings.TryRemove(id, out _);

        var localIds = _localContainerIds();
        var localHost = results.FirstOrDefault(result => result.Containers.Any(reading => LocalContainer.IsLocal(reading.Container, localIds)));

        var response = new ContainerUsageResponse
        {
            IsConfigured = true,
            Hosts = results.Select(result => result.Status).ToList(),
            Containers = Combine(results)
        };

        return new CollectedUsage(response, localHost is null ? null : ToServerStats(localHost));
    }

    protected override void Poll()
    {
        Store(Collect(DockerHosts.Parse(_hostsSetting())));
    }

    private Snapshot<ContainerUsageResponse> Store(CollectedUsage usage)
    {
        var recordedAt = DateTime.UtcNow;
        var snapshot = SnapshotStore.Shared.Set(SnapshotKey, usage.Response, recordedAt);

        WebSockets.WebSocketManager.Instance().SendToAllClients(WebSocketKey.ContainerUsage, usage.Response, recordedAt);

        if (usage.ServerStats is not null)
        {
            _serverStatsSource = ServerStatsSource.Proxy;
            StatsServiceCache.Instance().SetStats(usage.ServerStats);
            WebSockets.WebSocketManager.Instance().SendToAllClients(WebSocketKey.ServerStats, usage.ServerStats, recordedAt);
        }
        else
        {
            // No proxy lists home-app's own container (or none is set up), so
            // the top bar keeps reading `docker stats` through the host pipe.
            _serverStatsSource = ServerStatsSource.HostPipe;
        }

        return snapshot;
    }

    private async Task<HostReadings> ReadHost(string host)
    {
        var status = new DockerHostStatus { Address = host };

        try
        {
            var info = await _client.GetHostInfo(host, CancellationToken.None);
            var containers = await _client.ListRunningContainers(host, CancellationToken.None);

            status.NodeName = info.Name;
            status.IsReachable = true;
            status.ContainerCount = containers.Count;

            using var throttle = new SemaphoreSlim(ConcurrentRequestsPerHost);
            var readings = await Task.WhenAll(containers.Select(async container =>
            {
                await throttle.WaitAsync();
                try
                {
                    return await ReadContainer(host, container, info);
                }
                finally
                {
                    throttle.Release();
                }
            }));

            return new HostReadings(status, info, readings.OfType<ContainerReading>().ToList());
        }
        catch (Exception exception)
        {
            status.IsReachable = false;
            status.Error = exception.Message;
            return new HostReadings(status, new DockerHostInfo(null, 0), new List<ContainerReading>());
        }
    }

    private async Task<ContainerReading?> ReadContainer(string host, DockerContainer container, DockerHostInfo info)
    {
        try
        {
            // With an earlier reading of our own, a one-shot read is enough and
            // CPU is averaged over the whole minute since then.
            var hasPrevious = PreviousReadings.TryGetValue(container.Id, out var previous);
            var sample = await _client.GetSample(host, container.Id, hasPrevious, CancellationToken.None);

            var cpu = ContainerUsageCalculator.CpuPercentage(sample.Cpu, hasPrevious ? previous : sample.PreviousCpu);
            PreviousReadings[container.Id] = sample.Cpu;

            var memoryTotal = sample.MemoryLimit > 0 ? Math.Min(sample.MemoryLimit, info.MemoryTotal > 0 ? info.MemoryTotal : sample.MemoryLimit) : info.MemoryTotal;

            return new ContainerReading(container, info.Name, cpu, ContainerUsageCalculator.MemoryUsed(sample), memoryTotal);
        }
        catch (Exception)
        {
            // The container stopped between listing and reading it.
            return null;
        }
    }

    /// <summary>
    /// Separates a machine from a container or stack name in the key of
    /// anything that is not a swarm service. Docker names cannot contain it.
    /// </summary>
    public const char MachineSeparator = '@';

    /// <summary>
    /// A swarm service is one entry wherever its replicas run. A standalone or
    /// compose container belongs to its machine, so two VMs that each run a
    /// "beszel-agent" container stay apart ("beszel-agent@docker-local").
    /// </summary>
    public static string KeyOf(ContainerReading reading)
    {
        return reading.Container.ServiceName ?? OnMachine(reading.Container.Name, reading.NodeName)!;
    }

    /// <summary>
    /// A swarm stack spans the cluster; a compose project is per machine, so
    /// it never merges with a swarm stack or another machine's project.
    /// </summary>
    public static string? StackOf(ContainerReading reading)
    {
        return reading.Container.ServiceName is not null
            ? reading.Container.Stack
            : OnMachine(reading.Container.Stack, reading.NodeName);
    }

    private static string? OnMachine(string? name, string? machine)
    {
        return name is null || string.IsNullOrEmpty(machine) ? name : $"{name}{MachineSeparator}{machine}";
    }

    public static List<ContainerUsageModel> Combine(IEnumerable<HostReadings> hosts)
    {
        return hosts
            .SelectMany(host => host.Containers)
            .GroupBy(KeyOf, StringComparer.OrdinalIgnoreCase)
            .Select(group =>
            {
                var cpu = group.Where(reading => reading.CpuPercentage.HasValue).Select(reading => reading.CpuPercentage!.Value).ToList();
                var memoryUsed = group.Sum(reading => reading.MemoryUsed);
                var memoryTotal = group.Max(reading => reading.MemoryTotal);

                return new ContainerUsageModel
                {
                    Name = group.Key,
                    Stack = group.Select(StackOf).FirstOrDefault(stack => stack is not null),
                    Nodes = group.Select(reading => reading.NodeName).OfType<string>().Distinct().OrderBy(node => node).ToList(),
                    Replicas = group.Count(),
                    CpuPercentage = cpu.Count > 0 ? Math.Round(cpu.Sum(), 2) : null,
                    MemoryUsed = memoryUsed,
                    MemoryTotal = memoryTotal,
                    MemoryPercentage = memoryTotal > 0 ? Math.Round(memoryUsed / memoryTotal * 100, 2) : 0
                };
            })
            .OrderBy(container => container.Name, StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    /// <summary>
    /// The top bar's figures, in the shape `docker stats` produced: one entry
    /// per container on home-app's own host.
    /// </summary>
    public static StatsResponse ToServerStats(HostReadings host)
    {
        var drive = new DriveInfo(AppContext.BaseDirectory);
        var diskUsed = drive.TotalSize - drive.AvailableFreeSpace;
        var disk = new Stat
        {
            Percentage = drive.TotalSize > 0 ? Math.Round((double)diskUsed / drive.TotalSize, 2) * 100 : 0,
            Total = drive.TotalSize,
            Used = diskUsed
        };

        return new StatsResponse
        {
            Stats = host.Containers.Select(reading => new StatModel
            {
                Name = reading.Container.Name,
                CpuUsage = new Stat { Percentage = reading.CpuPercentage ?? 0 },
                MemoryUsage = new Stat
                {
                    Used = reading.MemoryUsed,
                    Total = host.Info.MemoryTotal > 0 ? host.Info.MemoryTotal : reading.MemoryTotal,
                    Percentage = reading.MemoryTotal > 0 ? Math.Round(reading.MemoryUsed / reading.MemoryTotal * 100, 2) : 0
                },
                DiskUsage = disk
            }).ToList()
        };
    }
}

public record ContainerReading(DockerContainer Container, string? NodeName, double? CpuPercentage, double MemoryUsed, double MemoryTotal);

public record HostReadings(DockerHostStatus Status, DockerHostInfo Info, List<ContainerReading> Containers);

public record CollectedUsage(ContainerUsageResponse Response, StatsResponse? ServerStats);
