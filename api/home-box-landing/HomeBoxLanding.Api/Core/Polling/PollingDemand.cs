namespace HomeBoxLanding.Api.Core.Polling;

public interface IPollingDemand
{
    /// <summary>
    /// True while somebody is looking at the dashboard: a websocket client is
    /// connected, or a widget endpoint was requested recently.
    /// </summary>
    bool HasViewers { get; }

    /// <summary>
    /// Records that a widget endpoint was requested, and wakes idle pollers so
    /// they can refresh data that has gone stale.
    /// </summary>
    void RecordRequest();

    /// <summary>
    /// Wakes every poller so it can re-evaluate whether a refresh is due.
    /// </summary>
    void Wake();

    /// <summary>
    /// Waits until the timeout elapses or <see cref="Wake"/> is called.
    /// </summary>
    Task WaitAsync(TimeSpan timeout, CancellationToken cancellationToken);
}

public sealed class PollingDemand : IPollingDemand
{
    public static readonly TimeSpan RequestDemandWindow = TimeSpan.FromMinutes(2);

    private static readonly Lazy<PollingDemand> SharedInstance = new(() => new PollingDemand(
        () => Features.WebSockets.WebSocketManager.Instance().ActiveClientCount(),
        () => DateTime.UtcNow));

    private readonly Func<int> _activeClientCount;
    private readonly Func<DateTime> _clock;
    private readonly object _wakeLock = new();
    private TaskCompletionSource _wake = CreateWakeSource();
    private long _lastRequestTicks = DateTime.MinValue.Ticks;

    public PollingDemand(Func<int> activeClientCount, Func<DateTime> clock)
    {
        _activeClientCount = activeClientCount;
        _clock = clock;
    }

    public static PollingDemand Instance() => SharedInstance.Value;

    public bool HasViewers =>
        _activeClientCount() > 0 ||
        _clock() - new DateTime(Interlocked.Read(ref _lastRequestTicks), DateTimeKind.Utc) < RequestDemandWindow;

    public void RecordRequest()
    {
        Interlocked.Exchange(ref _lastRequestTicks, _clock().Ticks);
        Wake();
    }

    public void Wake()
    {
        TaskCompletionSource previous;

        lock (_wakeLock)
        {
            previous = _wake;
            _wake = CreateWakeSource();
        }

        previous.TrySetResult();
    }

    public async Task WaitAsync(TimeSpan timeout, CancellationToken cancellationToken)
    {
        Task wake;

        lock (_wakeLock)
            wake = _wake.Task;

        using var delayCancellation = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        var delay = Task.Delay(timeout, delayCancellation.Token);

        await Task.WhenAny(wake, delay).ConfigureAwait(false);
        delayCancellation.Cancel();
        cancellationToken.ThrowIfCancellationRequested();
    }

    private static TaskCompletionSource CreateWakeSource() =>
        new(TaskCreationOptions.RunContinuationsAsynchronously);
}
