using HomeBoxLanding.Api.Features.Stats;
using HomeBoxLanding.Api.Features.Stats.Types;
using NUnit.Framework;

namespace HomeBoxLanding.Api.Tests.Features.Stats.GivenARequestToGetStats;

[TestFixture]
public class WhenStatsAreRequested
{
    [Test]
    public void ReturnsTheCachedStats()
    {
        var cache = new FakeStatsServiceCache();
        var expected = new StatsResponse
        {
            Stats = new List<StatModel> { new() { Name = "home-app" } }
        };
        cache.SetStats(expected);

        var subject = new StatsService(cache);

        Assert.That(subject.GetServerStats(), Is.SameAs(expected));
    }

    [Test]
    public void ReturnsEmptyStatsBeforeAnythingHasBeenCollected()
    {
        var subject = new StatsService(new FakeStatsServiceCache());

        Assert.That(subject.GetServerStats().Stats, Is.Empty);
    }
}
