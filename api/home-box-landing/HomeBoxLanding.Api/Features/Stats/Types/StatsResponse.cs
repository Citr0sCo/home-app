using HomeBoxLanding.Api.Core.Types;

namespace HomeBoxLanding.Api.Features.Stats.Types;

public class StatsResponse : CommunicationResponse
{
    public StatsResponse()
    {
        Stats = new List<StatModel>();
        Nodes = new List<NodeStatModel>();
    }
        
    public List<StatModel> Stats { get; set; }

    /// <summary>CPU and memory used on each reachable docker host.</summary>
    public List<NodeStatModel> Nodes { get; set; }
}

public class NodeStatModel
{
    public string? Name { get; set; }
    public Stat? CpuUsage { get; set; }
    public Stat? MemoryUsage { get; set; }
}

public class StatModel
{
    public string? Name { get; set; }
    public Stat? CpuUsage { get; set; }
    public Stat? MemoryUsage { get; set; }
    public Stat? DiskUsage { get; set; }
}

public class Stat
{
    public double Percentage { get; set; }
    public double Total { get; set; }
    public double Used { get; set; }
}