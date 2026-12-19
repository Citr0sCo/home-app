using HomeBoxLanding.Api.Features.QBitTorrent;
using Newtonsoft.Json.Linq;
using NUnit.Framework;

namespace HomeBoxLanding.Api.Tests.Features.QBitTorrent;

[TestFixture]
public class QBitTorrentServiceTests
{
    private static readonly DateTime Now = new(2026, 12, 19, 12, 0, 0, DateTimeKind.Utc);

    [Test]
    public void SumsDownloadedAndUploadedForTorrentsAddedInTheLast30Days()
    {
        var recent = new DateTimeOffset(Now.AddDays(-5)).ToUnixTimeSeconds();
        var older = new DateTimeOffset(Now.AddDays(-31)).ToUnixTimeSeconds();
        var torrents = new JArray(
            new JObject { ["added_on"] = recent, ["downloaded"] = 1000, ["uploaded"] = 250 },
            new JObject { ["added_on"] = recent, ["downloaded"] = 2000, ["uploaded"] = 500 },
            new JObject { ["added_on"] = older, ["downloaded"] = 9000, ["uploaded"] = 900 });

        var (downloaded, uploaded) = QBitTorrentService.GetLast30DaysTotals(torrents, Now);

        Assert.That(downloaded, Is.EqualTo(3000));
        Assert.That(uploaded, Is.EqualTo(750));
    }

    [Test]
    public void IgnoresTorrentsWithoutAddedDateOrTransferTotals()
    {
        var recent = new DateTimeOffset(Now.AddDays(-1)).ToUnixTimeSeconds();
        var torrents = new JArray(
            new JObject { ["added_on"] = recent, ["downloaded"] = 1024 },
            new JObject { ["added_on"] = 0, ["downloaded"] = 2048, ["uploaded"] = 2048 },
            new JObject { ["downloaded"] = 4096, ["uploaded"] = 4096 });

        var (downloaded, uploaded) = QBitTorrentService.GetLast30DaysTotals(torrents, Now);

        Assert.That(downloaded, Is.EqualTo(1024));
        Assert.That(uploaded, Is.EqualTo(0));
    }
}
