using Newtonsoft.Json.Linq;

namespace HomeBoxLanding.Api.Features.ContainerUsage;

public record DockerContainer(string Id, string Name, string? ServiceName, string? Stack);

public record DockerHostInfo(string? Name, double MemoryTotal, int CpuCount = 0);

public interface IDockerProxyClient
{
    Task<DockerHostInfo> GetHostInfo(string host, CancellationToken cancellationToken);
    Task<List<DockerContainer>> ListRunningContainers(string host, CancellationToken cancellationToken);

    /// <summary>
    /// Reads a container's counters. With <paramref name="oneShot"/> docker
    /// answers at once but leaves out the previous CPU reading; without it, it
    /// waits about a second to take one.
    /// </summary>
    Task<ContainerSample> GetSample(string host, string containerId, bool oneShot, CancellationToken cancellationToken);
}

/// <summary>
/// Talks to a docker socket proxy (or any docker API endpoint) with read-only
/// requests.
/// </summary>
public class DockerProxyClient : IDockerProxyClient
{
    private static readonly HttpClient HttpClient = new() { Timeout = TimeSpan.FromSeconds(10) };

    public async Task<DockerHostInfo> GetHostInfo(string host, CancellationToken cancellationToken)
    {
        var info = await GetJson<JObject>($"{host}/info", cancellationToken);
        return new DockerHostInfo(
            info.Value<string>("Name"),
            info.Value<double?>("MemTotal") ?? 0,
            info.Value<int?>("NCPU") ?? 0);
    }

    public async Task<List<DockerContainer>> ListRunningContainers(string host, CancellationToken cancellationToken)
    {
        var containers = await GetJson<JArray>($"{host}/containers/json", cancellationToken);

        return containers.OfType<JObject>().Select(container =>
        {
            var labels = container["Labels"] as JObject;
            var name = (container["Names"] as JArray)?.FirstOrDefault()?.Value<string>()?.TrimStart('/') ?? string.Empty;

            return new DockerContainer(
                container.Value<string>("Id") ?? string.Empty,
                name,
                labels?.Value<string>("com.docker.swarm.service.name"),
                labels?.Value<string>("com.docker.stack.namespace") ?? labels?.Value<string>("com.docker.compose.project"));
        }).Where(container => container.Id.Length > 0).ToList();
    }

    public async Task<ContainerSample> GetSample(string host, string containerId, bool oneShot, CancellationToken cancellationToken)
    {
        var query = oneShot ? "stream=false&one-shot=true" : "stream=false";
        var stats = await GetJson<JObject>($"{host}/containers/{containerId}/stats?{query}", cancellationToken);

        var previous = ReadCpu(stats["precpu_stats"]);
        var memory = stats["memory_stats"];
        var memoryStats = memory?["stats"];

        return new ContainerSample(
            ReadCpu(stats["cpu_stats"]) ?? new CpuReading(0, 0),
            previous is { SystemTotal: > 0 } ? previous : null,
            memory?.Value<double?>("usage") ?? 0,
            // cgroup v2 reports inactive_file, cgroup v1 total_inactive_file.
            memoryStats?.Value<double?>("inactive_file") ?? memoryStats?.Value<double?>("total_inactive_file") ?? 0,
            memory?.Value<double?>("limit") ?? 0);
    }

    private static CpuReading? ReadCpu(JToken? cpuStats)
    {
        if (cpuStats is null || cpuStats.Type != JTokenType.Object)
            return null;

        return new CpuReading(
            cpuStats["cpu_usage"]?.Value<ulong?>("total_usage") ?? 0,
            cpuStats.Value<ulong?>("system_cpu_usage") ?? 0);
    }

    private static async Task<T> GetJson<T>(string url, CancellationToken cancellationToken) where T : JToken
    {
        using var response = await HttpClient.GetAsync(url, cancellationToken);
        response.EnsureSuccessStatusCode();

        var body = await response.Content.ReadAsStringAsync(cancellationToken);
        return JToken.Parse(body) as T ?? throw new InvalidOperationException($"Unexpected response from {url}.");
    }
}
