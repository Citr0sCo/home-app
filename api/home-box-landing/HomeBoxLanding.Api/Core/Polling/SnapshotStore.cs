using System.Collections.Concurrent;

namespace HomeBoxLanding.Api.Core.Polling;

public sealed record Snapshot<T>(T Value, DateTime RecordedAt);

/// <summary>
/// Keeps the latest result of each poller so endpoints can answer from memory
/// instead of calling the upstream service while the page waits.
/// </summary>
public sealed class SnapshotStore
{
    public static SnapshotStore Shared { get; } = new();

    private readonly ConcurrentDictionary<string, object> _snapshots = new();

    public Snapshot<T> Set<T>(string key, T value, DateTime recordedAt)
    {
        var snapshot = new Snapshot<T>(value, recordedAt);
        _snapshots[key] = snapshot;
        return snapshot;
    }

    public bool TryGet<T>(string key, out Snapshot<T> snapshot)
    {
        if (_snapshots.TryGetValue(key, out var value) && value is Snapshot<T> typed)
        {
            snapshot = typed;
            return true;
        }

        snapshot = null!;
        return false;
    }

    /// <summary>
    /// Returns the stored snapshot, or fetches, stores and returns a fresh one
    /// when nothing has been recorded yet.
    /// </summary>
    public Snapshot<T> GetOrFetch<T>(string key, Func<T> fetch, Func<DateTime>? clock = null)
    {
        if (TryGet<T>(key, out var snapshot))
            return snapshot;

        return Set(key, fetch(), (clock ?? (() => DateTime.UtcNow))());
    }

    public void Clear() => _snapshots.Clear();
}
