using HomeBoxLanding.Api.Core.Events.Types;
using HomeBoxLanding.Api.Features.FuelPricePoller.Types;

namespace HomeBoxLanding.Api.Features.FuelPricePoller;

/// <summary>
/// Polls Fuel Finder at most once an hour: a full download once a day and only the
/// changed prices in between. Poll times are stored in the database, so restarting
/// the API does not trigger an extra poll.
/// </summary>
public class FuelPricePoller : ISubscriber
{
    private static FuelPricePoller? _instance;

    private readonly FuelFinderClient _client;
    private readonly FuelPriceRepository _repository;
    private CancellationTokenSource? _lifetimeCancellation;
    private Task? _pollingTask;

    public FuelPricePoller()
    {
        _client = new FuelFinderClient();
        _repository = new FuelPriceRepository();
    }

    public static ISubscriber Instance()
    {
        return _instance ??= new FuelPricePoller();
    }

    public void OnStarted()
    {
        if (_pollingTask is { IsCompleted: false })
            return;

        var cancellation = new CancellationTokenSource();
        _lifetimeCancellation = cancellation;
        _pollingTask = Task.Run(() => RunPollingLoopAsync(cancellation.Token));
    }

    public void OnStopping()
    {
        _lifetimeCancellation?.Cancel();
    }

    public void OnStopped()
    {
        _lifetimeCancellation?.Dispose();
        _lifetimeCancellation = null;
    }

    private async Task RunPollingLoopAsync(CancellationToken cancellationToken)
    {
        while (!cancellationToken.IsCancellationRequested)
        {
            try
            {
                var state = _repository.GetSyncState();
                var plan = FuelPollPlanner.Plan(state, DateTime.UtcNow);

                if (plan.WaitFor > TimeSpan.Zero)
                {
                    Console.WriteLine($"Next Fuel Finder poll ({plan.Mode}) in {plan.WaitFor.TotalMinutes:0} minutes.");
                    await Task.Delay(plan.WaitFor, cancellationToken).ConfigureAwait(false);
                    continue;
                }

                await PollAsync(state, plan, cancellationToken).ConfigureAwait(false);
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                return;
            }
            catch (Exception exception)
            {
                Console.WriteLine($"Failed to grab fuel data: {exception.Message}");

                // Never spin: if even reading or saving the poll state fails, wait a full interval.
                try
                {
                    await Task.Delay(FuelPollPlanner.PollInterval, cancellationToken).ConfigureAwait(false);
                }
                catch (OperationCanceledException)
                {
                    return;
                }
            }
        }
    }

    private async Task PollAsync(FuelFinderSyncStateRecord state, FuelPollPlan plan, CancellationToken cancellationToken)
    {
        var startedAt = DateTime.UtcNow;
        var requestsBefore = _client.RequestCount;

        // Record the attempt before calling the API, so a failing or crashing poll
        // still waits a full interval before the next one.
        state.LastAttemptAt = startedAt;
        await _repository.SaveSyncState(state, cancellationToken).ConfigureAwait(false);

        try
        {
            if (plan.Mode == FuelPollMode.Full)
            {
                var stations = await _client.GetAllStations(cancellationToken).ConfigureAwait(false);
                var prices = await _client.GetPrices(null, cancellationToken).ConfigureAwait(false);
                var records = FuelPriceRecordBuilder.Build(stations, prices, startedAt);

                if (records.Count == 0)
                    throw new InvalidOperationException($"Fuel Finder returned {stations.Count} stations and {prices.Count} price entries but none could be matched; keeping existing data.");

                await _repository.SaveFuelPrices(records, cancellationToken).ConfigureAwait(false);
                state.LastFullRefreshAt = startedAt;
            }
            else
            {
                var prices = await _client.GetPrices(plan.ChangedSince, cancellationToken).ConfigureAwait(false);
                var updates = FuelPriceRecordBuilder.BuildPriceUpdates(prices);
                var applied = await _repository.ApplyPriceUpdates(updates, cancellationToken).ConfigureAwait(false);

                Console.WriteLine($"Applied {applied} of {updates.Count} Fuel Finder price changes since {plan.ChangedSince:u}.");
            }

            state.LastPriceUpdateAt = startedAt;
            await _repository.SaveSyncState(state, cancellationToken).ConfigureAwait(false);
        }
        finally
        {
            Console.WriteLine($"Fuel Finder {plan.Mode} poll made {_client.RequestCount - requestsBefore} requests.");
        }
    }
}
