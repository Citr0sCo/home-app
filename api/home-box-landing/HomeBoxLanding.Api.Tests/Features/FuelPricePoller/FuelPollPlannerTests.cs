using HomeBoxLanding.Api.Features.FuelPricePoller;
using HomeBoxLanding.Api.Features.FuelPricePoller.Types;
using NUnit.Framework;

namespace HomeBoxLanding.Api.Tests.Features.FuelPricePoller;

[TestFixture]
public class FuelPollPlannerTests
{
    private static readonly DateTime Now = new(2026, 12, 5, 12, 0, 0, DateTimeKind.Utc);

    [Test]
    public void Plan_DoesAFullRefreshStraightAwayOnFirstRun()
    {
        var plan = FuelPollPlanner.Plan(new FuelFinderSyncStateRecord(), Now);

        Assert.That(plan, Is.EqualTo(new FuelPollPlan(TimeSpan.Zero, FuelPollMode.Full, null)));
    }

    [Test]
    public void Plan_WaitsAnHourFromTheLastAttemptEvenAfterARestart()
    {
        var state = new FuelFinderSyncStateRecord
        {
            LastAttemptAt = Now.AddMinutes(-10),
            LastFullRefreshAt = Now.AddHours(-3),
            LastPriceUpdateAt = Now.AddMinutes(-10)
        };

        var plan = FuelPollPlanner.Plan(state, Now);

        Assert.That(plan.WaitFor, Is.EqualTo(TimeSpan.FromMinutes(50)));
        Assert.That(plan.Mode, Is.EqualTo(FuelPollMode.Incremental));
    }

    [Test]
    public void Plan_WaitsAnHourAfterAFailedAttemptToo()
    {
        var state = new FuelFinderSyncStateRecord { LastAttemptAt = Now.AddMinutes(-1) };

        var plan = FuelPollPlanner.Plan(state, Now);

        Assert.That(plan.WaitFor, Is.EqualTo(TimeSpan.FromMinutes(59)));
        Assert.That(plan.Mode, Is.EqualTo(FuelPollMode.Full));
    }

    [Test]
    public void Plan_AsksForChangesSinceAnHourBeforeTheLastSuccessfulPoll()
    {
        var state = new FuelFinderSyncStateRecord
        {
            LastAttemptAt = Now.AddHours(-1),
            LastFullRefreshAt = Now.AddHours(-5),
            LastPriceUpdateAt = Now.AddHours(-1)
        };

        var plan = FuelPollPlanner.Plan(state, Now);

        Assert.That(plan, Is.EqualTo(new FuelPollPlan(TimeSpan.Zero, FuelPollMode.Incremental, Now.AddHours(-2))));
    }

    [Test]
    public void Plan_DoesAFullRefreshOnceADay()
    {
        var state = new FuelFinderSyncStateRecord
        {
            LastAttemptAt = Now.AddHours(-1),
            LastFullRefreshAt = Now.AddHours(-24),
            LastPriceUpdateAt = Now.AddHours(-1)
        };

        Assert.That(FuelPollPlanner.Plan(state, Now).Mode, Is.EqualTo(FuelPollMode.Full));
    }

    [Test]
    public void Plan_NeverWaitsLongerThanOneIntervalWhenTheClockMovesBack()
    {
        var state = new FuelFinderSyncStateRecord { LastAttemptAt = Now.AddHours(5) };

        Assert.That(FuelPollPlanner.Plan(state, Now).WaitFor, Is.EqualTo(FuelPollPlanner.PollInterval));
    }
}
