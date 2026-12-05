using HomeBoxLanding.Api.Features.FuelPricePoller.Types;

namespace HomeBoxLanding.Api.Features.FuelPricePoller;

public enum FuelPollMode
{
    // Every station and every price: ~35 requests, once a day.
    Full,
    // Only prices changed since the last poll: usually 2 requests.
    Incremental
}

public record FuelPollPlan(TimeSpan WaitFor, FuelPollMode Mode, DateTime? ChangedSince);

public static class FuelPollPlanner
{
    public static readonly TimeSpan PollInterval = TimeSpan.FromHours(1);
    public static readonly TimeSpan FullRefreshInterval = TimeSpan.FromHours(24);

    // Retailers have 30 minutes to report a change, and the effective time of a change
    // can be earlier than when it shows up in the API, so each incremental poll asks
    // for changes from an hour before the previous poll started.
    public static readonly TimeSpan ChangeOverlap = TimeSpan.FromHours(1);

    /// <summary>
    /// Works out when the next poll is due and what it should fetch. The wait is based
    /// on the last attempt, successful or not, so failures and restarts never cause
    /// more than one poll an hour.
    /// </summary>
    public static FuelPollPlan Plan(FuelFinderSyncStateRecord state, DateTime now)
    {
        var waitFor = TimeSpan.Zero;

        if (state.LastAttemptAt is { } lastAttempt)
        {
            waitFor = lastAttempt + PollInterval - now;

            if (waitFor < TimeSpan.Zero)
                waitFor = TimeSpan.Zero;

            // A last attempt in the future means the clock moved; never wait longer than one interval.
            if (waitFor > PollInterval)
                waitFor = PollInterval;
        }

        var pollAt = now + waitFor;

        var needsFullRefresh = state.LastFullRefreshAt is not { } lastFull
                               || state.LastPriceUpdateAt is null
                               || pollAt - lastFull >= FullRefreshInterval;

        return needsFullRefresh
            ? new FuelPollPlan(waitFor, FuelPollMode.Full, null)
            : new FuelPollPlan(waitFor, FuelPollMode.Incremental, state.LastPriceUpdateAt!.Value - ChangeOverlap);
    }
}
