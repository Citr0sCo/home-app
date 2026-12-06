using System.Globalization;
using HomeBoxLanding.Api.Features.WebSockets.Types;

namespace HomeBoxLanding.Api.Core.Polling;

/// <summary>
/// Tells the frontend which widget a response belongs to and when its data was
/// fetched, so it can show how old the data is.
/// </summary>
public static class SnapshotHeaders
{
    public const string Key = "X-Snapshot-Key";
    public const string RecordedAt = "X-Recorded-At";

    public static void Apply(HttpResponse response, WebSocketKey key, DateTime recordedAt)
    {
        response.Headers[Key] = key.ToString();
        response.Headers[RecordedAt] = DateTime.SpecifyKind(recordedAt, DateTimeKind.Utc)
            .ToString("O", CultureInfo.InvariantCulture);
    }
}
