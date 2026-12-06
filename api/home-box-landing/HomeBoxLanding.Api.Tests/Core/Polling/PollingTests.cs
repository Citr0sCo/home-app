using HomeBoxLanding.Api.Core.Polling;
using NUnit.Framework;

namespace HomeBoxLanding.Api.Tests.Core.Polling;

[TestFixture]
public class DemandAwarePollerTests
{
    private static readonly DateTime Now = new(2026, 12, 6, 12, 0, 0, DateTimeKind.Utc);
    private static readonly TimeSpan Active = TimeSpan.FromMinutes(1);
    private static readonly TimeSpan Idle = TimeSpan.FromMinutes(5);

    [Test]
    public void WaitsForTheActiveIntervalWhileSomebodyIsViewing()
    {
        var wait = DemandAwarePoller.TimeUntilNextPoll(Now.AddSeconds(-2), Now, true, Active, Idle);

        Assert.That(wait, Is.EqualTo(TimeSpan.FromSeconds(58)));
    }

    [Test]
    public void NeverPollsMoreOftenThanOnceAMinute()
    {
        var wait = DemandAwarePoller.TimeUntilNextPoll(Now.AddSeconds(-2), Now, true, TimeSpan.FromSeconds(5), Idle);

        Assert.That(wait, Is.EqualTo(TimeSpan.FromSeconds(58)));
    }

    [Test]
    public void WaitsForTheIdleIntervalWhileNobodyIsViewing()
    {
        var wait = DemandAwarePoller.TimeUntilNextPoll(Now.AddSeconds(-2), Now, false, Active, Idle);

        Assert.That(wait, Is.EqualTo(TimeSpan.FromSeconds(298)));
    }

    [Test]
    public void PollsImmediatelyWhenAViewerArrivesAndTheDataIsOlderThanTheActiveInterval()
    {
        var wait = DemandAwarePoller.TimeUntilNextPoll(Now.AddMinutes(-3), Now, true, Active, Idle);

        Assert.That(wait, Is.EqualTo(TimeSpan.Zero));
    }
}

[TestFixture]
public class PollingDemandTests
{
    [Test]
    public void HasViewersWhileAWebSocketClientIsConnected()
    {
        var demand = new PollingDemand(() => 1, () => DateTime.UtcNow);

        Assert.That(demand.HasViewers, Is.True);
    }

    [Test]
    public void HasViewersForAWhileAfterAnEndpointIsRequested()
    {
        var now = new DateTime(2026, 12, 6, 12, 0, 0, DateTimeKind.Utc);
        var demand = new PollingDemand(() => 0, () => now);

        Assert.That(demand.HasViewers, Is.False);

        demand.RecordRequest();
        Assert.That(demand.HasViewers, Is.True);

        now = now.Add(PollingDemand.RequestDemandWindow);
        Assert.That(demand.HasViewers, Is.False);
    }

    [Test]
    public async Task WakeReleasesWaitingPollers()
    {
        var demand = new PollingDemand(() => 0, () => DateTime.UtcNow);
        var wait = demand.WaitAsync(TimeSpan.FromMinutes(5), CancellationToken.None);

        demand.Wake();

        var completed = await Task.WhenAny(wait, Task.Delay(TimeSpan.FromSeconds(5)));
        Assert.That(completed, Is.SameAs(wait));
    }

    [Test]
    public void WaitThrowsWhenCancelled()
    {
        var demand = new PollingDemand(() => 0, () => DateTime.UtcNow);
        using var cancellation = new CancellationTokenSource();
        var wait = demand.WaitAsync(TimeSpan.FromMinutes(5), cancellation.Token);

        cancellation.Cancel();

        Assert.That(async () => await wait, Throws.InstanceOf<OperationCanceledException>());
    }
}

[TestFixture]
public class SnapshotStoreTests
{
    [Test]
    public void GetOrFetchFetchesOnlyWhenNothingIsStored()
    {
        var store = new SnapshotStore();
        var recordedAt = new DateTime(2026, 12, 6, 12, 0, 0, DateTimeKind.Utc);
        var fetches = 0;

        var first = store.GetOrFetch("key", () => ++fetches, () => recordedAt);
        var second = store.GetOrFetch("key", () => ++fetches, () => recordedAt.AddMinutes(1));

        Assert.That(fetches, Is.EqualTo(1));
        Assert.That(first.Value, Is.EqualTo(1));
        Assert.That(second.Value, Is.EqualTo(1));
        Assert.That(second.RecordedAt, Is.EqualTo(recordedAt));
    }

    [Test]
    public void SetReplacesTheStoredSnapshot()
    {
        var store = new SnapshotStore();
        var recordedAt = new DateTime(2026, 12, 6, 12, 0, 0, DateTimeKind.Utc);

        store.Set("key", "old", recordedAt);
        store.Set("key", "new", recordedAt.AddSeconds(5));

        Assert.That(store.TryGet<string>("key", out var snapshot), Is.True);
        Assert.That(snapshot.Value, Is.EqualTo("new"));
        Assert.That(snapshot.RecordedAt, Is.EqualTo(recordedAt.AddSeconds(5)));
    }

    [Test]
    public void TryGetReturnsFalseForAnotherType()
    {
        var store = new SnapshotStore();
        store.Set("key", "value", DateTime.UtcNow);

        Assert.That(store.TryGet<int>("key", out _), Is.False);
    }
}
