using HomeBoxLanding.Api.Features.ContainerUsage;
using NUnit.Framework;

namespace HomeBoxLanding.Api.Tests.Features.ContainerUsage;

[TestFixture]
public class DockerHostsTests
{
    [Test]
    public void AddsTheSchemeAndDefaultPort()
    {
        Assert.That(DockerHosts.Parse("192.168.1.10"), Is.EqualTo(new[] { "http://192.168.1.10:2375" }));
    }

    [Test]
    public void KeepsAnExplicitSchemeAndPort()
    {
        Assert.That(DockerHosts.Parse("https://docker.local:2376/"), Is.EqualTo(new[] { "https://docker.local:2376" }));
    }

    [Test]
    public void SplitsOnCommasSemicolonsSpacesAndNewLines()
    {
        var hosts = DockerHosts.Parse("192.168.1.10, 192.168.1.11;192.168.1.12\n192.168.50.5:2375");

        Assert.That(hosts, Is.EqualTo(new[]
        {
            "http://192.168.1.10:2375",
            "http://192.168.1.11:2375",
            "http://192.168.1.12:2375",
            "http://192.168.50.5:2375"
        }));
    }

    [Test]
    public void DropsDuplicatesAndAnythingThatIsNotAnAddress()
    {
        var hosts = DockerHosts.Parse("192.168.1.10, http://192.168.1.10:2375, ftp://nope, 10.0.0.1:99999, , ");

        Assert.That(hosts, Is.EqualTo(new[] { "http://192.168.1.10:2375" }));
    }

    [Test]
    public void IsEmptyWhenNothingIsEntered()
    {
        Assert.That(DockerHosts.Parse(null), Is.Empty);
        Assert.That(DockerHosts.Parse("   "), Is.Empty);
    }
}

[TestFixture]
public class ContainerUsageCalculatorTests
{
    [Test]
    public void CpuIsTheContainersShareOfTheHostBetweenReadings()
    {
        var cpu = ContainerUsageCalculator.CpuPercentage(new CpuReading(1_500, 20_000), new CpuReading(1_000, 10_000));

        Assert.That(cpu, Is.EqualTo(5));
    }

    [Test]
    public void CpuIsUnknownWithoutAnEarlierReadingOrAfterARestart()
    {
        Assert.That(ContainerUsageCalculator.CpuPercentage(new CpuReading(1_500, 20_000), null), Is.Null);
        Assert.That(ContainerUsageCalculator.CpuPercentage(new CpuReading(100, 20_000), new CpuReading(1_000, 10_000)), Is.Null);
        Assert.That(ContainerUsageCalculator.CpuPercentage(new CpuReading(1_500, 10_000), new CpuReading(1_000, 10_000)), Is.Null);
    }

    [Test]
    public void MemoryLeavesOutThePageCache()
    {
        var sample = new ContainerSample(new CpuReading(0, 0), null, MemoryUsage: 500, MemoryInactiveFile: 120, MemoryLimit: 1_000);

        Assert.That(ContainerUsageCalculator.MemoryUsed(sample), Is.EqualTo(380));
    }
}
