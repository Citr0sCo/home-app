using HomeBoxLanding.Api.Core.Events.Types;

namespace HomeBoxLanding.Api.Core.Polling;

/// <summary>
/// Runs <see cref="Poll"/> often while somebody is viewing the dashboard and
/// rarely while nobody is, so upstream services are not called for nothing.
/// When a viewer arrives the poller is woken and refreshes straight away if
/// its data is older than <see cref="ActiveInterval"/>.
/// </summary>
public abstract class DemandAwarePoller : ISubscriber
{
    /// <summary>
    /// The shortest gap between two polls of a local service, however many
    /// people are watching or how often they reload.
    /// </summary>
    public static readonly TimeSpan MinimumInterval = TimeSpan.FromMinutes(1);

    public static readonly TimeSpan DefaultIdleInterval = TimeSpan.FromMinutes(5);

    private readonly IPollingDemand? _demand;
    private CancellationTokenSource? _lifetimeCancellation;
    private Task? _pollingTask;

    protected DemandAwarePoller(IPollingDemand? demand = null)
    {
        _demand = demand;
    }

    protected IPollingDemand Demand => _demand ?? PollingDemand.Instance();

    protected abstract string PollerName { get; }

    protected virtual TimeSpan ActiveInterval => MinimumInterval;

    protected virtual TimeSpan IdleInterval => DefaultIdleInterval;

    /// <summary>
    /// Fetches fresh data, stores it and broadcasts it to connected clients.
    /// </summary>
    protected abstract void Poll();

    public static TimeSpan TimeUntilNextPoll(
        DateTime lastPolledAt,
        DateTime now,
        bool hasViewers,
        TimeSpan activeInterval,
        TimeSpan idleInterval)
    {
        var interval = hasViewers ? activeInterval : idleInterval;

        if (interval < MinimumInterval)
            interval = MinimumInterval;

        var remaining = lastPolledAt + interval - now;
        return remaining > TimeSpan.Zero ? remaining : TimeSpan.Zero;
    }

    public virtual void OnStarted()
    {
        if (_pollingTask is { IsCompleted: false })
            return;

        var cancellation = new CancellationTokenSource();
        _lifetimeCancellation = cancellation;
        _pollingTask = Task.Run(() => RunAsync(cancellation.Token));
    }

    public virtual void OnStopping()
    {
        _lifetimeCancellation?.Cancel();
    }

    public virtual void OnStopped()
    {
        _lifetimeCancellation?.Dispose();
        _lifetimeCancellation = null;
    }

    private async Task RunAsync(CancellationToken cancellationToken)
    {
        while (!cancellationToken.IsCancellationRequested)
        {
            try
            {
                Poll();
            }
            catch (Exception exception)
            {
                Console.WriteLine($"{PollerName} polling failed: {exception.Message}");
            }

            var lastPolledAt = DateTime.UtcNow;

            try
            {
                while (true)
                {
                    var wait = TimeUntilNextPoll(
                        lastPolledAt,
                        DateTime.UtcNow,
                        Demand.HasViewers,
                        ActiveInterval,
                        IdleInterval);

                    if (wait == TimeSpan.Zero)
                        break;

                    await Demand.WaitAsync(wait, cancellationToken).ConfigureAwait(false);
                }
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                return;
            }
        }
    }
}
