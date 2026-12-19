using HomeBoxLanding.Api.Features.ContainerUsage;
using NUnit.Framework;

namespace HomeBoxLanding.Api.Tests.Features.ContainerUsage;

[TestFixture]
[NonParallelizable]
public class ContainerUsageServiceTests
{
    private const string SwarmOne = "http://10.0.0.1:2375";
    private const string SwarmTwo = "http://10.0.0.2:2375";
    private const string Standalone = "http://10.0.0.3:2375";
    private const double Gigabyte = 1024d * 1024 * 1024;

    private FakeDockerProxyClient _client = null!;
    private string _prefix = null!;

    [SetUp]
    public void SetUp()
    {
        // Readings are remembered between polls by container ID, so each test
        // uses IDs of its own.
        _prefix = Guid.NewGuid().ToString("N")[..8];
        _client = new FakeDockerProxyClient();

        _client.AddHost(SwarmOne, "docker-swarm-01", 16 * Gigabyte, 4,
            Container($"{_prefix}-app", "home-app_app.1.aaa", "home-app_app", "home-app", cpu: 1_000, system: 100_000, memory: Gigabyte),
            Container($"{_prefix}-proxy1", "docker_proxy_dockerproxy.1.bbb", "docker_proxy_dockerproxy", "docker_proxy", cpu: 100, system: 100_000, memory: 0.1 * Gigabyte));
        _client.AddHost(SwarmTwo, "docker-swarm-02", 16 * Gigabyte, 4,
            Container($"{_prefix}-sonarr", "sonarr_sonarr.1.ccc", "sonarr_sonarr", "sonarr", cpu: 3_000, system: 100_000, memory: 2 * Gigabyte),
            Container($"{_prefix}-proxy2", "docker_proxy_dockerproxy.2.ddd", "docker_proxy_dockerproxy", "docker_proxy", cpu: 100, system: 100_000, memory: 0.1 * Gigabyte));
        _client.AddHost(Standalone, "docker-local", 8 * Gigabyte, 2,
            Container($"{_prefix}-qbit", "qbittorrent", null, "gluetun", cpu: 500, system: 100_000, memory: Gigabyte));
    }

    private ContainerUsageService CreateService(string hosts)
    {
        return new ContainerUsageService(_client, () => hosts);
    }

    [Test]
    public void ListsEveryHostsContainersCombiningSwarmReplicas()
    {
        var usage = CreateService($"{SwarmOne},{SwarmTwo},{Standalone}").Collect(DockerHosts.Parse($"{SwarmOne},{SwarmTwo},{Standalone}"));

        Assert.That(usage.Response.IsConfigured, Is.True);
        Assert.That(usage.Response.Containers.Select(container => container.Name), Is.EqualTo(new[]
        {
            "docker_proxy_dockerproxy", "home-app_app", "qbittorrent@docker-local", "sonarr_sonarr"
        }));

        var proxy = usage.Response.Containers.Single(container => container.Name == "docker_proxy_dockerproxy");
        Assert.That(proxy.Replicas, Is.EqualTo(2));
        Assert.That(proxy.Nodes, Is.EqualTo(new[] { "docker-swarm-01", "docker-swarm-02" }));
        Assert.That(proxy.Stack, Is.EqualTo("docker_proxy"));
        Assert.That(proxy.MemoryUsed, Is.EqualTo(0.2 * Gigabyte).Within(1));

        var qbittorrent = usage.Response.Containers.Single(container => container.Name == "qbittorrent@docker-local");
        Assert.That(qbittorrent.Nodes, Is.EqualTo(new[] { "docker-local" }));
        Assert.That(qbittorrent.Stack, Is.EqualTo("gluetun@docker-local"));
    }

    [Test]
    public void KeepsStandaloneContainersOfTheSameNameOnDifferentMachinesApart()
    {
        _client.AddHost("http://10.0.0.4:2375", "open-hands", 8 * Gigabyte,
            Container($"{_prefix}-agent-oh", "beszel-agent", null, "beszel-agent", cpu: 100, system: 100_000, memory: 0.1 * Gigabyte));
        _client.AddHost("http://10.0.0.5:2375", "docker-local-2", 8 * Gigabyte,
            Container($"{_prefix}-agent-dl", "beszel-agent", null, "beszel-agent", cpu: 100, system: 100_000, memory: 0.1 * Gigabyte),
            Container($"{_prefix}-agent-swarm", "beszel-agent_beszel-agent-01.1.eee", "beszel-agent_beszel-agent-01", "beszel-agent", cpu: 100, system: 100_000, memory: 0.1 * Gigabyte));

        var usage = CreateService(string.Empty).Collect(DockerHosts.Parse("10.0.0.4,10.0.0.5"));

        Assert.That(usage.Response.Containers.Select(container => $"{container.Name} | {container.Stack}"), Is.EqualTo(new[]
        {
            "beszel-agent@docker-local-2 | beszel-agent@docker-local-2",
            "beszel-agent@open-hands | beszel-agent@open-hands",
            "beszel-agent_beszel-agent-01 | beszel-agent"
        }));
    }

