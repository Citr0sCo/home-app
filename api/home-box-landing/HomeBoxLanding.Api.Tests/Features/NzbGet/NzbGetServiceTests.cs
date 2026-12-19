using HomeBoxLanding.Api.Features.NzbGet;
using Newtonsoft.Json.Linq;
using NUnit.Framework;

namespace HomeBoxLanding.Api.Tests.Features.NzbGet;

[TestFixture]
public class NzbGetServiceTests
{
    private static readonly DateTime Now = new(2026, 12, 19, 12, 0, 0, DateTimeKind.Utc);

    [Test]
    public void CountsActiveDownloadGroups()
    {
        var groups = new JArray(
            new JObject { ["Status"] = "DOWNLOADING", ["ActiveDownloads"] = 2 },
            new JObject { ["Status"] = "QUEUED", ["ActiveDownloads"] = 0 },
            new JObject { ["Status"] = "DOWNLOADING", ["ActiveDownloads"] = 1 },
            new JObject { ["Status"] = "PAUSED", ["ActiveDownloads"] = 0 });

        Assert.That(NzbGetService.CountActiveGroups(groups), Is.EqualTo(2));
    }

    [Test]
    public void CountsNzbJobsInHistoryFromLast30Days()
    {
        var recent = new DateTimeOffset(Now.AddDays(-5)).ToUnixTimeSeconds();
        var older = new DateTimeOffset(Now.AddDays(-31)).ToUnixTimeSeconds();
        var history = new JArray(
            new JObject { ["Kind"] = "NZB", ["HistoryTime"] = recent },
            new JObject { ["Kind"] = "NZB", ["HistoryTime"] = recent },
            new JObject { ["Kind"] = "NZB", ["HistoryTime"] = older },
            new JObject { ["Kind"] = "URL", ["HistoryTime"] = recent });

        Assert.That(NzbGetService.CountJobsLast30Days(history, Now), Is.EqualTo(2));
    }

    [Test]
    public void SumsDownloadedBytesForTheLast30Days()
    {
        var days = new JArray();

        for (var i = 0; i < 31; i++)
            days.Add(new JObject { ["SizeLo"] = 1024, ["SizeHi"] = 0 });

        days[30] = new JObject { ["SizeLo"] = 1, ["SizeHi"] = 1 };

        var volumes = new JArray(
            new JObject
            {
                ["ServerID"] = 0,
                ["DaySlot"] = 30,
                ["BytesPerDays"] = days
            });

        Assert.That(NzbGetService.GetDownloadedLast30Days(volumes), Is.EqualTo(29L * 1024 + 4294967297L));
    }
}
