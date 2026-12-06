namespace HomeBoxLanding.Api.Features.ContainerUsage.Types;

public class ContainerUsageResponse
{
    /// <summary>False until docker hosts are entered on the settings page.</summary>
    public bool IsConfigured { get; set; }
    public List<ContainerUsageModel> Containers { get; set; } = new();
    public List<DockerHostStatus> Hosts { get; set; } = new();
}

/// <summary>
/// A swarm service (all of its replicas, on any node) or a standalone
/// container. Its name stays the same across redeploys, so links can store it.
/// </summary>
public class ContainerUsageModel
{
    public string Name { get; set; } = string.Empty;
    public string? Stack { get; set; }
    public List<string> Nodes { get; set; } = new();
    public int Replicas { get; set; }
    public double? CpuPercentage { get; set; }
    public double MemoryUsed { get; set; }
    public double MemoryTotal { get; set; }
    public double MemoryPercentage { get; set; }
}

public class DockerHostStatus
{
    public string Address { get; set; } = string.Empty;
    public string? NodeName { get; set; }
    public bool IsReachable { get; set; }
    public int ContainerCount { get; set; }
    public string? Error { get; set; }
}