    [Test]
    public void WorksOutCpuFromDockersOwnEarlierReadingOnTheFirstPoll()
    {
        var usage = CreateService(SwarmTwo).Collect(DockerHosts.Parse(SwarmTwo));

        // 3,000 of 100,000 host CPU units since the reading docker took a second earlier.
        Assert.That(usage.Response.Containers.Single(container => container.Name == "sonarr_sonarr").CpuPercentage, Is.EqualTo(3));
        Assert.That(_client.OneShotReads, Is.Zero);
    }

    [Test]
    public void UsesQuickOneShotReadsAndAveragesCpuSinceTheLastPoll()
    {
        var service = CreateService(SwarmTwo);
        service.Collect(DockerHosts.Parse(SwarmTwo));

        _client.Advance($"{_prefix}-sonarr", cpu: 30_000, system: 1_000_000);
        var usage = service.Collect(DockerHosts.Parse(SwarmTwo));

        Assert.That(_client.OneShotReads, Is.EqualTo(2));
        Assert.That(usage.Response.Containers.Single(container => container.Name == "sonarr_sonarr").CpuPercentage, Is.EqualTo(3));
    }

    [Test]
    public void ReportsAHostThatCannotBeReached()
    {
        var usage = CreateService("10.9.9.9").Collect(DockerHosts.Parse($"10.9.9.9,{Standalone}"));

        var down = usage.Response.Hosts.Single(host => host.Address == "http://10.9.9.9:2375");
        Assert.That(down.IsReachable, Is.False);
        Assert.That(down.Error, Is.Not.Empty);

        var up = usage.Response.Hosts.Single(host => host.Address == Standalone);
        Assert.That(up.IsReachable, Is.True);
        Assert.That(up.NodeName, Is.EqualTo("docker-local"));
        Assert.That(up.ContainerCount, Is.EqualTo(1));
    }

    [Test]
    public void FeedsTheTopBarFromEveryReachableHostTogether()
    {
        var hosts = DockerHosts.Parse($"{SwarmOne},{SwarmTwo},{Standalone}");
        var usage = CreateService(string.Empty).Collect(hosts);

        Assert.That(usage.ServerStats, Is.Not.Null);
        Assert.That(usage.ServerStats!.Stats.Select(stat => stat.Name), Is.EqualTo(new[]
        {
            "home-app_app.1.aaa", "docker_proxy_dockerproxy.1.bbb", "sonarr_sonarr.1.ccc", "docker_proxy_dockerproxy.2.ddd", "qbittorrent"
        }));
        Assert.That(usage.ServerStats.Stats.All(stat => stat.MemoryUsage!.Total == 40 * Gigabyte), Is.True);
        Assert.That(usage.ServerStats.Stats.Sum(stat => stat.MemoryUsage!.Used), Is.EqualTo(4.2 * Gigabyte).Within(1));

        // CPU is each container's share of the three hosts' 10 cores together.
        Assert.That(usage.ServerStats.Stats.Single(stat => stat.Name == "home-app_app.1.aaa").CpuUsage!.Percentage, Is.EqualTo(0.4).Within(0.001));
        Assert.That(usage.ServerStats.Stats.Single(stat => stat.Name == "sonarr_sonarr.1.ccc").CpuUsage!.Percentage, Is.EqualTo(1.2).Within(0.001));
        Assert.That(usage.ServerStats.Stats.Single(stat => stat.Name == "qbittorrent").CpuUsage!.Percentage, Is.EqualTo(0.1).Within(0.001));
    }

