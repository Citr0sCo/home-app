using HomeBoxLanding.Api.Core.Events.Types;

namespace HomeBoxLanding.Api.Features.FuelPricePoller;

public class FuelPricePoller : ISubscriber
{
    // Retailers must report price changes to Fuel Finder within 30 minutes.
    private static readonly TimeSpan PollInterval = TimeSpan.FromHours(1);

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
        using var timer = new PeriodicTimer(PollInterval);

        while (!cancellationToken.IsCancellationRequested)
        {
            try
            {
                await PollOnceAsync(cancellationToken).ConfigureAwait(false);
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                return;
            }
            catch (Exception exception)
            {
                Console.WriteLine($"Failed to grab fuel data: {exception.Message}");
            }

            try
            {
                if (!await timer.WaitForNextTickAsync(cancellationToken).ConfigureAwait(false))
                    return;
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                return;
            }
        }
    }

    private async Task PollOnceAsync(CancellationToken cancellationToken)
    {
        Console.WriteLine("Grabbing latest data from Fuel Finder...");

        var token = await _client.GetToken(cancellationToken).ConfigureAwait(false);
        var stations = await _client.GetAllStations(token, cancellationToken).ConfigureAwait(false);
        var prices = await _client.GetAllPrices(token, cancellationToken).ConfigureAwait(false);

        var records = FuelPriceRecordBuilder.Build(stations, prices, DateTime.UtcNow);

        if (records.Count == 0)
            throw new InvalidOperationException($"Fuel Finder returned {stations.Count} stations and {prices.Count} price entries but none could be matched; keeping existing data.");

        await _repository.SaveFuelPrices(records, cancellationToken).ConfigureAwait(false);

        Console.WriteLine($"Finished grabbing fuel data: {stations.Count} stations, {prices.Count} price entries, next poll in {PollInterval.TotalMinutes} minutes.");
    }
}
