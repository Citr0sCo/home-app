namespace HomeBoxLanding.Api.Features.ContainerUsage;

/// <summary>
/// One reading of a container's counters from the docker stats endpoint.
/// </summary>
public record CpuReading(ulong ContainerTotal, ulong SystemTotal);

public record ContainerSample(
    CpuReading Cpu,
    CpuReading? PreviousCpu,
    double MemoryUsage,
    double MemoryInactiveFile,
    double MemoryLimit);

public static class ContainerUsageCalculator
{
    /// <summary>
    /// CPU used between two readings, as a share of the whole host (all of its
    /// cores), so a container can never show more than 100%. Null when there
    /// is no earlier reading or the counters went backwards after a restart.
    /// </summary>
    public static double? CpuPercentage(CpuReading current, CpuReading? previous)
    {
        if (previous is null || current.ContainerTotal < previous.ContainerTotal || current.SystemTotal <= previous.SystemTotal)
            return null;

        var containerDelta = (double)(current.ContainerTotal - previous.ContainerTotal);
        var systemDelta = (double)(current.SystemTotal - previous.SystemTotal);

        return Math.Clamp(Math.Round(containerDelta / systemDelta * 100, 2), 0, 100);
    }

    /// <summary>
    /// Memory as `docker stats` reports it: usage minus the page cache the
    /// kernel can drop at any time.
    /// </summary>
    public static double MemoryUsed(ContainerSample sample)
    {
        return Math.Max(0, sample.MemoryUsage - sample.MemoryInactiveFile);
    }
}