    [Test]
    public void ReportsCpuAndMemoryForEveryReachableNode()
    {
        var hosts = DockerHosts.Parse($"{SwarmOne},{SwarmTwo},{Standalone}");
        var usage = CreateService(string.Empty).Collect(hosts);

        Assert.That(usage.ServerStats, Is.Not.Null);
        Assert.That(usage.ServerStats!.Nodes.Select(node => node.Name), Is.EqualTo(new[]
        {
            "docker-local", "docker-swarm-01", "docker-swarm-02"
        }));

        var local = usage.ServerStats.Nodes[0];
        Assert.That(local.CpuUsage!.Percentage, Is.EqualTo(0.5).Within(0.001));
        Assert.That(local.MemoryUsage!.Used, Is.EqualTo(Gigabyte).Within(1));
        Assert.That(local.MemoryUsage!.Total, Is.EqualTo(8 * Gigabyte));
        Assert.That(local.MemoryUsage!.Percentage, Is.EqualTo(12.5).Within(0.001));

        var swarmOne = usage.ServerStats.Nodes[1];
        Assert.That(swarmOne.CpuUsage!.Percentage, Is.EqualTo(1.1).Within(0.001));
        Assert.That(swarmOne.CpuUsage!.Total, Is.EqualTo(4));
        Assert.That(swarmOne.MemoryUsage!.Used, Is.EqualTo(1.1 * Gigabyte).Within(1));
        Assert.That(swarmOne.MemoryUsage!.Total, Is.EqualTo(16 * Gigabyte));
        Assert.That(swarmOne.MemoryUsage!.Percentage, Is.EqualTo(6.88).Within(0.01));

        var swarmTwo = usage.ServerStats.Nodes[2];
        Assert.That(swarmTwo.CpuUsage!.Percentage, Is.EqualTo(3.1).Within(0.001));
        Assert.That(swarmTwo.MemoryUsage!.Used, Is.EqualTo(2.1 * Gigabyte).Within(1));
        Assert.That(swarmTwo.MemoryUsage!.Percentage, Is.EqualTo(13.12).Within(0.001));
    }

    [Test]
    public void LeavesUnreachableHostsOutOfTheTopBarTotals()
    {
        var usage = CreateService("10.9.9.9").Collect(DockerHosts.Parse($"10.9.9.9,{Standalone}"));

        Assert.That(usage.ServerStats, Is.Not.Null);
        Assert.That(usage.ServerStats!.Stats.Select(stat => stat.Name), Is.EqualTo(new[] { "qbittorrent" }));
        Assert.That(usage.ServerStats.Stats.All(stat => stat.MemoryUsage!.Total == 8 * Gigabyte), Is.True);
        Assert.That(usage.ServerStats.Nodes.Select(node => node.Name), Is.EqualTo(new[] { "docker-local" }));
    }

    [Test]
    public void LeavesTheTopBarAloneWhenNoHostIsReachable()
    {
        var usage = CreateService("10.9.9.9").Collect(DockerHosts.Parse("10.9.9.9"));

        Assert.That(usage.ServerStats, Is.Null);
    }

    [Test]
    public void IsNotConfiguredWithoutHosts()
    {
        var usage = CreateService(string.Empty).Collect(Array.Empty<string>());

        Assert.That(usage.Response.IsConfigured, Is.False);
        Assert.That(usage.Response.Containers, Is.Empty);
    }

    private static FakeContainer Container(string id, string name, string? service, string? stack, ulong cpu, ulong system, double memory)
    {
        return new FakeContainer(new DockerContainer(id, name, service, stack), cpu, system, memory);
    }
}

public record FakeContainer(DockerContainer Container, ulong Cpu, ulong System, double Memory);

public class FakeDockerProxyClient : IDockerProxyClient
{
    private readonly Dictionary<string, (DockerHostInfo Info, List<FakeContainer> Containers)> _hosts = new();

    public int OneShotReads { get; private set; }

    public void AddHost(string host, string name, double memoryTotal, params FakeContainer[] containers)
    {
        AddHost(host, name, memoryTotal, 4, containers);
    }

    public void AddHost(string host, string name, double memoryTotal, int cpuCount, params FakeContainer[] containers)
    {
        _hosts[host] = (new DockerHostInfo(name, memoryTotal, cpuCount), containers.ToList());
    }

    public void Advance(string containerId, ulong cpu, ulong system)
    {
        foreach (var host in _hosts.Values)
        {
            var index = host.Containers.FindIndex(container => container.Container.Id == containerId);
            if (index >= 0)
                host.Containers[index] = host.Containers[index] with { Cpu = host.Containers[index].Cpu + cpu, System = host.Containers[index].System + system };
        }
    }

    public Task<DockerHostInfo> GetHostInfo(string host, CancellationToken cancellationToken)
    {
        return _hosts.TryGetValue(host, out var entry)
            ? Task.FromResult(entry.Info)
            : Task.FromException<DockerHostInfo>(new HttpRequestException("Connection refused"));
    }

    public Task<List<DockerContainer>> ListRunningContainers(string host, CancellationToken cancellationToken)
    {
        return Task.FromResult(_hosts[host].Containers.Select(container => container.Container).ToList());
    }

    public Task<ContainerSample> GetSample(string host, string containerId, bool oneShot, CancellationToken cancellationToken)
    {
        var container = _hosts[host].Containers.Single(item => item.Container.Id == containerId);

        lock (this)
        {
            if (oneShot)
                OneShotReads++;
        }

        // Docker's own earlier reading is one second before, with no CPU used
        // by the container in between, apart from what the test sets.
        var previous = oneShot ? null : new CpuReading(0, 0);

        return Task.FromResult(new ContainerSample(
            new CpuReading(container.Cpu, container.System),
            previous,
            container.Memory,
            0,
            _hosts[host].Info.MemoryTotal));
    }
}
